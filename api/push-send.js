/**
 * Vercel Cron: personalised, timetable-aware Web Push.
 *
 * Three once-daily jobs call this endpoint with morning, midday or afternoon.
 * The cron secret gates both groups. Explicit opt-ins and legacy pilot
 * devices have independent limits. A missing class, holiday or inferred timetable sends
 * nothing; uncertain attendance sends neutral guidance rather than a guess.
 */

const crypto = require('crypto');
const { cleanSubscription } = require('./_push-device');
const webpush = require('web-push');
const { FieldValue } = require('firebase-admin/firestore');
const { adminDb } = require('./_firebase-admin');
const { buildPersonalizedNotification, localDay } = require('./_push-personalization');

const MAX_SUBSCRIPTIONS = 5000;
const VALID_SLOTS = new Set(['morning', 'midday', 'afternoon']);

function allowedRecipients() {
    return new Set(String(process.env.PUSH_ALLOWED_USER_IDS || '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean));
}

function maxTargets() {
    const configured = Number(process.env.PUSH_MAX_TARGETS || 1);
    return Number.isInteger(configured) && configured > 0 ? configured : 1;
}

function currentSemesterId(now = new Date()) {
    const local = new Date(now.getTime() + 330 * 60 * 1000);
    const month = local.getUTCMonth() + 1;
    const year = local.getUTCFullYear();
    if (month >= 8) return `fall-${year}`;
    if (month <= 5) return `spring-${year}`;
    return `summer-${year}`;
}

async function profileFor(target, now) {
    if (target.data.profile) {
        return { profile: target.data.profile, updatedAt: target.data.profileUpdatedAt };
    }
    try {
        const snap = await adminDb.doc(`users/${target.userId}/semesters/${currentSemesterId(now)}`).get();
        const profile = snap.exists ? snap.data() : null;
        return { profile, updatedAt: profile?._lastModified || null };
    } catch {
        return { profile: null, updatedAt: null };
    }
}

function authorized(req) {
    const secret = process.env.CRON_SECRET;
    if (!secret) return false;
    const expected = Buffer.from(`Bearer ${secret}`);
    const given = Buffer.from(String(req.headers.authorization || ''));
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

module.exports = async function handler(req, res) {
    if (!authorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const slot = String(req.query?.slot || '');
    if (!VALID_SLOTS.has(slot)) return res.status(400).json({ error: 'Invalid notification slot' });

    const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) {
        return res.status(500).json({ error: 'VAPID keys not configured' });
    }
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

    const allowed = allowedRecipients();
    // The release switch applies only to devices enrolled by an explicit tap
    // in the new client. Existing pilot restrictions stay in place.
    const configured = Number(process.env.PUSH_OPT_IN_LIMIT);
    const publicLimit = Number.isInteger(configured) && configured > 0 && configured <= MAX_SUBSCRIPTIONS ? configured : 0;
    if (!publicLimit && allowed.size === 0) return res.status(503).json({ error: 'No push recipients configured' });
    const dryRun = String(req.query?.dryRun || '') === '1';
    const now = new Date();

    let sent = 0, skipped = 0, pruned = 0, failed = 0;
    try {
        const rollupPromise = (slot === 'morning' && !dryRun)
            ? Promise.resolve()
                .then(() => require('./admin-analytics').refreshAdminRollups())
                .catch((err) => {
                    console.warn('push-send warmup failed (non-critical):', err.message);
                    return { error: err.message };
                })
            : Promise.resolve(null);

        // An unfiltered collection group scan needs no composite index. New
        // opt-outs delete their document. Bound reads at our deployment scale.
        const snap = await adminDb.collectionGroup('push').limit(MAX_SUBSCRIPTIONS).get();

        const enrolled = [], pilots = [];
        snap.forEach((docSnap) => {
            const data = docSnap.data();
            if (!data.enabled || !cleanSubscription(data.subscription)) return;
            const match = /^users\/([\w-]{1,64})\/push\/[^/]+$/.exec(docSnap.ref.path);
            if (!match) return;
            const userId = match[1];
            const target = { data, docSnap, userId };
            if (data.consentVersion === 2) {
                if (publicLimit) enrolled.push(target);
            } else if (allowed.has('*') || allowed.has(userId)) {
                pilots.push(target);
            }
        });
        if (enrolled.length > publicLimit) return res.status(409).json({ error:'Opt-in limit exceeded' });
        // An over-cap pilot must never prevent a separately consented class reminder.
        const pilotBlocked = pilots.length > maxTargets();
        if (pilotBlocked && !enrolled.length) {
            return res.status(409).json({
                error: 'Push target limit exceeded',
                matched: pilots.length,
                limit: maxTargets(),
            });
        }
        const targets = pilotBlocked ? enrolled : enrolled.concat(pilots);

        for (let i = 0; i < targets.length; i += 16) {
            await Promise.all(targets.slice(i, i + 16).map(async (target) => {
                try {
                    const revoked = await adminDb.doc('admin/revokedUsers/items/' + target.userId).get();
                    if (revoked.exists) { skipped++; return; }
                    const { profile, updatedAt } = await profileFor(target, now);
                    const notification = buildPersonalizedNotification(profile, slot, now, updatedAt);
                    if (!notification || target.data.lastSentKey === notification.key) {
                        skipped++;
                        return;
                    }
                    if (dryRun) return;

                    const { key, ...payload } = notification;
                    const claimed = await adminDb.runTransaction(async tx => {
                        const latest = await tx.get(target.docSnap.ref);
                        // Respect an opt-out, key change or new profile since the initial scan.
                        if (target.docSnap.updateTime && !target.docSnap.updateTime.isEqual(latest.updateTime)) return false;
                        const current = latest.data();
                        if (!current?.enabled || current.lastSentKey === key || current.leaseUntil > Date.now() ||
                            current.profileUpdatedAt?.toMillis?.() !== target.data.profileUpdatedAt?.toMillis?.()) return false;
                        tx.update(target.docSnap.ref, {leaseUntil:Date.now()+120000});
                        return true;
                    });
                    if (!claimed) { skipped++; return; }
                    await webpush.sendNotification(target.data.subscription, JSON.stringify(payload), { TTL: 30 * 60, timeout: 6000 });
                    sent++;
                    await target.docSnap.ref.update({ lastSentKey:key, lastSentAt:FieldValue.serverTimestamp(), leaseUntil:0 });
                } catch (err) {
                    if (!dryRun && (err.statusCode === 404 || err.statusCode === 410)) {
                        pruned++;
                        await target.docSnap.ref.delete().catch(() => {});
                    } else {
                        failed++;
                    }
                }
            }));
        }

        const warmup = await rollupPromise;
        return res.status(200).json({
            ok: true,
            slot,
            date: localDay(now).dateKey,
            dryRun,
            matched: targets.length,
            ...(pilotBlocked ? { blockedPilotDevices: pilots.length } : {}),
            sent,
            skipped,
            pruned,
            failed,
            ...(warmup ? { warmup } : {}),
        });
    } catch (err) {
        console.error('push-send failed:', err.message);
        return res.status(500).json({ error: 'Send failed' });
    }
};
