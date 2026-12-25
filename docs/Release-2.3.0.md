# Presence 2.3.0 release record

25 December 2026. Supersedes the local release status in [Implementation-Progress.md](Implementation-Progress.md). The [roadmap](Presence-Implementation-Plan.md) is a backlog, not a list of shipped features.

## Android

The public 2.1.0 APK is package com.presence.app, code 9, OTA disabled. The new 2.3.0 APK is the same package, code 11 and the same signer. The [signed release](https://github.com/Gurjoban0004/presence-releases/releases/tag/v2.3.0) was downloaded again and compared byte for byte. SHA-256 is `22c280ad2ff6cf5448b4d3d2ae12c96250dc4c374689c4eee3736905e604f7f5`. Run `bash scripts/verify-apk.sh path/to.apk` from the repository with Android Build Tools installed.

The [EAS build](https://expo.dev/accounts/jobanpanjeta/projects/presence/builds/a62e8434-eb11-4854-941b-4f0866a36ffb) uses the production channel and runtime `ef526fa31e2d246e28584b7c36e4185cf8932c88`. The packaged fingerprint, local resolution and EAS runtime agree. The production manifest request returned 204 before any OTA was published. This is the expected empty channel response. Keep the embedded app as the offline fallback. Compatible updates check on launch and on foreground after a four-hour cooldown. Check updates in Settings bypasses that cooldown and offers restart. Changes to native dependencies, permissions or runtime require a new APK.

The preview channel served update `01a2acc6-e86e-729a-bc65-731cb5969052` for that runtime. The downloaded JS bundle and six assets all matched the manifest SHA-256 hashes. This check left the production channel unchanged. A device still needs to exercise installation and restart.

For the next change, run tests, resolve the runtime with `npx expo-updates runtimeversion:resolve --platform android`, and compare to the target APK. Follow [android-updates.md](android-updates.md) for the preview and production commands. Test a preview build, launch offline, download, restart, verify the active ID and test rollback before promoting a bundle. Keep the original signer. Never publish client secrets in an OTA.

## Android migration notice — draft only

**Hold until the semester starts and the owner approves sending. No scheduled send.** Use the Admin announcement form with an expiry of 336 hours. Existing 2.1.0 clients contain the announcement reader and no dedicated latest-version banner. Opening the app online is necessary. The announcement is dismissible. Do not raise the legacy minimum. Share the update page separately for users who no longer open the app.

> Android update available
>
> Open presence.runs-on.dev/update and install over your current app. Keep the old app installed. Web users can reopen Presence.

## Notifications and controls

- Android schedules the coming week on device. Foreground and background refresh rebuild the queue. Background execution, force-stop and battery restrictions affect timing. Test both reminder switches separately, denial, returning from OS settings, reboot and opening a tapped notification.
- Web reminders require a supported browser, user tap and confirmed registration for this account on this installation. On iPhone, use the installed Home Screen app. Registration no longer depends on sending an admin test message. Foreground, connectivity and sync events repair opted-in registrations. Older unbound permissions need one explicit enable action on this device.
- Morning, midday and afternoon jobs run Monday through Saturday. They select upcoming matching classes, skip holidays and inferred times, and avoid confident advice when the register is stale. Delivery depends on the provider, network and OS. An accepted registration is separate from confirmed device receipt.
- Production PUSH_OPT_IN_LIMIT is 2000 per run, only for v2 confirmed registrations. Remove it and redeploy to pause broad delivery. Legacy allowlist and cap remain separate. Do not send live test traffic to students. Monitor failures, pruning and duration before raising the cap.

## Checks and outstanding work

- Production verification on 25 December covered the landing page, update page, APK redirect, byte ranges, PWA bundle, manifest and all 20 offline cache entries. The session endpoint reported a missing token correctly. The push job rejected an unauthenticated dry run. No live test notifications or announcements were sent.
- Firestore rules compiled and were released to presence-7a1b6. API regression tests use synthetic OTP responses and isolate Firebase activity and rate limits. Previously captured session values may remain in Git history. Invalidate any still-active captured sessions at the issuer.

- Firestore emulator checks cover anonymous access, owner, other account, revoked, closed account, reauthenticated owner, private collections and scoped deletion. Run scripts/check-firestore-rules.cjs with FIRESTORE_EMULATOR_HOST set to 127.0.0.1 and the emulator port, and @firebase/rules-unit-testing available through NODE_PATH. Only demo-presence is used.
- Dependency audit of deployed dependencies went from 49 findings to 15, including zero critical, eight high and seven moderate. Remaining paths include navigation/query parsing, SVG tooling and Expo build utilities. Validate supported upgrades separately. Do not force framework downgrades.
- No device proof yet for an in-place Android upgrade, notification delivery with the app closed, or an OTA restart and rollback. Recheck an installed iPhone, an Android phone and the old APK. Keep real Circles off pending cross-device approval, revocation and timetable matching checks. Admin PWA has a local sample comparison only.
- Other open roadmap items include shorter sessions and web cookie migration, retention for historic data, durable cloud conflict resolution, semester rollover, adoption cohort reporting, widgets and forecasts. No claim of security certification or full roadmap completion.
