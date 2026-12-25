import TabScrollView from '../../components/common/TabScrollView';
import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    TextInput,
    Platform,
    Modal,
    KeyboardAvoidingView,
    AppState, Linking, Switch
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLORS, SPACING, BORDER_RADIUS, FONT_SIZES, SHADOWS, PALETTES, PAPER } from '../../theme/theme';
import { useApp } from '../../context/AppContext';
import { clearAppState, saveAppState, deleteUserAccount } from '../../storage/storage';
import { auth } from '../../config/firebase';
import { signOut } from 'firebase/auth';
import { withdrawLegacyResearch } from '../../storage/researchStorage';
import { circlesEnabled, pauseKey, retryPause } from '../../services/circles';
import { apiCall } from '../../services/erpService';
import { clearErpToken } from '../../storage/erpTokenStorage';
import { showAlert } from '../../utils/alert';
import PlatformDatePicker from '../../components/common/PlatformDatePicker';
import PaperScreenHeader from '../../components/common/PaperScreenHeader';
import { enableWebPush, disableWebPush, isWebPushEnabled } from '../../utils/webPush';
import { syncDailyPlanNotifications, cancelAllReminders, androidPermission, requestNotificationPermission } from '../../utils/notifications';
import { formatRelativeTime, formatTime } from '../../utils/dateHelpers';
import { APP_VERSION } from '../../config/version';
import LegalSheet from '../../components/common/LegalSheet';
import { downloadAttendanceBackup } from '../../storage/attendanceBackup';
import { getErrorCrumbs, clearErrorCrumbs } from '../../utils/errorCrumbs';

import { checkBundle, updatesModule } from '../../services/ota';

