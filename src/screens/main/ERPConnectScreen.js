import TabScrollView from '../../components/common/TabScrollView';
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
    View, Text, StyleSheet, TextInput,
    TouchableOpacity, Platform, KeyboardAvoidingView,
    ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING, FONT_SIZES, BORDER_RADIUS, SHADOWS } from '../../theme/theme';
import { useApp } from '../../context/AppContext';
import ScreenHeader from '../../components/common/ScreenHeader';
import { showAlert } from '../../utils/alert';
import { friendlyError } from '../../utils/friendlyError';
import {
    erpLogin,
    erpVerifyOtp,
    erpResendOtp,
    erpGenerateParentOtp,
    erpFetchAttendance,
    erpFetchCalendar,
} from '../../services/erpService';
import { saveErpToken, clearErpToken } from '../../storage/erpTokenStorage';
import { mapErpToAppState, buildResyncPayload, mapCalendarToRecords } from '../../utils/erpAttendanceMapper';
import OtpField from '../../components/setup/OtpField';

// ─── STEP CONSTANTS ────────────────────────────────────────────────
const STEP_LOGIN = 'login';
const STEP_OTP = 'otp';
const STEP_PREVIEW = 'preview';
const STEP_SUCCESS = 'success';

const normalizeRoll = (raw) => {
    const trimmed = String(raw || '').trim();
    const match = trimmed.match(/^(\d{6,16})@[a-z0-9.-]+$/i);
    return match ? match[1] : trimmed;
};

const PARENT_RECIPIENTS = [
    { key: 'father', label: 'Father' },
    { key: 'mother', label: 'Mother' },
    { key: 'guardian', label: 'Guardian' },
];

/**
 * ERP Connect Screen — Multi-step flow:
 * 1. Login (UserID + Password)
 * 2. OTP Verification
 * 3. Attendance Preview + Import
 */
