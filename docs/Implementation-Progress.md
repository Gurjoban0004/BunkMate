# Presence implementation progress

**24 December 2026 · Local development · Baseline d0fc846**

[Original roadmap](Presence-Implementation-Plan.md) · [Android release notes](android-updates.md)

Circles is disabled by default. This change prepares an internal pilot. The published APK, production database, remote flags, deployed rules, signing credentials and public download redirect are unchanged. The working tree still uses version 2.2.0 and Android version code 10. Do not distribute this build as a new release.

## Phase status

| Phase | Implemented locally | Release work remaining |
|---|---|---|
| 2.2.1 · Attendance | Ordered skip spending across repeated classes, official and projected numbers, pending-period reservations on Today, at-limit labels, inherited targets, choice for legacy 75% goals, stricter subject matching and register validation | Check real timetable variations, corrections and partial marks across all surfaces. Web push still lacks the complete planning history. |
| 2.2.2 · Privacy | Research upload paths disconnected on both sides, legacy withdrawal, clearer notices, safer credential storage, logout cleanup, reconnect guard, access checks, owner-only rules, scoped server removal and archive exclusions | Test the rules and removal workflow in isolation. Replace long-lived sessions, add browser HttpOnly session handling, invalidate credentials across devices and define retention for older data. |
| 2.3 · Sync | Earlier concurrency guard, account checks, cloud restore attempt before onboarding saves, separate fetch and check times, local change history, background leave updates and merged calendar days, cached analytics reads before bulk scans | Cloud restore is best effort. Finish revision conflicts, durable retries, semester transitions, record-level diffs and measured request budgets. |
| 3.0 beta · Circles | Shared Android and web screen, Today shortcut, invitations, explicit review, unanimous approval, limited projections, subject controls, pauses, ownership transfer and removal | Verify cross-device revocation, offline retries, real schedule matching, web deep links, Android sharing, QR scanning, accessibility and small-screen layouts. |
| 3.0 · Migration | Android-only minimum setting, version-specific download validation, reminder cooldown and a recent Android breakdown in Admin | Verify the actual signing certificate, signed in-place upgrade, OTA compatibility, rollback, stable adoption cohort and an approved release link. |
| 3.1 · Planning | Next eligible class, one-day and two-class-day comparisons over the next week, one active class vote per member per Circle | Add custom ranges, history and more flexible alternatives if the pilot validates demand. |
| 3.2 and 3.5 | Deferred | Widgets, full archive, expanded academic features and forecasting need separate validation. |

Keep Expo, React Native, Node and Firebase for the current 113 users and expected lifetime audience below 1,000. Measure latency, college requests, Firestore operations and failure rates before considering infrastructure changes.

## How a Circle works

1. An authenticated student chooses a name, colour, alias and fields. A Circle has up to eight members. Each account can join up to three. Only an alias and a decision are shared by default for matching classes. A person with the invite and a valid session can preview aliases. Share links privately.
2. Owners issue a single-use code with a 15-minute lifetime. A replacement invalidates the previous code. QR and shared links put the code in the URL fragment. The invitee reviews the audience and requests admission. Every current member must approve the same request within 24 hours. Changing membership cancels outstanding approvals and votes.
3. Each member opens their Circle and taps **Sync college data** for a fresh published grid. Manual timetable edits remain personal. Goals refresh on opening a comparison. A decision requires a matching course, section, date, time and duration. Inferred times, ambiguous rows, missing history, hidden subjects and stale data can all prevent advice.
4. The server compares whole classes against the last college snapshot and the member’s chosen goal. It reserves all unposted earlier periods against the allowance, including between now and a future selection. An exact boundary is labelled **At limit**. A two-day comparison covers upcoming confirmed pairs on the viewer’s timetable. Friends may have extra classes. Check holidays and cancellations separately.
5. Member choices can reveal their current subject percentage, projection, spare periods or recovery periods. A vote is separate from attendance. Hidden or unavailable participants suppress a complete group verdict. No roll numbers, raw histories, leave details, personal timetable documents or credentials are returned to other members.
6. **Pause here** stops one Circle. **Pause all sharing** is available in Circles and Settings. Global pauses queue locally if connectivity fails. An online confirmation is required to stop future reads. Cooperating screens refresh every 10 seconds and expire an unanswered comparison after 15 seconds. A prior screenshot cannot be recalled. A per-Circle change requires connectivity.