const SettingsScreen = ({ navigation }) => {
    const styles = getStyles();
    const { state, dispatch, triggerErpSync, isErpSyncing } = useApp();
    const [editingName, setEditingName] = useState(false);
    const [tempName, setTempName] = useState(state.userName || '');
    const [webReminderEnabled, setWebReminderEnabled] = useState(false);
    const rematchPendingRef = React.useRef(false);

    useEffect(() => {
        if (!rematchPendingRef.current) return;
        rematchPendingRef.current = false;
        triggerErpSync(true);
    }, [state.subjects, triggerErpSync]);

    const [allowed, setAllowed] = useState(false);
    const [savingPush, setSavingPush] = useState(false);
    useEffect(() => {
        let current = true;
        const refresh = async () => {
            if (Platform.OS === 'web') {
                const enabled = await isWebPushEnabled(state.userId);
                if (current) setWebReminderEnabled(enabled);
            } else {
                const granted = await androidPermission().catch(() => false);
                if (current) setAllowed(granted);
            }
        };
        refresh();
        const sub = AppState.addEventListener('change', status => { if (status === 'active') refresh(); });
        return () => { current = false; sub.remove(); };
    }, [state.userId]);

    // Threshold Editor Modal State
    const [thresholdModalVisible, setThresholdModalVisible] = useState(false);
    const [legalDoc, setLegalDoc] = useState(null);
    const [editingSubject, setEditingSubject] = useState(null); // null means editing global threshold
    const [tempThreshold, setTempThreshold] = useState(75);
    const [checkingOta, setCheckingOta] = useState(false);
    const [errorCrumbs, setErrorCrumbs] = useState([]);

    useEffect(() => {
        getErrorCrumbs().then(setErrorCrumbs).catch(() => {});
    }, []);

    // Settings values
    const {
        dangerThreshold = 75,
        notificationEnabled = true,
        smartAlertsEnabled = true,
        notificationTime = '07:30',
        theme = 'light',
        uiPalette = 'editorial',
        semesterEndDate = null,
    } = state.settings || {};

    const updateSetting = (key, value) => {
        dispatch({ type: 'UPDATE_SETTINGS', payload: { [key]: value } });
    };



    const handleSaveName = () => {
        if (tempName.trim()) {
            dispatch({ type: 'SET_USER_NAME', payload: tempName.trim() });
        }
        setEditingName(false);
    };

    const updatesMod = updatesModule();
    const otaChannel = updatesMod?.channel ? String(updatesMod.channel) : '';

    const handleCheckOtaUpdate = async () => {
        if (checkingOta) return;
        setCheckingOta(true);
        try {
            const status = await checkBundle(true);
            if (status === 'unsupported') showAlert('APK update needed', 'This build can’t receive automatic updates. Check presence.runs-on.dev/update for the current APK.');
            else if (status === 'ready') showAlert('Update ready', 'Restart now or use the update next time you launch Presence.', [
                { text: 'Later', style: 'cancel' },
                { text: 'Restart', onPress: () => updatesModule().reloadAsync().catch(() => showAlert('Restart manually', 'Close and reopen Presence to finish updating.')) },
            ]);
            else showAlert('Up to date', 'No newer compatible update is available.');
        } catch {
            showAlert('Update check failed', 'Check your connection and try again. You can keep using Presence.');
        } finally { setCheckingOta(false); }
    };

    const handleViewDiagnostics = () => {
        if (!errorCrumbs.length) return;
        const summary = errorCrumbs.slice(0, 4).map((c) => {
            const when = c.at ? String(c.at).slice(0, 16).replace('T', ' ') : '';
            return `• [${c.screen}] ${c.message}${when ? ` (${when})` : ''}`;
        }).join('\n');
        showAlert('Recent app diagnostics', summary, [
            { text: 'Close', style: 'cancel' },
            {
                text: 'Clear',
                style: 'destructive',
                onPress: async () => {
                    await clearErrorCrumbs();
                    setErrorCrumbs([]);
                },
            },
        ]);
    };



    const endSession = async () => {
        await Promise.allSettled([Platform.OS === 'web' ? disableWebPush(state.userId) : cancelAllReminders()]);
        await Promise.allSettled([auth ? signOut(auth) : Promise.resolve(), clearErpToken(), clearErrorCrumbs()]);
        await clearAppState();
        await AsyncStorage.removeItem('userId');
        dispatch({ type: 'RESET_STATE' });
    };

    const handleLogout = () => {
        // Nothing to write down any more: signing in to our college again, on
        // this phone or any other, lands on the same account.
        showAlert(
            'Log out',
            'Signing in with our college account again brings everything back.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Logout',
                    style: 'destructive',
                    onPress: async () => {
                        await endSession();
                    }
                }
            ]
        );
    };

    const handleDeleteAccount = () => {
        showAlert(
            'Delete Account',
            'Removes your Presence profile, all synced semesters, subscriptions, telemetry and this local copy. Leave Circles first. Operational logs and legacy research have separate retention. Your college account is unaffected.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove Presence data',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            if (Platform.OS === 'web') await disableWebPush(state.userId);
                            await deleteUserAccount();
                            await endSession();
                        } catch (e) {
                            showAlert('Removal incomplete', e.message || 'Please try again.');
                        }
                    }
                }
            ]
        );
    };



    // Android morning plan — local notifications written from the timetable and
    // the college's numbers. Turning it on asks for permission; a refusal leaves
    // the switch off rather than lying.
    const setAndroidAlert = async (key, value) => {
        if (savingPush) return;
        setSavingPush(true);
        try {
            if (value && !await requestNotificationPermission()) {
                setAllowed(false);
                showAlert('Notifications blocked', 'Allow notifications and the Daily plan channel for Presence.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Open settings', onPress: () => Linking.openSettings().catch(() => {}) },
                ]);
                return;
            }
            if (value) setAllowed(true);
            if (key === 'notificationEnabled') {
                if (!value) await cancelAllReminders();
                else {
                    const count = await syncDailyPlanNotifications({ ...state, settings: { ...state.settings, notificationEnabled: true } });
                    if (count === null) throw new Error();
                    if (!count) showAlert('Reminders on', 'There are no upcoming class mornings this week. Your schedule will refresh automatically.');
                }
            }
            updateSetting(key, value);
        } catch {
            showAlert('Couldn’t change alerts', 'Reopen Presence and try again.');
        } finally { setSavingPush(false); }
    };

    // Web/PWA class guidance — subscribes this browser to server-sent push.
    const handleWebReminderToggle = async (value) => {
        if (savingPush) return;
        setSavingPush(true);
        try {
        if (value) {
            const result = await enableWebPush(state);
            if (!result.ok) {
                const messages = {
                    denied: 'Notifications are blocked. Turn them on for Presence in Settings, then try again.',
                    unsupported: 'On iPhone, add Presence to your Home Screen from Safari, then open it from the icon. Elsewhere, use a browser with Web Push.',
                    'push-unavailable': 'Web Push is unavailable here. Open Presence from its Home Screen icon, then try again.',
                    unauthenticated: 'Your session needs refreshing. Sign in again, then try once more.',
                    server: 'Presence could not save your reminder settings. Reconnect and try again.',
                };
                showAlert(
                    "Couldn't enable reminders",
                    messages[result.reason] || 'Something went wrong while enabling notifications. Please try again.'
                );
                return;
            }
        } else {
            const result = await disableWebPush(state.userId);
            if (!result.ok) {
                showAlert('Couldn’t turn off reminders', 'Try again online or block notifications in browser settings.');
                return;
            }
        }
        setWebReminderEnabled(value);
        } finally { setSavingPush(false); }
    };

    const handleOpenThresholdEditor = (subject = null) => {
        setEditingSubject(subject);
        setTempThreshold(subject ? (subject.target || dangerThreshold) : dangerThreshold);
        setThresholdModalVisible(true);
    };

    const handleSaveThreshold = () => {
        if (editingSubject) {
            dispatch({
                type: 'UPDATE_SUBJECT',
                payload: { id: editingSubject.id, target: tempThreshold, explicitTarget: true }
            });
        } else {
            const legacy = state.subjects.filter(s => s.target === 75 && !s.explicitTarget);
            updateSetting('dangerThreshold', tempThreshold);
            if (legacy.length && tempThreshold !== 75) {
                showAlert('Keep existing 75% goals?', legacy.map(s => s.name).join(', '), [
                    { text: 'Keep 75%', onPress: () => legacy.forEach(s => dispatch({ type: 'UPDATE_SUBJECT', payload: { id: s.id, explicitTarget: true } })) },
                    { text: 'Use default', onPress: () => legacy.forEach(s => dispatch({ type: 'UPDATE_SUBJECT', payload: { id: s.id, target: null } })) },
                ]);
            }
        }
        setThresholdModalVisible(false);
    };

    const handleResetSubjectThreshold = (subjectId) => {
        dispatch({
            type: 'UPDATE_SUBJECT',
            payload: { id: subjectId, target: null } // null = use global default
        });
        setThresholdModalVisible(false);
    };

    const formatCollegeDate = (dateKey) => {
        if (!dateKey) return 'nothing yet';
        const date = new Date(dateKey + 'T12:00:00');
        return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    };

    const collegeCoverageDate = state.latestErpDate || state.settings?.latestErpDate || null;
    const collegeLabel = formatCollegeDate(collegeCoverageDate);
    const needsSignIn = !!state.erpSessionExpired && !!state.settings?.erpConnected;

    return (
        <SafeAreaView style={styles.container} edges={{ top: 'off', bottom: 'off', left: 'additive', right: 'additive' }}>
            <TabScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <PaperScreenHeader
                    title="Settings"
                    bleed={{ top: SPACING.md }}
                    onBack={navigation.canGoBack() ? () => navigation.goBack() : null}
                />

                {/* College account */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>COLLEGE ACCOUNT</Text>
                    <View style={styles.cardGroup}>
                        <View style={[styles.settingRow, styles.groupItem, styles.primarySettingRow]}>
                            <View style={styles.settingInfo}>
                                <Text style={styles.cardTitle}>
                                    {!state.settings?.erpConnected ? 'Not connected' : needsSignIn ? 'Signed out by our college' : 'Connected'}
                                </Text>
                                <Text style={styles.cardDescription}>
                                    {state.erpRollNumber ? `${state.erpRollNumber}  ·  ` : ''}
                                    Updated through {collegeLabel}
                                    {state.erpSync?.lastGlobalSyncAt
                                        ? `  ·  Synced ${formatRelativeTime(state.erpSync.lastGlobalSyncAt)}`
                                        : ''}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={[styles.syncButton, isErpSyncing && styles.syncingButton]}
                                onPress={() => triggerErpSync(true)}
                                disabled={isErpSyncing}
                            >
                                <Text style={styles.syncButtonText}>
                                    {isErpSyncing ? 'Syncing' : 'Sync'}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {needsSignIn && (
                            <>
                                <View style={styles.divider} />
                                <TouchableOpacity
                                    style={styles.groupItem}
                                    onPress={() => dispatch({ type: 'ERP_RECONNECT_OPEN' })}
                                    accessibilityRole="button"
                                    accessibilityLabel="Sign in again"
                                >
                                    <Text style={[styles.linkText, { color: COLORS.primary }]}>Sign in again</Text>
                                    <Text style={styles.chevron}>›</Text>
                                </TouchableOpacity>
                            </>
                        )}

                        {!state.settings?.erpConnected && (
                            <>
                                <View style={styles.divider} />
                                <TouchableOpacity
                                    style={styles.groupItem}
                                    onPress={() => navigation.navigate('ERPConnect')}
                                    accessibilityRole="button"
                                    accessibilityLabel="Connect our college account"
                                >
                                    <Text style={[styles.linkText, { color: COLORS.primary }]}>Connect our college account</Text>
                                    <Text style={styles.chevron}>›</Text>
                                </TouchableOpacity>
                            </>
                        )}

                        {state.settings?.erpConnected && (
                            <>
                                <View style={styles.divider} />
                                <TouchableOpacity
                                    style={styles.groupItem}
                                    onPress={() => {
                                        showAlert(
                                            'Re-match subjects',
                                            'Pulls our subjects and the full day-by-day record again from scratch. Use it if something looks mismatched.',
                                            [
                                                { text: 'Cancel', style: 'cancel' },
                                                {
                                                    text: 'Refresh',
                                                    onPress: () => {
                                                        rematchPendingRef.current = true;
                                                        const cleared = state.subjects.map(s => ({ ...s, erpSubjectId: null }));
                                                        dispatch({ type: 'SET_SUBJECTS', payload: cleared });
                                                    }
                                                }
                                            ]
                                        );
                                    }}
                                    disabled={isErpSyncing}
                                >
                                    <Text style={[styles.linkText, { color: COLORS.primary }]}>Re-match subjects</Text>
                                    <Text style={styles.chevron}>›</Text>
                                </TouchableOpacity>
                                <View style={styles.divider} />
                                <TouchableOpacity
                                    style={styles.groupItem}
                                    onPress={() => {
                                        showAlert(
                                            'Disconnect our college account?',
                                            'Our numbers stay as they are, but they will stop updating until you connect again.',
                                            [
                                                { text: 'Cancel', style: 'cancel' },
                                                {
                                                    text: 'Disconnect',
                                                    style: 'destructive',
                                                    onPress: async () => {
                                                        await clearErpToken();
                                                        dispatch({
                                                            type: 'UPDATE_SETTINGS',
                                                            payload: { erpConnected: false }
                                                        });
                                                        dispatch({ type: 'ERP_SESSION_RESTORED' });
                                                        showAlert('Disconnected', 'Connect again any time from here.');
                                                    }
                                                }
                                            ]
                                        );
                                    }}
                                    disabled={isErpSyncing}
                                >
                                    <Text style={[styles.linkText, { color: COLORS.dangerText }]}>Disconnect</Text>
                                    <Text style={styles.chevron}>›</Text>
                                </TouchableOpacity>
                            </>
                        )}
                    </View>
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>SYNC HISTORY</Text>
                    <View style={styles.cardGroup}>
                        <View style={styles.groupItem}>
                            <Text style={styles.linkText}>Last checked · {state.settings?.lastErpCheck ? formatRelativeTime(state.settings.lastErpCheck) : '—'}</Text>
                            <Text style={styles.linkText}>College data · {state.settings?.lastErpSync ? formatRelativeTime(state.settings.lastErpSync) : '—'}</Text>
                        </View>
                        {(state.attendanceChanges || []).slice(0,5).map(({id,at,before,after}) => (
                            <View style={styles.groupItem} key={at + id}>
                                <Text style={styles.cardTitle}>{state.subjects.find(s => s.id === id)?.name || 'Subject'} · {formatRelativeTime(at)}</Text>
                                <Text style={styles.linkText}>{before[0]}/{before[1]} → {after[0]}/{after[1]} · DL {before[2]} → {after[2]} · ML {before[3]} → {after[3]}</Text>
                            </View>
                        ))}
                    </View>
                </View>

                {circlesEnabled && <View style={styles.section}>
                    <Text style={styles.sectionTitle}>CIRCLES PRIVACY</Text>
                    <View style={styles.cardGroup}>
                        <TouchableOpacity style={styles.groupItem} onPress={async () => {
                            try {
                                await AsyncStorage.setItem(pauseKey(state.userId),'1');
                                await retryPause(state.userId);
                                showAlert('Sharing paused', 'Resume in Circles when you choose.');
                            } catch {
                                showAlert('Pause not confirmed', 'Reconnect and check Circles. Friends may still see your decisions.');
                            }
                        }}>
                            <Text style={styles.linkText}>Pause sharing in all Circles</Text>
                        </TouchableOpacity>
                    </View>
                </View>}
                {/* Attendance Section */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>ATTENDANCE</Text>
                    <View style={styles.cardGroup}>
                        <View style={[styles.settingRow, styles.groupItem]}>
                            <View style={styles.settingInfo}>
                                <Text style={styles.cardTitle}>Default goal</Text>
                            </View>
                            <TouchableOpacity 
                                style={styles.thresholdValueBox}
                                onPress={() => handleOpenThresholdEditor(null)}
                            >
                                <Text style={styles.thresholdValueText}>{dangerThreshold}%</Text>
                                <Text style={styles.dropdownIcon}>▼</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.divider} />
                        <TouchableOpacity style={styles.groupItem} onPress={() => navigation.navigate('EditTimetable')}>
                            <Text style={styles.linkText}>Timetable</Text>
                            <Text style={styles.chevron}>›</Text>
                        </TouchableOpacity>
                        <View style={styles.divider} />
                        <TouchableOpacity style={styles.groupItem} onPress={() => navigation.navigate('EditSubjects')}>
                            <Text style={styles.linkText}>Subjects</Text>
                            <Text style={styles.chevron}>›</Text>
                        </TouchableOpacity>
                        <View style={styles.divider} />
                        <View style={[styles.settingRow, styles.groupItem]}>
                            <View style={styles.settingInfo}>
                                <Text style={styles.cardTitle}>Semester end</Text>
                            </View>
                            <PlatformDatePicker
                                date={semesterEndDate ? new Date(semesterEndDate) : null}
                                minimumDate={new Date()}
                                onDateChange={(date) => {
                                    updateSetting('semesterEndDate', date ? date.toISOString() : null);
                                }}
                            />
                        </View>
                    </View>
                </View>

                {/* App Section */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>APP</Text>
                    <View style={styles.cardGroup}>
                        <View style={[styles.settingRow, styles.groupItem]}>
                            <View style={styles.settingInfo}>
                                <Text style={styles.cardTitle}>Theme</Text>
                            </View>
                            <View style={styles.optionsGroupSmall}>
                                <TouchableOpacity
                                    style={[styles.smallOptionBtn, theme === 'light' && styles.optionButtonActive]}
                                    onPress={() => updateSetting('theme', 'light')}
                                >
                                    <Text style={[styles.optionText, theme === 'light' && styles.optionTextActive]}>Light</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.smallOptionBtn, theme === 'dark' && styles.optionButtonActive]}
                                    onPress={() => updateSetting('theme', 'dark')}
                                >
                                    <Text style={[styles.optionText, theme === 'dark' && styles.optionTextActive]}>Dark</Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View style={styles.divider} />

                        {/* UI Palette Picker */}
                        {/* Two columns of actual swatch blocks, not a seven-row
                            list of names. A palette is a look; you pick it by
                            seeing it, and seven full-width rows made the rest of
                            Settings a scroll away. */}
                        <View style={styles.paletteSection}>
                            <Text style={styles.paletteSectionLabel}>UI Palette</Text>
                            <View style={styles.paletteGrid}>
                                {Object.values(PALETTES).map((palette) => {
                                    const isActive = uiPalette === palette.id;
                                    return (
                                        <TouchableOpacity
                                            key={palette.id}
                                            style={[styles.paletteCard, isActive && styles.paletteCardActive]}
                                            onPress={() => updateSetting('uiPalette', palette.id)}
                                            activeOpacity={0.8}
                                            accessibilityRole="radio"
                                            accessibilityState={{ selected: isActive }}
                                            accessibilityLabel={palette.name}
                                        >
                                            <View style={[styles.paletteSwatches, { backgroundColor: palette.swatches[0] }]}>
                                                {palette.swatches.slice(1).map((color, i) => (
                                                    <View key={i} style={[styles.paletteDot, { backgroundColor: color }]} />
                                                ))}
                                            </View>
                                            <Text style={[styles.paletteName, isActive && styles.paletteNameActive]} numberOfLines={1}>
                                                {palette.name}
                                            </Text>
                                            <Text style={styles.paletteDesc} numberOfLines={2}>{palette.description}</Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        {Platform.OS === 'android' && (
                            <>
                                <View style={styles.divider} />
                                <View style={[styles.settingRow, styles.groupItem]}>
                                    <View style={styles.settingInfo}>
                                        <Text style={styles.cardTitle}>Morning plan</Text>
                                        <Text style={styles.cardDescription}>Your class schedule around {formatTime(notificationTime)} on teaching days.</Text>
                                    </View>
                                    <Switch
                                        value={allowed && notificationEnabled}
                                        disabled={savingPush}
                                        onValueChange={v => setAndroidAlert('notificationEnabled', v)}
                                        trackColor={{ false: COLORS.border, true: COLORS.primaryLight }}
                                        thumbColor={allowed && notificationEnabled ? COLORS.primary : COLORS.textMuted}
                                        accessibilityLabel="Morning plan notification"
                                    />
                                </View>
                                <View style={styles.divider} />
                                <View style={[styles.settingRow, styles.groupItem]}>
                                    <View style={styles.settingInfo}>
                                        <Text style={styles.cardTitle}>Goal alerts</Text>
                                        <Text style={styles.cardDescription}>A heads-up when a subject drops below its goal.</Text>
                                    </View>
                                    <Switch
                                        value={allowed && smartAlertsEnabled}
                                        disabled={savingPush}
                                        onValueChange={v => setAndroidAlert('smartAlertsEnabled', v)}
                                        trackColor={{ false: COLORS.border, true: COLORS.primaryLight }}
                                        thumbColor={allowed && smartAlertsEnabled ? COLORS.primary : COLORS.textMuted}
                                        accessibilityLabel="Goal alerts"
                                    />
                                </View>
                            </>
                        )}

                        {Platform.OS === 'web' && (
                            <>
                                <View style={styles.divider} />
                                <View style={[styles.settingRow, styles.groupItem]}>
                                    <View style={styles.settingInfo}>
                                        <Text style={styles.cardTitle}>Class guidance</Text>
                                        <Text style={styles.cardDescription}>{savingPush ? 'Saving…' : webReminderEnabled ? 'On for this device. Timetable and attendance summaries help plan your alerts.' : 'Get reminders before class. This sends your timetable and attendance summary to Presence.'}</Text>
                                    </View>
                                    <Switch
                                        accessibilityLabel="Class guidance" disabled={savingPush}
                                        value={webReminderEnabled}
                                        onValueChange={handleWebReminderToggle}
                                        trackColor={{ false: COLORS.border, true: COLORS.primaryLight }}
                                        thumbColor={webReminderEnabled ? COLORS.primary : COLORS.textMuted}
                                    />
                                </View>
                            </>
                        )}
                    </View>
                </View>

                {/* Account Section */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>ACCOUNT</Text>
                    <View style={styles.cardGroup}>
                        <View style={[styles.settingRow, styles.groupItem]}>
                            <Text style={styles.settingLabel}>Name</Text>
                            {editingName ? (
                                <View style={styles.nameEditContainer}>
                                    <TextInput
                                        style={styles.nameInput}
                                        value={tempName}
                                        onChangeText={setTempName}
                                        autoFocus
                                        onBlur={handleSaveName}
                                        onSubmitEditing={handleSaveName}
                                    />
                                    <TouchableOpacity style={styles.nameSaveButton} onPress={handleSaveName}>
                                        <Text style={styles.saveButton}>Save</Text>
                                    </TouchableOpacity>
                                </View>
                            ) : (
                                <TouchableOpacity style={styles.nameDisplay} onPress={() => { setTempName(state.userName || ''); setEditingName(true); }}>
                                    <Text style={styles.nameText}>{state.userName || 'Not set'}</Text>
                                    <Text style={styles.editIcon}>Edit</Text>
                                </TouchableOpacity>
                            )}
                        </View>
                        <View style={styles.divider} />
                        {Platform.OS === 'web' && <>
                            <TouchableOpacity style={styles.groupItem} accessibilityRole="button" accessibilityLabel="Download attendance backup" onPress={() => {
                                try { downloadAttendanceBackup(state); }
                                catch { showAlert('Backup unavailable', 'The download could not start. Please try again before removing the Home Screen app.'); }
                            }}>
                                <View style={styles.settingInfo}>
                                    <Text style={styles.cardTitle}>Download attendance backup</Text>
                                    <Text style={styles.cardDescription}>Save our records and settings before reinstalling</Text>
                                </View>
                                <Text style={styles.chevron}>›</Text>
                            </TouchableOpacity>
                            <View style={styles.divider} />
                        </>}
                        <TouchableOpacity style={styles.logoutButton} onPress={async () => {
                            try {
                                const removed = await withdrawLegacyResearch(apiCall);
                                showAlert('Research', removed ? 'Legacy contribution removed.' : 'No contribution ID on this device.');
                            } catch { showAlert('Removal pending', 'Connect and try again.'); }
                        }}><Text style={{ color: COLORS.primary }}>Remove legacy research data</Text></TouchableOpacity>
                        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                            <View style={styles.accountButtonContent}>
                                <View style={styles.accountButtonTextContainer}>
                                    <Text style={styles.accountButtonTitle}>Log out</Text>
                                    <Text style={styles.accountButtonSubtitle}>Keep your college account and synced records</Text>
                                </View>
                            </View>
                        </TouchableOpacity>
                        <View style={styles.divider} />
                        <TouchableOpacity style={styles.deleteButton} onPress={handleDeleteAccount}>
                            <View style={styles.accountButtonContent}>
                                <View style={styles.accountButtonTextContainer}>
                                    <Text style={styles.accountButtonTitle}>Delete account and data</Text>
                                    <Text style={styles.accountButtonSubtitle}>Permanent</Text>
                                </View>
                            </View>
                        </TouchableOpacity>
                    </View>
                </View>



                {/* About Section */}
                <View style={styles.aboutContainer}>
                    <Text style={styles.appName}>Presence</Text>
                    <Text style={styles.version}>
                        v{APP_VERSION}{otaChannel ? ` · ${otaChannel}` : ''}
                        {updatesMod?.isEnabled && updatesMod.runtimeVersion ? ` · ${updatesMod.runtimeVersion.slice(0, 8)} / ${updatesMod.updateId?.slice(0, 8) || 'built-in'}` : ''}
                    </Text>
                    <View style={styles.legalRow}>
                        <TouchableOpacity onPress={() => setLegalDoc('terms')} accessibilityRole="link" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Text style={styles.legalLink}>Terms of Use</Text>
                        </TouchableOpacity>
                        <Text style={styles.legalDot}>·</Text>
                        <TouchableOpacity onPress={() => setLegalDoc('privacy')} accessibilityRole="link" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Text style={styles.legalLink}>Privacy</Text>
                        </TouchableOpacity>
                        {Platform.OS !== 'web' && (
                            <>
                                <Text style={styles.legalDot}>·</Text>
                                <TouchableOpacity onPress={handleCheckOtaUpdate} disabled={checkingOta} accessibilityRole="button" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                                    <Text style={styles.legalLink}>{checkingOta ? 'Checking…' : 'Check updates'}</Text>
                                </TouchableOpacity>
                            </>
                        )}
                        {errorCrumbs.length > 0 && (
                            <>
                                <Text style={styles.legalDot}>·</Text>
                                <TouchableOpacity onPress={handleViewDiagnostics} accessibilityRole="button" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                                    <Text style={styles.legalLink}>Diagnostics ({errorCrumbs.length})</Text>
                                </TouchableOpacity>
                            </>
                        )}
                    </View>
                </View>

                <LegalSheet doc={legalDoc} onClose={() => setLegalDoc(null)} />
            </TabScrollView>



            {/* Threshold Editor Modal */}
            <Modal visible={thresholdModalVisible} animationType="slide" transparent={true} onRequestClose={() => setThresholdModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>
                                {editingSubject ? `Target: ${editingSubject.name}` : 'Default Target'}
                            </Text>
                            <TouchableOpacity onPress={() => setThresholdModalVisible(false)}>
                                <Text style={styles.modalCloseText}>CLOSE</Text>
                            </TouchableOpacity>
                        </View>
                        
                        <Text style={styles.thresholdEditorDesc}>
                            {editingSubject 
                                ? 'Set a custom attendance goal for this subject.' 
                                : 'Set the base requirement for all subjects.'}
                        </Text>

                        {/* Granular Stepper */}
                        <View style={styles.stepperSection}>
                            <TouchableOpacity 
                                style={styles.stepperControlBtn} 
                                onPress={() => setTempThreshold(Math.max(0, tempThreshold - 1))}
                            >
                                <Text style={styles.stepperControlText}>−</Text>
                            </TouchableOpacity>
                            
                            <View style={styles.stepperValueContainer}>
                                <Text style={styles.stepperValueText}>{tempThreshold}%</Text>
                                <Text style={styles.stepperValueLabel}>Target</Text>
                            </View>

                            <TouchableOpacity 
                                style={styles.stepperControlBtn} 
                                onPress={() => setTempThreshold(Math.min(100, tempThreshold + 1))}
                            >
                                <Text style={styles.stepperControlText}>+</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.thresholdOptionsGrid}>
                            {[70, 75, 80].map((option) => (
                                <TouchableOpacity
                                    key={option}
                                    style={[
                                        styles.thresholdOptionBtn,
                                        tempThreshold === option && styles.thresholdOptionBtnActive
                                    ]}
                                    onPress={() => setTempThreshold(option)}
                                >
                                    <Text style={[
                                        styles.thresholdOptionText,
                                        tempThreshold === option && styles.thresholdOptionTextActive
                                    ]}>
                                        {option}%
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <View style={styles.modalActions}>
                            {editingSubject && editingSubject.target !== undefined && (
                                <TouchableOpacity 
                                    style={[styles.modalButton, styles.modalButtonCancel]} 
                                    onPress={() => handleResetSubjectThreshold(editingSubject.id)}
                                >
                                    <Text style={styles.modalButtonTextCancel}>Reset to Default</Text>
                                </TouchableOpacity>
                            )}
                            <TouchableOpacity 
                                style={[styles.modalButton, styles.modalButtonConfirm]} 
                                onPress={handleSaveThreshold}
                            >
                                <Text style={styles.modalButtonTextConfirm}>Save Target</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

        </SafeAreaView>
    );
};

const getStyles = () => StyleSheet.create({
    container: { flex: 1, backgroundColor: PAPER.background },
    scrollView: { flex: 1 },
    scrollContent: { paddingTop: SPACING.md, paddingBottom: SPACING.xxl },
    section: { marginBottom: SPACING.lg },
    sectionTitle: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, letterSpacing: 0.5, textTransform: 'uppercase', paddingHorizontal: SPACING.screenPadding, marginBottom: SPACING.sm },
    card: { backgroundColor: COLORS.cardBackground, marginHorizontal: SPACING.screenPadding, borderRadius: BORDER_RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
    cardGroup: { backgroundColor: COLORS.cardBackground, marginHorizontal: SPACING.screenPadding, borderRadius: BORDER_RADIUS.lg, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border },
    groupItem: { minHeight: 60, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: SPACING.md },
    divider: { height: 1, backgroundColor: COLORS.border, marginLeft: SPACING.md },
    cardTitle: { fontSize: FONT_SIZES.md, fontWeight: '600', color: COLORS.textPrimary, marginBottom: 4 },
    cardDescription: { fontSize: FONT_SIZES.sm, lineHeight: 19, color: COLORS.textSecondary },
    timePickerModalContent: { backgroundColor: COLORS.cardBackground, padding: SPACING.xl, borderRadius: BORDER_RADIUS.md, width: '90%', maxWidth: 400, borderWidth: 1, borderColor: COLORS.border },
    timeInputContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: SPACING.xl },
    customTimeInput: { width: 60, height: 60, backgroundColor: COLORS.inputBackground, borderRadius: BORDER_RADIUS.md, fontSize: 32, fontWeight: '700', color: COLORS.textPrimary, textAlign: 'center' },
    timeColon: { fontSize: 32, fontWeight: '700', color: COLORS.textPrimary, marginHorizontal: SPACING.sm },
    amPmToggle: { flexDirection: 'column', marginLeft: SPACING.lg, borderRadius: BORDER_RADIUS.sm, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border },
    amPmBtn: { paddingVertical: 8, paddingHorizontal: SPACING.md, backgroundColor: COLORS.cardBackground },
    amPmBtnActive: { backgroundColor: COLORS.primary },
    amPmText: { fontSize: FONT_SIZES.sm, fontWeight: '600', color: COLORS.textSecondary },
    amPmTextActive: { color: COLORS.textOnPrimary },
    settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    settingLabel: { fontSize: FONT_SIZES.md, fontWeight: '500', color: COLORS.textPrimary },
    settingInfo: { flex: 1, marginRight: SPACING.md },
    settingDescription: { fontSize: FONT_SIZES.xs, color: COLORS.textSecondary, marginTop: 2 },
    nameEditContainer: { flexDirection: 'row', alignItems: 'center' },
    nameInput: { minHeight: Platform.OS === 'android' ? 48 : 44, backgroundColor: COLORS.inputBackground, paddingHorizontal: SPACING.sm, paddingVertical: 6, borderRadius: BORDER_RADIUS.sm, fontSize: FONT_SIZES.md, color: COLORS.textPrimary, minWidth: 120, marginRight: SPACING.sm },
    nameSaveButton: { minHeight: Platform.OS === 'android' ? 48 : 44, minWidth: Platform.OS === 'android' ? 48 : 44, justifyContent: 'center', alignItems: 'center' },
    saveButton: { color: COLORS.primary, fontWeight: '600', fontSize: FONT_SIZES.sm },
    nameDisplay: { minHeight: Platform.OS === 'android' ? 48 : 44, flexDirection: 'row', alignItems: 'center' },
    nameText: { fontSize: FONT_SIZES.md, color: COLORS.textSecondary, marginRight: SPACING.sm },
    editIcon: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
    optionsRow: { flexDirection: 'row', backgroundColor: COLORS.inputBackground, borderRadius: BORDER_RADIUS.md, padding: 4 },
    optionButton: { minHeight: Platform.OS === 'android' ? 48 : 44, flex: 1, paddingVertical: SPACING.sm, alignItems: 'center', borderRadius: BORDER_RADIUS.sm },
    optionButtonActive: { backgroundColor: COLORS.primary },
    optionText: { fontSize: FONT_SIZES.sm, fontWeight: '500', color: COLORS.textSecondary },
    optionTextActive: { color: COLORS.textOnPrimary, fontWeight: '600' },
    
    // Threshold UI Styles
    thresholdValueBox: {
        minHeight: Platform.OS === 'android' ? 48 : 44,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.inputBackground,
        paddingHorizontal: SPACING.md,
        paddingVertical: 8,
        borderRadius: BORDER_RADIUS.md,
        gap: 6,
    },
    thresholdValueText: {
        fontWeight: '700',
        fontSize: 16,
        color: COLORS.primary,
    },
    dropdownIcon: {
        fontSize: 10,
        color: COLORS.textMuted,
    },
    thresholdItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: SPACING.md,
        paddingHorizontal: SPACING.md,
    },
    thresholdInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        gap: 8,
    },
    subjectName: {
        fontWeight: '500',
        fontSize: FONT_SIZES.sm,
        color: COLORS.textPrimary,
        flex: 1,
    },
    thresholdValueContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    thresholdValue: {
        fontWeight: '700',
        fontSize: FONT_SIZES.sm,
        color: COLORS.primary,
    },
    colorDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
    },
    editButton: {
        minHeight: Platform.OS === 'android' ? 48 : 44,
        justifyContent: 'center',
        backgroundColor: COLORS.inputBackground,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: BORDER_RADIUS.sm,
    },
    editButtonText: {
        fontWeight: '600',
        fontSize: 12,
        color: COLORS.textPrimary,
    },
    thresholdEditorDesc: {
        fontSize: FONT_SIZES.sm,
        color: COLORS.textSecondary,
        marginBottom: SPACING.lg,
    },
    thresholdOptionsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: SPACING.sm,
        marginBottom: SPACING.xl,
    },
    thresholdOptionBtn: {
        width: '30%',
        aspectRatio: 1.8,
        backgroundColor: COLORS.inputBackground,
        borderRadius: BORDER_RADIUS.md,
        justifyContent: 'center',
        alignItems: 'center',
    },
    thresholdOptionBtnActive: {
        backgroundColor: COLORS.primary,
    },
    thresholdOptionText: {
        fontWeight: '600',
        fontSize: 14,
        color: COLORS.textPrimary,
    },
    thresholdOptionTextActive: {
        color: COLORS.textOnPrimary,
    },

    // Stepper UI in Modal
    stepperSection: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: SPACING.xl,
        gap: SPACING.lg,
    },
    stepperControlBtn: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: COLORS.inputBackground,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    stepperControlText: {
        fontSize: 24,
        fontWeight: '600',
        color: COLORS.textPrimary,
    },
    stepperValueContainer: {
        alignItems: 'center',
        minWidth: 100,
    },
    stepperValueText: {
        fontWeight: '700',
        fontSize: 26,
        color: COLORS.primary,
        letterSpacing: -0.5,
    },
    stepperValueLabel: {
        fontSize: 12,
        color: COLORS.textMuted,
        textTransform: 'uppercase',
        marginTop: -4,
    },

    customTargetsContainer: { marginTop: SPACING.md, backgroundColor: COLORS.background, borderRadius: BORDER_RADIUS.md, padding: SPACING.sm },
    customTargetsHeader: { fontSize: FONT_SIZES.xs, fontWeight: '600', color: COLORS.textMuted, marginBottom: 8, textTransform: 'uppercase' },
    customTargetRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
    customTargetName: { fontSize: FONT_SIZES.sm, color: COLORS.textPrimary, fontWeight: '500' },
    customTargetValue: { fontSize: FONT_SIZES.sm, color: COLORS.primary, fontWeight: '700' },
    optionsGroupSmall: { flexDirection: 'row', backgroundColor: COLORS.inputBackground, borderRadius: BORDER_RADIUS.md, padding: 4 },
    smallOptionBtn: { minHeight: Platform.OS === 'android' ? 48 : 44, paddingVertical: 6, paddingHorizontal: 16, borderRadius: BORDER_RADIUS.sm, alignItems: 'center', justifyContent: 'center' },

    // Palette Picker
    paletteSection: {
        padding: SPACING.md,
        gap: SPACING.sm,
    },
    paletteSectionLabel: {
        fontWeight: '600',
        fontSize: FONT_SIZES.xs,
        color: COLORS.textSecondary,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 4,
    },
    paletteGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: SPACING.sm,
    },
    paletteCard: {
        // 46% rather than a third, so exactly two fit and a seventh wraps.
        flexGrow: 1,
        flexBasis: '46%',
        padding: SPACING.sm + 2,
        backgroundColor: COLORS.inputBackground,
        borderRadius: BORDER_RADIUS.md,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    paletteCardActive: {
        borderColor: COLORS.primary,
        backgroundColor: COLORS.primaryLight,
    },
    // The card's own background is the palette's canvas colour, with its two
    // accents sitting on it — a miniature of the theme, not three dots.
    paletteSwatches: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        height: 34,
        paddingHorizontal: 9,
        borderRadius: BORDER_RADIUS.sm,
        borderWidth: 1,
        borderColor: COLORS.borderSubtle,
        marginBottom: SPACING.sm,
    },
    paletteDot: {
        width: 14,
        height: 14,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.08)',
    },
    paletteName: {
        fontWeight: '600',
        fontSize: FONT_SIZES.sm,
        color: COLORS.textPrimary,
    },
    paletteNameActive: {
        fontWeight: '700',
    },
    paletteDesc: {
        fontWeight: '400',
        fontSize: 10,
        color: COLORS.textSecondary,
        marginTop: 1,
    },
    timePickerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: SPACING.md, paddingTop: SPACING.md, borderTopWidth: 1, borderTopColor: COLORS.border },
    timePickerLabel: { fontSize: FONT_SIZES.sm, color: COLORS.textSecondary },
    timeBadge: { minHeight: Platform.OS === 'android' ? 48 : 44, justifyContent: 'center', backgroundColor: COLORS.primaryLight, paddingHorizontal: SPACING.md, paddingVertical: 6, borderRadius: BORDER_RADIUS.sm },
    timeText: { fontSize: FONT_SIZES.sm, fontWeight: '600', color: COLORS.primary },
    linkText: { fontSize: FONT_SIZES.md, fontWeight: '500', color: COLORS.textPrimary },
    chevron: { fontSize: 20, color: COLORS.textMuted },
    dangerCard: { backgroundColor: COLORS.dangerLight, alignItems: 'center', paddingVertical: SPACING.md },
    dangerText: { fontSize: FONT_SIZES.md, fontWeight: '600', color: COLORS.dangerText },
    logoutButton: {
        backgroundColor: COLORS.cardBackground,
        borderRadius: 0,
    },
    deleteButton: {
        backgroundColor: COLORS.cardBackground,
        borderRadius: 0,
    },
    accountButtonContent: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: SPACING.md,
        gap: SPACING.md,
    },
    logoutIcon: {
        fontSize: 24,
        color: COLORS.warningText,
    },
    deleteIcon: {
        fontSize: 24,
        color: COLORS.dangerText,
    },
    accountButtonTextContainer: {
        flex: 1,
    },
    accountButtonTitle: {
        fontWeight: '600',
        fontSize: FONT_SIZES.md,
        color: COLORS.textPrimary,
        marginBottom: 2,
    },
    accountButtonSubtitle: {
        fontWeight: '400',
        fontSize: FONT_SIZES.xs,
        color: COLORS.textSecondary,
    },
    aboutContainer: { alignItems: 'center', marginTop: SPACING.lg },
    appName: { fontSize: FONT_SIZES.md, fontWeight: '700', color: COLORS.textMuted },
    version: { fontSize: FONT_SIZES.xs, color: COLORS.textMuted, marginTop: 4 },
    legalRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: SPACING.sm },
    legalLink: { fontSize: FONT_SIZES.xs, color: COLORS.primary, textDecorationLine: 'underline' },
    legalDot: { fontSize: FONT_SIZES.xs, color: COLORS.textMuted },

    // Sync button styles
    syncButton: {
        minHeight: Platform.OS === 'android' ? 48 : 44,
        justifyContent: 'center',
        backgroundColor: COLORS.primaryLight,
        paddingHorizontal: SPACING.md,
        paddingVertical: 8,
        borderRadius: BORDER_RADIUS.sm,
    },
    syncingButton: {
        opacity: 0.7,
    },
    syncButtonText: {
        color: COLORS.primary,
        fontWeight: '600',
        fontSize: FONT_SIZES.sm,
    },

    // Login button styles
    loginButton: {
        backgroundColor: COLORS.cardBackground,
        borderRadius: BORDER_RADIUS.md,
        padding: SPACING.lg,
        borderWidth: 1,
        borderColor: COLORS.primary,
    },
    loginButtonText: {
        fontWeight: '600',
        fontSize: FONT_SIZES.md,
        color: COLORS.primary,
        marginBottom: SPACING.xs,
    },
    loginButtonSubtext: {
        fontWeight: '400',
        fontSize: FONT_SIZES.sm,
        color: COLORS.textSecondary,
    },



    // Modal Styles
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    centeredOverlay: { justifyContent: 'center', alignItems: 'center' },
    modalContent: { backgroundColor: COLORS.cardBackground, borderTopLeftRadius: BORDER_RADIUS.xl, borderTopRightRadius: BORDER_RADIUS.xl, padding: SPACING.xl, paddingBottom: Platform.OS === 'ios' ? 40 : SPACING.xl },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
    modalTitle: { fontSize: FONT_SIZES.lg, fontWeight: '700', color: COLORS.textPrimary },
    modalCloseText: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, letterSpacing: 0.5 },
    modalSubtitle: { fontSize: FONT_SIZES.sm, color: COLORS.dangerText, marginBottom: SPACING.lg },
    backupInput: { backgroundColor: COLORS.inputBackground, borderRadius: BORDER_RADIUS.md, padding: SPACING.md, fontSize: FONT_SIZES.sm, color: COLORS.textPrimary, minHeight: 100, textAlignVertical: 'top', marginBottom: SPACING.lg, ...Platform.select({ web: { outlineStyle: 'none' } }) },
    modalActions: { flexDirection: 'row', gap: SPACING.md },
    modalButton: { flex: 1, paddingVertical: SPACING.md, borderRadius: BORDER_RADIUS.md, alignItems: 'center' },
    modalButtonCancel: { backgroundColor: COLORS.inputBackground },
    modalButtonConfirm: { backgroundColor: COLORS.primary },
    modalButtonTextCancel: { fontSize: FONT_SIZES.md, fontWeight: '600', color: COLORS.textSecondary },
    modalButtonTextConfirm: { fontSize: FONT_SIZES.md, fontWeight: '700', color: COLORS.background },

    // Reset Modal Styles
    resetModalContent: { backgroundColor: COLORS.cardBackground, borderTopLeftRadius: BORDER_RADIUS.xl, borderTopRightRadius: BORDER_RADIUS.xl, padding: SPACING.xl, paddingBottom: Platform.OS === 'ios' ? 50 : SPACING.xxl, alignItems: 'center' },
    resetDragHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.border, marginBottom: SPACING.xl },
    resetEmoji: { fontSize: 56, marginBottom: SPACING.md },
    resetTitle: { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary, marginBottom: SPACING.sm },
    resetDescription: { fontSize: FONT_SIZES.sm, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: SPACING.md, paddingHorizontal: SPACING.lg },
    resetWarning: { fontSize: FONT_SIZES.sm, color: COLORS.dangerText, fontWeight: '600', textAlign: 'center', marginBottom: SPACING.xl },
    resetActions: { flexDirection: 'column', gap: SPACING.sm, width: '100%' },
    resetButton: { paddingVertical: SPACING.md + 2, borderRadius: BORDER_RADIUS.md, alignItems: 'center', width: '100%' },
    resetButtonCancel: { backgroundColor: COLORS.successLight },
    resetButtonConfirm: { backgroundColor: COLORS.dangerLight },
    resetButtonCancelText: { fontSize: FONT_SIZES.md, fontWeight: '700', color: COLORS.successDark },
    resetButtonConfirmText: { fontSize: FONT_SIZES.md, fontWeight: '700', color: COLORS.dangerText },
});

export default SettingsScreen;