export default function ERPConnectScreen({ navigation }) {
    const styles = getStyles();
    const { state, dispatch } = useApp();

    // ─── FLOW STATE ────────────────────────────────────────────────
    const [step, setStep] = useState(STEP_LOGIN);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    // Login state
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    // OTP state
    const [authUserId, setAuthUserId] = useState('');
    const [otp, setOtp] = useState('');
    const [otpHint, setOtpHint] = useState('');
    const [parentOtpRequired, setParentOtpRequired] = useState(false);
    const [parentRecipient, setParentRecipient] = useState('father');
    const [parentOtpSent, setParentOtpSent] = useState(false);
    const [resendCooldown, setResendCooldown] = useState(0);

    // Preview state
    const [token, setToken] = useState('');
    const [studentName, setStudentName] = useState('');
    const [erpSubjects, setErpSubjects] = useState([]);
    const [mappingResult, setMappingResult] = useState(null);

    // Calendar sync state
    const [calendarSyncing, setCalendarSyncing] = useState(false);
    const [calendarResult, setCalendarResult] = useState(null);
    // The register the totals came from IS the calendar, and /api/erp-attendance
    // ships both. Keeping it here is what stops syncCalendar re-fetching the same
    // portal page a second time.
    const calendarRef = React.useRef(null);

    // Shared tail of the trusted-login and OTP-verify paths: persist the token,
    // pull attendance, and advance to preview (even when the term has 0 attendance yet).
    const finishWithSession = useCallback(async (sessionResult) => {
        setToken(sessionResult.token);
        setStudentName(sessionResult.studentName || '');
        dispatch({ type: 'UPDATE_SETTINGS', payload: { isAdmin: !!sessionResult.isAdmin } });
        await saveErpToken(sessionResult.token, sessionResult.studentName || '', sessionResult.persistentToken);

        const attendanceResult = await erpFetchAttendance(sessionResult.token, sessionResult.persistentToken);
        const rawSubjects = Array.isArray(attendanceResult?.subjects) ? attendanceResult.subjects : [];
        calendarRef.current = attendanceResult.calendar
            ? {
                calendar: attendanceResult.calendar,
                subjects: attendanceResult.registerSubjects,
                latestDate: attendanceResult.latestDate,
            }
            : null;
        setErpSubjects(rawSubjects);
        const mapping = rawSubjects.length > 0
            ? mapErpToAppState(rawSubjects, state.subjects)
            : { matchedUpdates: [], newSubjects: [] };
        setMappingResult(mapping);
        setStep(STEP_PREVIEW);
    }, [state.subjects, dispatch]);

    // ─── STEP 1: LOGIN ─────────────────────────────────────────────
    const handleLogin = useCallback(async () => {
        const cleanUser = normalizeRoll(username);
        if (!cleanUser || !password.trim()) {
            setError('Enter your ID and password.');
            return;
        }
        if (state.userId && normalizeRoll(String(state.userId)) !== cleanUser) {
            setError('Log out before connecting another college account.');
            return;
        }
        if (cleanUser !== username) setUsername(cleanUser);

        setLoading(true);
        setError('');

        try {
            const result = await erpLogin(cleanUser, password);
            // Trusted device: full session, no OTP — finish directly.
            if (result.trusted && result.token) {
                await finishWithSession(result);
                return;
            }
            setAuthUserId(result.authUserId);
            setOtpHint(result.otpHint || '');
            setParentOtpRequired(!!result.parentOtp);
            setParentOtpSent(false);
            setOtp('');
            setStep(STEP_OTP);
        } catch (err) {
            setError(friendlyError(err, 'signin').message);
        } finally {
            setLoading(false);
        }
    }, [username, password, finishWithSession, state.userId]);

    // Resend-OTP cooldown countdown
    useEffect(() => {
        if (resendCooldown <= 0) return undefined;
        const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
        return () => clearTimeout(t);
    }, [resendCooldown]);

    const handleResendOtp = useCallback(async () => {
        if (resendCooldown > 0 || loading) return;
        setError('');
        try {
            const res = await erpResendOtp(authUserId, parentOtpRequired ? parentRecipient : '');
            if (res.otpHint) setOtpHint(res.otpHint);
            setResendCooldown(30);
        } catch (err) {
            if (err.code === 'OTP_EXPIRED' || err.status === 401) {
                try {
                    const result = await erpLogin(normalizeRoll(username), password);
                    setAuthUserId(result.authUserId);
                    setOtpHint(result.otpHint || '');
                    setResendCooldown(30);
                    return;
                } catch (loginErr) {
                    setError(friendlyError(loginErr, 'signin').message);
                    return;
                }
            }
            setError(friendlyError(err, 'otp').message);
        }
    }, [authUserId, parentOtpRequired, parentRecipient, username, password, resendCooldown, loading]);

    const handleSendParentOtp = useCallback(async (recipient = parentRecipient) => {
        if (loading || !authUserId) return;
        setLoading(true);
        setError('');
        try {
            const res = await erpGenerateParentOtp(authUserId, recipient);
            setParentRecipient(recipient);
            setParentOtpSent(true);
            setOtpHint(res.otpHint || `${recipient}'s registered contact`);
            setResendCooldown(45);
        } catch (err) {
            setError(friendlyError(err, 'otp').message);
        } finally {
            setLoading(false);
        }
    }, [authUserId, parentRecipient, loading]);

    // ─── STEP 2: OTP ───────────────────────────────────────────────
    const handleVerifyOtp = useCallback(async () => {
        if (!otp.trim() || otp.trim().length < 4) {
            setError('Enter the whole code.');
            return;
        }

        setLoading(true);
        setError('');

        try {
            // Verify OTP → get encrypted token (the ticket carries the credentials)
            const otpResult = await erpVerifyOtp(authUserId, otp.trim());
            await finishWithSession(otpResult);
        } catch (err) {
            setError(friendlyError(err, 'otp').message);
        } finally {
            setLoading(false);
        }
    }, [otp, authUserId, finishWithSession]);

    // ─── STEP 3: IMPORT ─────────────────────────────────────────────
    const handleImport = useCallback(() => {
        if (!mappingResult) return;

        const { matchedUpdates, newSubjects } = mappingResult;

        // Add new subjects first
        if (newSubjects.length > 0) {
            const allSubjects = [...state.subjects, ...newSubjects];
            dispatch({ type: 'SET_SUBJECTS', payload: allSubjects });
        }

        // Resync matched subjects
        if (matchedUpdates.length > 0) {
            const payload = buildResyncPayload(matchedUpdates);
            dispatch({ type: 'ERP_OVERWRITE_ATTENDANCE', payload });
        }

        // Update ERP connection status
        dispatch({
            type: 'UPDATE_SETTINGS',
            payload: {
                erpConnected: true,
                lastErpSync: new Date().toISOString(),
            },
        });

        // Update username from ERP if available
        if (studentName && !state.userName) {
            dispatch({ type: 'SET_USER_NAME', payload: studentName });
        }

        // Save roll number for admin detection
        const cleanUser = normalizeRoll(username);
        if (cleanUser) {
            dispatch({ type: 'SET_ERP_ROLL_NUMBER', payload: cleanUser });
        }

        setStep(STEP_SUCCESS);

        // After import, trigger calendar sync in background
        syncCalendar(newSubjects);
    }, [mappingResult, state.subjects, state.userName, studentName, dispatch]);

    // ─── CALENDAR SYNC (background after import) ────────────────────
    const syncCalendar = useCallback(async (justAddedSubjects = []) => {
        if (!calendarRef.current && !token) return;

        setCalendarSyncing(true);
        try {
            // Normally already in hand from the attendance answer; only the
            // summary-card fallback needs a request of its own.
            const calData = calendarRef.current || await erpFetchCalendar(token);

            if (calData.calendar && Object.keys(calData.calendar).length > 0) {
                // Combine existing subjects with any just-added ones
                const allSubjects = [...state.subjects, ...justAddedSubjects];
                const result = mapCalendarToRecords(calData.calendar, calData.subjects, allSubjects);

                // Add any new subjects discovered from calendar
                if (result.newSubjects.length > 0) {
                    const updatedSubjects = [...allSubjects, ...result.newSubjects];
                    dispatch({ type: 'SET_SUBJECTS', payload: updatedSubjects });
                }

                // Load calendar records into state — use ERP_OVERWRITE_CALENDAR so
                // stale predictions are garbage-collected and erpSubjectId stamps are applied
                dispatch({
                    type: 'ERP_OVERWRITE_CALENDAR',
                    payload: {
                        records: result.records,
                        trackingStartDate: result.earliestDate,
                        lastSubjectSyncDates: result.lastSubjectSyncDates,
                    },
                });

                setCalendarResult({
                    totalDays: result.totalDays,
                    earliestDate: result.earliestDate,
                });
            }
        } catch (err) {
            console.warn('Calendar sync failed (non-critical):', err.message);
            // Calendar sync is non-critical — don't show error to user
        } finally {
            setCalendarSyncing(false);
        }
    }, [token, state.subjects, dispatch]);

    // ─── QUICK SYNC (for re-sync with existing token) ───────────────
    const handleQuickSync = useCallback(async () => {
        setLoading(true);
        setError('');

        try {
            const result = await erpFetchAttendance(token);

            if (!result.subjects || result.subjects.length === 0) {
                setError('No attendance found yet.');
                setLoading(false);
                return;
            }

            calendarRef.current = result.calendar
                ? { calendar: result.calendar, subjects: result.registerSubjects, latestDate: result.latestDate }
                : null;
            setErpSubjects(result.subjects);
            const mapping = mapErpToAppState(result.subjects, state.subjects);
            setMappingResult(mapping);
            setStep(STEP_PREVIEW);
        } catch (err) {
            setError(friendlyError(err, 'import').message);
        } finally {
            setLoading(false);
        }
    }, [token, state.subjects]);

    // ─── RENDER: LOGIN STEP ─────────────────────────────────────────
    const renderLoginStep = () => (
        <View style={styles.stepContainer}>
            <View style={styles.header}>
                <View style={styles.headerMark}><View style={styles.headerMarkDot} /></View>
                <Text style={styles.headerTitle}>Connect our college account</Text>
                <Text style={styles.headerSub}>
                    Use the same roll number and password you use for Chalkpad. Our attendance then stays up to date on its own.
                </Text>
            </View>

            <View style={styles.formCard}>
                <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>ROLL NUMBER</Text>
                    <TextInput
                        style={styles.input}
                        value={username}
                        onChangeText={(t) => { setUsername(t); setError(''); }}
                        placeholder="e.g. 2410990296"
                        placeholderTextColor={COLORS.textMuted}
                        autoCapitalize="none"
                        autoCorrect={false}
                        editable={!loading}
                    />
                </View>

                <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>CHALKPAD PASSWORD</Text>
                    <View style={styles.passwordRow}>
                        <TextInput
                            style={[styles.input, { flex: 1 }]}
                            value={password}
                            onChangeText={(t) => { setPassword(t); setError(''); }}
                            placeholder="Your password"
                            placeholderTextColor={COLORS.textMuted}
                            secureTextEntry={!showPassword}
                            autoCapitalize="none"
                            autoCorrect={false}
                            editable={!loading}
                        />
                        <TouchableOpacity
                            style={styles.eyeButton}
                            onPress={() => setShowPassword(!showPassword)}
                        >
                            <Text style={styles.eyeIcon}>{showPassword ? 'Hide' : 'Show'}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            <View style={styles.securityNote}>
                <View style={styles.securityDot} />
                <Text style={styles.securityText}>
                    Your password goes straight to our college. Presence never stores it.
                </Text>
            </View>
        </View>
    );

    // ─── RENDER: OTP STEP ───────────────────────────────────────────
    const renderOtpStep = () => (
        <View style={styles.stepContainer}>
            <View style={styles.header}>
                <View style={styles.headerMark}><View style={styles.headerMarkDot} /></View>
                <Text style={styles.headerTitle}>
                    {parentOtpRequired && !parentOtpSent ? 'Choose who gets the code' : 'Enter the code'}
                </Text>
                <Text style={styles.headerSub}>
                    {parentOtpRequired && !parentOtpSent
                        ? 'Your college account asks to send your login code to a parent or guardian contact.'
                        : otpHint
                            ? `Our college sent it to your ${otpHint}.`
                            : 'Our college has emailed a code to the address on your college account.'}
                </Text>
            </View>

            {parentOtpRequired && (
                <View style={[styles.formCard, { marginBottom: SPACING.md }]}>
                    <Text style={styles.inputLabel}>SEND CODE TO</Text>
                    <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
                        {PARENT_RECIPIENTS.map(({ key, label }) => {
                            const selected = parentRecipient === key;
                            return (
                                <TouchableOpacity
                                    key={key}
                                    style={[
                                        styles.eyeButton,
                                        {
                                            flex: 1,
                                            alignItems: 'center',
                                            borderRadius: BORDER_RADIUS.sm,
                                            borderWidth: 1,
                                            borderColor: selected ? COLORS.primary : COLORS.border,
                                            backgroundColor: selected ? COLORS.primaryLight : COLORS.inputBackground,
                                        },
                                    ]}
                                    onPress={() => setParentRecipient(key)}
                                    disabled={loading}
                                >
                                    <Text style={[styles.eyeIcon, !selected && { color: COLORS.textSecondary }]}>
                                        {label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                    <TouchableOpacity
                        style={[styles.primaryButton, { marginTop: SPACING.sm }]}
                        onPress={() => handleSendParentOtp(parentRecipient)}
                        disabled={loading}
                    >
                        <Text style={styles.primaryButtonText}>
                            {parentOtpSent ? 'Send again' : `Send code to ${parentRecipient}`}
                        </Text>
                    </TouchableOpacity>
                </View>
            )}

            {(!parentOtpRequired || parentOtpSent) && (
                <View style={styles.formCard}>
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>VERIFICATION CODE</Text>
                        <OtpField value={otp} onChange={(t) => { setOtp(t); setError(''); }} editable={!loading} />
                    </View>
                </View>
            )}

            <View style={styles.otpActionsRow}>
                <TouchableOpacity onPress={() => { setStep(STEP_LOGIN); setOtp(''); setError(''); setParentOtpRequired(false); setParentOtpSent(false); }}>
                    <Text style={styles.linkText}>← Back</Text>
                </TouchableOpacity>
                {(!parentOtpRequired || parentOtpSent) && (
                    <TouchableOpacity onPress={handleResendOtp} disabled={resendCooldown > 0 || loading}>
                        <Text style={[styles.linkText, (resendCooldown > 0 || loading) && styles.linkTextDisabled]}>
                            {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Send a new code'}
                        </Text>
                    </TouchableOpacity>
                )}
            </View>
            <Text style={styles.otpHelp}>Didn't get it? Give it a moment, check your spam folder, then send a new one.</Text>
        </View>
    );

    // ─── RENDER: PREVIEW STEP ───────────────────────────────────────
    const renderPreviewStep = () => {
        if (!mappingResult) return null;
        const { matchedUpdates, newSubjects } = mappingResult;
        const totalImports = matchedUpdates.length + newSubjects.length;

        return (
            <View style={styles.stepContainer}>
                <View style={styles.header}>
                    <View style={styles.headerMark}><View style={styles.headerMarkDot} /></View>
                    <Text style={styles.headerTitle}>
                        {erpSubjects.length > 0 ? "Here's what we found" : 'College account verified'}
                    </Text>
                    <Text style={styles.headerSub}>
                        {erpSubjects.length > 0
                            ? `${erpSubjects.length} subjects with attendance. Have a look, then bring them in.`
                            : 'Our college has not posted attendance yet for this term. Connect now and it will sync automatically as soon as classes are marked.'}
                    </Text>
                </View>

                {/* Matched subjects */}
                {matchedUpdates.length > 0 && (
                    <View style={styles.sectionBlock}>
                        <Text style={styles.sectionLabel}>
                            MATCHED ({matchedUpdates.length})
                        </Text>
                        {matchedUpdates.map((u, i) => (
                            <View key={i} style={styles.previewCard}>
                                <View style={styles.previewHeader}>
                                    <Text style={styles.previewName} numberOfLines={1}>
                                        {u.subjectName}
                                    </Text>
                                    <Text style={[styles.previewPercentage, {
                                        color: u.percentage >= 75 ? COLORS.successDark : COLORS.dangerDark,
                                    }]}>
                                        {u.percentage.toFixed(1)}%
                                    </Text>
                                </View>
                                <Text style={styles.previewDetail}>
                                    {u.newAttended} of {u.newTotal} hours attended
                                </Text>
                                {u.erpName !== u.subjectName && (
                                    <Text style={styles.previewMatch}>
                                        Listed by our college as: {u.erpName}
                                    </Text>
                                )}
                            </View>
                        ))}
                    </View>
                )}

                {/* New subjects */}
                {newSubjects.length > 0 && (
                    <View style={styles.sectionBlock}>
                        <Text style={styles.sectionLabel}>
                            NEW SUBJECTS ({newSubjects.length})
                        </Text>
                        {newSubjects.map((sub, i) => (
                            <View key={i} style={styles.previewCard}>
                                <View style={styles.previewHeader}>
                                    <View style={[styles.colorDot, { backgroundColor: sub.color }]} />
                                    <Text style={styles.previewName} numberOfLines={1}>
                                        {sub.name}
                                    </Text>
                                </View>
                                <Text style={styles.previewDetail}>
                                    {sub.initialAttended} of {sub.initialTotal} hours
                                    {sub.teacher ? ` • ${sub.teacher}` : ''}
                                </Text>
                            </View>
                        ))}
                    </View>
                )}
            </View>
        );
    };

    // ─── RENDER: SUCCESS STEP ───────────────────────────────────────
    const renderSuccessStep = () => (
        <View style={styles.stepContainer}>
            <View style={[styles.header, { marginTop: SPACING.xxl }]}>
                <View style={[styles.headerMark, { width: 56, height: 56, borderRadius: 28 }]}><View style={styles.headerMarkDot} /></View>
                <Text style={styles.headerTitle}>All synced</Text>
                <Text style={styles.headerSub}>
                    Our attendance now matches our college.
                    {studentName ? `\n\nWelcome, ${studentName}!` : ''}
                </Text>
            </View>

            <View style={styles.successStats}>
                {mappingResult && (
                    <>
                        {mappingResult.matchedUpdates.length > 0 && (
                            <View style={styles.statRow}>
                                <Text style={styles.statLabel}>Updated subjects</Text>
                                <Text style={styles.statValue}>{mappingResult.matchedUpdates.length}</Text>
                            </View>
                        )}
                        {mappingResult.newSubjects.length > 0 && (
                            <View style={styles.statRow}>
                                <Text style={styles.statLabel}>New subjects added</Text>
                                <Text style={styles.statValue}>{mappingResult.newSubjects.length}</Text>
                            </View>
                        )}
                    </>
                )}

                {/* Calendar sync status */}
                {calendarSyncing && (
                    <View style={styles.statRow}>
                        <Text style={styles.statLabel}>Syncing the day-by-day record…</Text>
                        <ActivityIndicator size="small" color={COLORS.primary} />
                    </View>
                )}
                {calendarResult && (
                    <View style={styles.statRow}>
                        <Text style={styles.statLabel}>Days of history</Text>
                        <Text style={styles.statValue}>{calendarResult.totalDays}</Text>
                    </View>
                )}
            </View>

            <TouchableOpacity
                style={styles.primaryButton}
                onPress={() => navigation.goBack()}
                activeOpacity={0.8}
            >
                <Text style={styles.primaryButtonText}>Done</Text>
            </TouchableOpacity>
        </View>
    );

    // ─── BOTTOM BUTTON ──────────────────────────────────────────────
    const getBottomButton = () => {
        switch (step) {
            case STEP_LOGIN:
                return {
                    text: loading ? 'Connecting…' : 'Continue',
                    onPress: handleLogin,
                    disabled: loading || !username.trim() || !password.trim(),
                };
            case STEP_OTP:
                return {
                    text: loading ? 'Verifying…' : 'Verify',
                    onPress: handleVerifyOtp,
                    disabled: loading || otp.trim().length < 4,
                };
            case STEP_PREVIEW: {
                const count = (mappingResult?.matchedUpdates.length || 0) + (mappingResult?.newSubjects.length || 0);
                return {
                    text: count > 0 ? `Bring in ${count} subjects` : 'Connect account',
                    onPress: handleImport,
                    disabled: false,
                };
            }
            default:
                return null;
        }
    };

    const bottomButton = getBottomButton();

    // ─── MAIN RENDER ────────────────────────────────────────────────
    return (
        <SafeAreaView style={styles.container} edges={{ top: 'off', bottom: 'off', left: 'additive', right: 'additive' }}>
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <TabScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    <ScreenHeader
                        title="College account"
                        bleed={{ horizontal: SPACING.screenPadding, top: SPACING.md }}
                    />

                    {/* Step indicator */}
                    {step !== STEP_SUCCESS && (
                        <View style={styles.stepIndicator}>
                            {[STEP_LOGIN, STEP_OTP, STEP_PREVIEW].map((s, i) => {
                                const currentIdx = [STEP_LOGIN, STEP_OTP, STEP_PREVIEW].indexOf(step);
                                const stepIdx = i;
                                const isActive = stepIdx <= currentIdx;
                                const isCompleted = stepIdx < currentIdx;
                                const labels = ['Sign in', 'Code', 'Review'];
                                return (
                                    <View key={s} style={styles.stepDotRow}>
                                        <View style={styles.stepDotContainer}>
                                            <View style={[
                                                styles.stepDot,
                                                isActive && styles.stepDotActive,
                                                isCompleted && styles.stepDotCompleted,
                                            ]}>
                                                {isCompleted ? (
                                                    <Text style={styles.stepCheckmark}>✓</Text>
                                                ) : (
                                                    <Text style={[
                                                        styles.stepNumber,
                                                        isActive && styles.stepNumberActive,
                                                    ]}>{i + 1}</Text>
                                                )}
                                            </View>
                                            <Text style={[
                                                styles.stepLabel,
                                                isActive && styles.stepLabelActive,
                                            ]}>{labels[i]}</Text>
                                        </View>
                                        {i < 2 && <View style={[
                                            styles.stepLine,
                                            isCompleted && styles.stepLineActive,
                                        ]} />}
                                    </View>
                                );
                            })}
                        </View>
                    )}

                    {/* Render current step */}
                    {step === STEP_LOGIN && renderLoginStep()}
                    {step === STEP_OTP && renderOtpStep()}
                    {step === STEP_PREVIEW && renderPreviewStep()}
                    {step === STEP_SUCCESS && renderSuccessStep()}

                    {/* Error message */}
                    {error ? (
                        <View style={styles.errorContainer}>
                            <Text style={styles.errorText}>{error}</Text>
                        </View>
                    ) : null}

                    {/* Loading indicator */}
                    {loading && (
                        <View style={styles.loadingContainer}>
                            <ActivityIndicator size="small" color={COLORS.primary} />
                            <Text style={styles.loadingText}>
                                {step === STEP_LOGIN ? 'Connecting to our college…' : 'Fetching attendance…'}
                            </Text>
                        </View>
                    )}
                </TabScrollView>
            </KeyboardAvoidingView>

            {/* Bottom action button */}
            {bottomButton && (
                <View style={styles.bottomBar}>
                    <TouchableOpacity
                        style={[styles.primaryButton, bottomButton.disabled && styles.primaryButtonDisabled]}
                        onPress={bottomButton.onPress}
                        activeOpacity={0.8}
                        disabled={bottomButton.disabled}
                    >
                        <Text style={styles.primaryButtonText}>{bottomButton.text}</Text>
                    </TouchableOpacity>
                </View>
            )}
        </SafeAreaView>
    );
}

// ─── STYLES ─────────────────────────────────────────────────────────
const getStyles = () => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    scrollContent: {
        paddingTop: SPACING.md,
        paddingHorizontal: SPACING.screenPadding,
        paddingBottom: SPACING.xxl,
    },

    // Step indicator
    stepIndicator: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'flex-start',
        marginBottom: SPACING.xl,
        paddingHorizontal: SPACING.md,
    },
    stepDotRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    stepDotContainer: {
        alignItems: 'center',
        gap: 6,
    },
    stepDot: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: COLORS.inputBackground,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: COLORS.border,
    },
    stepDotActive: {
        backgroundColor: COLORS.primaryLight,
        borderColor: COLORS.primary,
    },
    stepDotCompleted: {
        backgroundColor: COLORS.primary,
        borderColor: COLORS.primary,
    },
    stepNumber: {
        fontWeight: '700',
        fontSize: 13,
        color: COLORS.textMuted,
    },
    stepNumberActive: {
        color: COLORS.primary,
    },
    stepCheckmark: {
        fontSize: 14,
        fontWeight: '700',
        color: COLORS.textOnPrimary,
    },
    stepLabel: {
        fontWeight: '600',
        fontSize: 11,
        color: COLORS.textMuted,
        letterSpacing: 0.3,
    },
    stepLabelActive: {
        color: COLORS.primary,
    },
    stepLine: {
        width: 44,
        height: 2,
        backgroundColor: COLORS.border,
        marginHorizontal: 8,
        marginBottom: 20,
    },
    stepLineActive: {
        backgroundColor: COLORS.primary,
    },

    // Header
    stepContainer: {},
    header: {
        alignItems: 'center',
        marginBottom: SPACING.xl,
    },
    headerMark: {
        width: 44,
        height: 44,
        borderRadius: 22,
        borderWidth: 2,
        borderColor: COLORS.primary,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: SPACING.sm,
    },
    headerMarkDot: {
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: COLORS.primary,
    },
    headerTitle: {
        fontWeight: '700',
        fontSize: FONT_SIZES.xl,
        color: COLORS.textPrimary,
        marginBottom: SPACING.xs,
    },
    headerSub: {
        fontWeight: '400',
        fontSize: FONT_SIZES.sm,
        color: COLORS.textSecondary,
        textAlign: 'center',
        lineHeight: 20,
        paddingHorizontal: SPACING.md,
    },

    // Form card
    formCard: {
        backgroundColor: COLORS.cardBackground,
        borderRadius: BORDER_RADIUS.md,
        padding: SPACING.lg,
        borderWidth: 1,
        borderColor: COLORS.border,
        ...SHADOWS.small,
        gap: SPACING.md,
    },
    inputGroup: {},
    inputLabel: {
        fontWeight: '700',
        fontSize: 10,
        color: COLORS.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: 6,
    },
    input: {
        backgroundColor: COLORS.inputBackground,
        borderRadius: BORDER_RADIUS.sm,
        paddingHorizontal: SPACING.md,
        paddingVertical: Platform.OS === 'ios' ? 14 : 12,
        fontWeight: '500',
        fontSize: FONT_SIZES.md,
        color: COLORS.textPrimary,
        ...Platform.select({ web: { outlineStyle: 'none' } }),
    },
    passwordRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACING.sm,
    },
    eyeButton: {
        padding: SPACING.sm,
    },
    eyeIcon: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.primary,
    },

    // Security note
    securityNote: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginTop: SPACING.md,
        paddingHorizontal: SPACING.sm,
        gap: SPACING.sm,
    },
    securityDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: COLORS.success,
        marginTop: 5,
    },
    securityText: {
        fontWeight: '400',
        fontSize: FONT_SIZES.xs,
        color: COLORS.textMuted,
        flex: 1,
        lineHeight: 18,
    },

    // Link
    linkText: {
        fontWeight: '600',
        fontSize: FONT_SIZES.sm,
        color: COLORS.primary,
        textAlign: 'center',
        marginTop: SPACING.md,
    },
    linkTextDisabled: {
        color: COLORS.textMuted,
    },
    otpActionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: SPACING.xs,
    },
    otpHelp: {
        fontWeight: '400',
        fontSize: FONT_SIZES.xs,
        color: COLORS.textMuted,
        textAlign: 'center',
        marginTop: SPACING.sm,
        lineHeight: 18,
    },

    // Preview
    sectionBlock: {
        marginBottom: SPACING.lg,
    },
    sectionLabel: {
        fontWeight: '700',
        fontSize: 11,
        color: COLORS.textMuted,
        letterSpacing: 0.5,
        marginBottom: SPACING.sm,
    },
    previewCard: {
        backgroundColor: COLORS.cardBackground,
        borderRadius: BORDER_RADIUS.sm,
        padding: SPACING.md,
        marginBottom: SPACING.xs,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    previewHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
    },
    previewName: {
        fontWeight: '600',
        fontSize: FONT_SIZES.md,
        color: COLORS.textPrimary,
        flex: 1,
    },
    previewPercentage: {
        fontWeight: '700',
        fontSize: FONT_SIZES.md,
    },
    previewDetail: {
        fontWeight: '400',
        fontSize: FONT_SIZES.xs,
        color: COLORS.textSecondary,
    },
    previewMatch: {
        fontWeight: '400',
        fontSize: FONT_SIZES.xs,
        color: COLORS.textMuted,
        fontStyle: 'italic',
        marginTop: 2,
    },
    colorDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        marginRight: SPACING.sm,
    },

    // Success
    successStats: {
        backgroundColor: COLORS.cardBackground,
        borderRadius: BORDER_RADIUS.md,
        padding: SPACING.lg,
        ...SHADOWS.small,
        marginBottom: SPACING.xl,
    },
    statRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: SPACING.sm,
    },
    statLabel: {
        fontWeight: '400',
        fontSize: FONT_SIZES.sm,
        color: COLORS.textSecondary,
    },
    statValue: {
        fontWeight: '700',
        fontSize: FONT_SIZES.sm,
        color: COLORS.textPrimary,
    },

    // Error
    errorContainer: {
        backgroundColor: COLORS.dangerLight,
        borderRadius: BORDER_RADIUS.sm,
        padding: SPACING.md,
        marginTop: SPACING.md,
    },
    errorText: {
        fontWeight: '400',
        fontSize: FONT_SIZES.sm,
        color: COLORS.dangerDark,
        textAlign: 'center',
    },

    // Loading
    loadingContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: SPACING.md,
        gap: SPACING.sm,
    },
    loadingText: {
        fontWeight: '400',
        fontSize: FONT_SIZES.sm,
        color: COLORS.textMuted,
    },

    // Bottom bar
    bottomBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: SPACING.lg,
        backgroundColor: COLORS.background,
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
    },
    primaryButton: {
        backgroundColor: COLORS.primary,
        borderRadius: BORDER_RADIUS.md,
        paddingVertical: SPACING.md + 2,
        alignItems: 'center',
        ...SHADOWS.medium,
    },
    primaryButtonDisabled: {
        backgroundColor: COLORS.inputBackground,
    },
    primaryButtonText: {
        fontWeight: '700',
        fontSize: FONT_SIZES.md,
        color: COLORS.textOnPrimary,
    },
});
