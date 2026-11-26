import { friendlyError } from '../friendlyError';
import { formatSyncFreshness } from '../syncStatus';
import { suppliedG4Timetable } from '../cohortTimetable';

const err = (message, extra = {}) => Object.assign(new Error(message), extra);

describe('friendlyError structured portal codes', () => {
    it.each([
        ['CONTACT_MISSING', 'No contact linked in Chalkpad'],
        ['EMAIL_MISSING', 'No email linked in Chalkpad'],
        ['ACCOUNT_INACTIVE', 'College account inactive'],
        ['VALIDATION_ERROR', 'Check your details'],
        ['OTP_EXPIRED', 'Code expired'],
        ['OTP_LOCKOUT_WARNING', 'Too many wrong codes'],
        ['PORTAL_TIMEOUT', 'College portal took too long'],
        ['PORTAL_UNEXPECTED', 'College portal hiccup'],
    ])('maps %s to actionable guidance rather than "not responding"', (code, expectedTitle) => {
        const out = friendlyError(err('College message', { status: 502, code }), 'signin');
        expect(out.title).toBe(expectedTitle);
        expect(out.title).not.toBe('Our college is not responding');
    });
});

describe('formatSyncFreshness', () => {
    it('formats active sync, offline, relative freshness, and updated subject counts', () => {
        expect(formatSyncFreshness({ isSyncing: true })).toBe('Updating attendance…');
        expect(formatSyncFreshness({ isOnline: false, lastSyncAt: new Date().toISOString() }))
            .toBe('Offline — showing saved copy');
        expect(formatSyncFreshness({ lastSyncAt: new Date().toISOString(), changedCount: 2 }))
            .toBe('Updated just now · 2 subjects updated');
        expect(formatSyncFreshness({ lastSyncAt: new Date(Date.now() - 4 * 60000).toISOString() }))
            .toBe('Updated 4m ago');
    });
});

describe('G4 cohort detection excludes fresh batch subjects', () => {
    it('returns null for first-year / non-G4 courses', () => {
        expect(suppliedG4Timetable([
            { id: 's1', name: 'Engineering Mathematics I', code: '26MAT0101' },
            { id: 's2', name: 'Programming in C', code: '26CSE0101' },
        ])).toBeNull();
    });
});