These limits and timeouts are pilot defaults. The comparison checks for a grid under seven days old, a server attendance snapshot and goals under 24 hours old, and a subject mark within 31 days of the selected class. An open screen incurs repeated reads and limiter writes. Measure costs before opening enrollment.

## Internal verification

Use an isolated environment and synthetic accounts. The server and client switches are independent. Set the client switch before bundling. The client switch is public and provides no authorization.

| Setting | Purpose |
|---|---|
| CIRCLES_ENABLED=true | Enable server comparisons and capture published grids for enrolled accounts |
| EXPO_PUBLIC_CIRCLES_ENABLED=true | Show Circles in Android and web navigation |
| EXPO_PUBLIC_API_BASE_URL | Set the native client’s approved API origin for the test environment |
| EXPO_PUBLIC_TRUSTED_API_ORIGINS | Optional comma-separated list of additional build-approved origins |
| minAndroidVersion | New Android gate configuration. Set 0.0.0 to keep the gate off. Older clients may still read the legacy minVersion. |

The API uses the existing ERP session function with action circles and a separate operation. All membership and permission changes use server transactions. The three private collections are circles, circleProfiles and circleInvites. Expiration is enforced on read. Configure expiry cleanup for circleInvites.expiresAt and verify removal of stale requests. A server freeze blocks projections while preserving the list, stop, cancel, revoke, leave and delete operations.

### Local checks completed

| Check | Result |
|---|---|
| Original suite | 63 suites passed, 458 tests passed, 1 skipped |
| Final suite with Circles enabled | 71 suites passed, 480 tests passed, 1 skipped because the optional ERP capture was absent |
| Bundles | Expo web and Android Hermes exports succeeded with the client flag enabled |
| PWA packaging | The project build script produced the landing page, app shell, service worker and manifest, with no bundled APK release directory |
| Timetable fixture | 26 college periods grouped into 13 classes |
| Whitespace | Git diff check passed |

The suite uses synthetic sessions, mocked Firestore and local fixtures. Tests include repeated classes, boundary percentages, older unposted periods, invitation reuse, admission and cancellation, revoked members, hidden outputs, privacy switches, ownership changes, removal, credential storage, UI consent and disappearance of offline results. The test inventory changed when automatic enrollment was retired. A GitHub Actions workflow runs the suite and both exports on future pushes and pull requests.

### Before a pilot

- [ ] Exercise the Firestore rules in an emulator with unauthenticated, owner, other-account, revoked and recently removed identities. Confirm clients cannot directly access Circle documents. Test concurrent approvals, cancellation, logout, device switching and offline recovery.
- [ ] Test scoped deletion on disposable data. It requires a session issued within ten minutes and no active or pending Circle membership. It removes the user tree, subscriptions, telemetry tree, current roster entry and attendance cache. Operational logs, activity history, backups, authentication records and a closure marker can remain. Old credentials on other devices and concurrent writes still require coordinated invalidation. Research withdrawal is separate and needs the original installation.
- [ ] Check ERP parser variants and all supported devices. The PWA keeps the reusable credential token in memory, so it can require sign-in again after a reload. Its session token still uses browser storage. Review the revised privacy copy before distribution.
- [ ] Use a test environment with the server switch enabled and two test builds. The invite link currently targets the public Presence host. Use copied codes for isolated testing. Confirm foreground refresh and pause propagation under a delayed network. Check the PWA offline shell and Android share sheet.
- [ ] Verify package com.presence.app, a higher version code, the original release signer and a compatible Expo runtime. Test installing over the oldest surviving APK without uninstalling. Test a preview OTA update and rollback. A JavaScript export alone does not establish any of these.
- [ ] Publish a verified version-specific APK only after approval. The existing public redirect points to 2.1.0. Test a soft banner first, and provide a separate opt-in download route for installs without banner or OTA support. Keep the legacy minimum unchanged. Measure upgrade success before any hard gate.
- [ ] Audit archive contents and signed artifacts, test Firebase and release configuration, and obtain a separate security review. No production audit or security certification is implied by these checks.
