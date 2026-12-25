# Presence | Implementation plan

**20 December 2026 · Android and PWA · Original plan**
**Baseline** v2.2.0 at `d0fc846` and the `v2.1.0` Git tag. Joban reports 113 users and expects at most 1,000 over the product's lifetime. Daily activity and peak concurrency remain unmeasured.

**Product promise** A student can open Presence between lectures and answer “Can I miss this class?” in under ten seconds. With friends, they can answer “Can we all miss it?” without exchanging screenshots or giving up control of private records.

**First release decision** Fix individual recommendations and account isolation before sharing results. Keep Expo, React Native, Node.js, Vercel and Firebase. Add TypeScript gradually, validate incoming data and measure real traffic. Prepare one compatible Android update with the native capabilities needed for Circles.

**How to use this document** Each unchecked item is proposed work. The release numbers, limits, timelines and targets are planning choices. Confirm them before committing to a public release. No implementation, access-policy changes or deployment are part of this document.

[Release sequence](#release-sequence) · [Evidence](#evidence) · [Attendance](#attendance) · [Security and privacy](#security-and-privacy) · [Circles](#circles) · [Experience](#experience) · [Android migration](#android-migration) · [Stack decision](#stack-decision) · [Verification](#verification) · [Later work](#later-work)

## Private pilot · 25 December 2026

Presence 2.3.0 supports the Circles pilot on Android and the PWA. The milestones below are the original proposal. Keep the semester announcement in draft until the owner requests it.

- Access comes from the signed college session. Vercel holds the tester list in the sensitive production variable `CIRCLES_PILOT_ROLLS` alongside the existing single admin. Keep account identifiers out of source, logs and client configuration. To stop new reads, set `CIRCLES_ENABLED=false` and redeploy.
- Members can share a list of current subjects or select individual ones. The list starts private. A new member joining clears existing members’ list grants. New subject codes require fresh consent. An open detail screen refreshes every 10 seconds and expires after 15 seconds without a response. Attendance data at least 24 hours old stays hidden.
- Before widening access, test a PWA and an Android phone with separate accounts. Create a duo, approve the request, share one subject, confirm counts and percentages, then pause, resume, go offline and leave. Confirm the other phone loses access. Test background notifications and a cold restart after an Android update.
- Existing 2.3.0 installs can fetch compatible updates on launch. Android installs without OTA support need the signed upgrade from [the update page](https://presence.runs-on.dev/update). Keep the existing installation in place.

## Release sequence

| Milestone | Work to ship | Exit condition |
|---|---|---|
| 2.2.1, internal | Repeated classes, inherited targets, coverage dates and parser safeguards | All known wrong-verdict examples pass |
| 2.2.2, internal | Session cleanup, account separation, deletion, research consent, deployment exclusions | Two-account tests and deletion checks pass |
| 2.3, reliability | Shared decision logic, reliable synchronization, trusted records, migration tests and baseline metrics | Android and web agree on the same fixtures. Older clients still work safely |
| 3.0 beta | Private Circles, new navigation, permission review, group decisions and Android upgrade pilot | Participants can revoke visibility. Signed in-place upgrade and compatible OTA verified |
| 3.0 stable | Polished Android and PWA flows, invitation page, group recommendations and release monitoring | No unresolved privacy or verdict blockers. Recovery path tested |
| 3.1 | Multi-day group planning and lightweight polls | Plans respect every participant's individual rules |
| 3.2 | Widgets, semester archive, reminder and accessibility enhancements | Archive and notification behaviour verified on real devices |
| 3.5, exploratory | Academics, forecasting and natural-language planning | Supported data access, consent, evaluation and a clear benefit |

The early numbers organize work. Ship critical server and web fixes promptly. Combine native changes where safe to reduce repeated APK installations. Ship a separate Android safety fix sooner if waiting for Circles would leave users exposed.

**First implementation session**

- [ ] Restore a reproducible dependency install, pin a supported Node LTS compatible with the lockfile and run the existing suites in CI.
- [ ] Capture the four attendance regressions below before changing behaviour. Use fictional students and sanitized fixtures.
- [ ] Inventory what actually runs in production, including the signed APK, OTA runtime, Firestore rules, account permissions and public download destination.
- [ ] Pause automatic research collection pending explicit consent. Check build exclusions before another cloud build.
- [ ] Prototype Today, Circles, the class comparison, invitation, privacy and update screens together. Review the flows before restructuring navigation.

## Evidence

### What was verified

The earlier review inventoried 369 tracked files, found 63 test files and parsed 266 JavaScript and TypeScript-family files, including 12 adjacent development tools. Focused Node checks passed 162,400 combinations of totals, attended periods and targets for the base skip and recovery formulas. These checks cover the arithmetic only.

| Observation | Evidence and consequence |
|---|---|
| A whole-day skip can be wrong | Reproduced with two separated two-period sessions of one subject. Today spent the same allowance twice. The combined planner allowed one |
| Imported subjects can ignore a changed default | Reproduced an imported 75% target still governing after the default changed to 80% |
| One subject can appear fresher than it is | Reproduced a newer global register date suppressing a pending pair and changing Attend to Skip |
| Theory and lab can be merged | Synthetic Computer Networks and Computer Networks Lab records matched despite different IDs and course codes |
| Unexpected register format can corrupt history | Synthetic input showed positional header drift, identical names merging and an empty period being counted as present |
| Deletion is incomplete | With mocked storage, offline deletion issued no cloud write. Online deletion marked only the current semester. A marked record could still be loaded and ERP tokens remained |
| Research and disclosure differ | Source creates an identifier and consent timestamp automatically. The research path can store individual dated period marks, schedules, group and optional absence reasons |
| Android delivery is inconsistent | Repository config and Gradle say 2.2.0/build 10. The landing footer says 2.1.0/build 9 and the redirect targets v2.1.0. The tagged v2.1.0 source says build 8. Verify the binary itself |

**Limits of the evidence.** The original full Jest run and builds were blocked by missing dependencies and npm registry access. Live account isolation, production headers, active database rules, infrastructure privileges, deployed APKs, signing certificates, user distribution and OTA delivery have not been independently verified. No live penetration test occurred. Earlier conversational scores of roughly 7/10 for engineering and 5.5/10 for security were subjective impressions. Use the acceptance checks below for release decisions.

### Code map

| Concern | Starting points |
|---|---|
| Decisions | [Attendance](../src/utils/attendance.js), [day planner](../src/utils/planner.js), [combined plan](../src/utils/planner/combinedSkipPlan.js), [semester window](../src/utils/planner/semesterWindow.js) |
| ERP | [Register parser](../api/erp-calendar.js), [attendance response](../api/erp-attendance.js), [mapper](../src/utils/erpAttendanceMapper.js), [timetable](../api/erp-timetable.js) |
| Sync and storage | [App state](../src/context/AppContext.js), [foreground](../src/hooks/useErpAutoSync.js), [background](../src/services/backgroundSync.js), [storage](../src/storage/storage.js) |
| Identity | [Session utilities](../api/_session-utils.js), [data session](../api/_data-session.js), [ERP storage](../src/storage/erpTokenStorage.js), [Firebase helpers](../src/utils/firebaseHelpers.js), [rules](../firestore.rules) |
| Privacy | [Notice](../src/config/legal.js), [research state](../src/storage/researchStorage.js), [request tagging](../src/services/erpService.js), [research actions](../api/research.js), [telemetry](../src/services/telemetry.js) |
| Delivery | [Android notes](android-updates.md), [Expo config](../app.json), [build profiles](../eas.json), [build exclusions](../.easignore), [web routing](../vercel.json), [service worker](../public/sw.js) |

## Attendance

### One decision for every screen

Keep the tested period-based mathematics. College totals remain authoritative. Register history explains those totals and must never be added to them twice. A two-period physical class consumes two periods together. Round only the displayed percentage.

Build one pure evaluator with subject ID, confirmed totals, subject goal or inherited default, coverage date, pending periods, ordered sessions, cancellations, holidays, term end and local time. Return the decision, projected fraction, remaining allowance, recovery requirement, confidence and a short explanation. Use it for Today, Subjects, both planners, Android reminders, web push and server-side Circle summaries. Keep a shared test suite across runtimes.

| Acceptance example | Expected answer |
|---|---|
| 24/30, 75% goal, two separate two-period sessions | Missing one gives 24/32 = 75%. Missing both gives 24/34 = 70.6%. The whole day cannot be skipped |
| 24/30, default changed to 80%, no personal override | Missing two periods gives 75%. Show Attend. An explicitly chosen 75% override remains valid |
| A's last register date is Thursday. B has a Saturday update. A's Friday class is unpublished | Keep A's Friday periods pending. No credit from B's publication. Show A's actual coverage date |
| Lecture and lab share part of their names but have distinct stable identifiers | Keep both records separate regardless of input order. Do not transfer marks |

- [ ] Use a missing or null goal for inheritance. For legacy 75% goals of uncertain origin, preview the migration and let the user keep explicit choices.
- [ ] Aggregate every proposed missed session by subject in time order. Future attendance cannot fund an earlier skip. Distinguish exactly at goal from having spare allowance.
- [ ] Display official percentage, unpublished periods and a conservative projection separately. Count unresolved scheduled periods as potential misses for planning only. No invented attendance changes.
- [ ] Suppress positive verdicts when subject identity, session size, register coverage or schedule is too uncertain. Show “Needs sync” or “Check timetable” with a recovery action. Re-evaluate on day and class boundaries.
- [ ] Treat a partial subject-day carefully. One published session does not establish that every later period has been posted. Match by stable ID, date and period where possible.
- [ ] Preserve stable ERP IDs through the whole mapping process. Reject conflicting codes. Use fuzzy names only for suggestions when identifiers are missing. Require confirmation for ambiguity.
- [ ] Validate header-to-row alignment, known marks, dates, counts and completeness. Unrecognized cells stay unknown. Quarantine inconsistent responses and preserve the last valid snapshot.
- [ ] Apply verified corrections, including decreases and leave-only changes. Keep an attendance change log with previous and new totals, corrected records, new absences, DL/ML changes and removed lectures.

### Synchronization and continuity

- [ ] Share a single normalization and merge routine across first import, reconnect, foreground and Android background tasks. Avoid replacing a whole day's records with a partial result.
- [ ] Reserve a sync before awaiting storage. Deduplicate concurrent requests, reject outdated results after account changes, and prevent background jobs overwriting newer preferences.
- [ ] Show separate times for the last check, last successful ERP fetch and latest subject mark. A cached reply must retain its original timestamp. Distinguish an empty term from a parser error.
- [ ] Scope local state to account and semester. Restore an existing cloud account before first upload on a new device. Resolve conflicts using revisions, change tracking and a retry queue.
- [ ] Detect materially changed subjects or term identifiers. Ask before archiving. Preserve previous terms, retire obsolete cohort defaults and support section changes. Treat month-based semester IDs as a hint.
- [ ] Keep personal attendance available offline. Simulations, personal goals, manual timetable edits and polling responses must never become official marks.

## Security and privacy

**Threat model.** Assume a curious or determined student can understand and change their own client, with or without AI assistance. Also plan for a lost phone, a shared university computer, leaked invitations, excessive traffic, misleading screenshots, compromised administrator access, unofficial APKs and compromised release accounts. A local display can be changed. Every protected action and every verified attendance response must be authorized independently on the server.

**Retain and verify** the separate Android release signing configuration, disabled Android backups, SecureStore integration, server-derived identity, server-side administrator allowlist, OTP limits, Firestore owner checks, private admin collections, explicit cache exclusions for APIs, CSP, HTTPS enforcement headers and existing audit tests.

### P0 · Before expanding access

| Work | Required result |
|---|---|
| Remembered login | The current persistent token contains recoverable encrypted ERP credentials. Prefer a supported revocable session. If unavailable, default to shorter sessions with explicit reauthentication. Explain any optional remembered login accurately. Remove unconditional “zero password storage” claims |
| Session lifecycle | Replace year-long maximum token ages with a renewable, revocable design. Separate the app session from college authentication. Pilot 15–30 minute access sessions, 30-day remembered-device limits and 10–15 minute admin inactivity timeouts. Avoid unsolicited OTPs |
| Native storage | Keep secrets in SecureStore only. On failure, use a temporary session or require sign-in. Clear prior fallback copies after a verified migration. Keep device IDs separate from proof of identity |
| Browser storage | Migrate sensitive web sessions from JavaScript-readable storage to Secure, HttpOnly cookies with appropriate SameSite, origin and CSRF controls. Offer a nonpersistent shared-device mode. Ask before retaining offline data |
| Logout and switching | Stop pending syncs and pings, unsubscribe private notifications, clear ERP tokens and account-scoped caches, sign out of Firebase, clear selected identity and invalidate the app session. Ensure an old request cannot restore the prior user. Reject mismatched reconnects or require an explicit account switch |
| Revocation | Coordinate backend session invalidation, Firebase refresh-token revocation and data access rules. If permission cannot be checked, deny protected reads or writes. Preserve the user's personal offline view on a trusted device |
| Account deletion | Provide an authenticated, retry-safe backend job. Cover profile, all semesters and subcollections, push records, caches, activity, photos, research withdrawal and identity records. Stop ongoing collection. Document any mandatory retention. A pending or offline request must never be presented as complete |
| Research | Disable default enrolment. Explain precisely what is collected, record the actual choice and notice version, separate reasons from attendance consent, and provide withdrawal. Review past records and decide which to remove. Do not assume a UUID guarantees anonymity |
| Administrator safety | Require independent MFA or passkeys, least privilege, short sessions, fresh authorization for sensitive operations, protected audit records, masked student data and emergency account recovery. Limit configurable API and download destinations to approved origins |
| Builds and secrets | Mirror relevant Git exclusions in the EAS archive rules. Exclude local environment files, private portrait caches, service credentials and development artifacts. Inspect the upload archive. Protect GitHub, Expo, Vercel, Firebase and recovery email with MFA. Document rotation, recovery and rollback ownership |

**Account deletion detail.** A research ID is currently install-scoped. Before clearing it, complete or securely queue withdrawal for the relevant participant. Do not link unrelated anonymous datasets to student identities simply to simplify deletion. Show the user the status of each request and document cases where recovery after uninstall is impossible.

### P1 · Data integrity, resilience and monitoring

- [ ] Move verified records into a separate backend-writable collection. Keep the existing semester documents as legacy user state while older clients migrate. Publish fresh, validated server snapshots before enabling Circle reads. Do not promote client-written history to verified status.
- [ ] Allow students to edit only permitted preference fields. Validate types, ranges, sizes and owner identity. Restrict telemetry to expected operations and fields. Exercise Firestore rules in the emulator and verify privileged backend checks separately.
- [ ] Apply shared request budgets, bounded upstream calls, safe retries, response size limits and conservative fallback limits. Review fail-open behaviour in [rate limits](../api/_rate-limit.js) and [revocation](../api/_revocation.js). Protect the college portal as well as Presence.
- [ ] Add a security view for abnormal authentication events, authorization denials, session revocations, traffic spikes, storage usage, billing anomalies and release failures. Alert on meaningful changes. Keep tokens, raw register HTML, private attendance and invitations out of logs.
- [ ] Set retention policies and verify cleanup jobs. Audit administrative photo collection and local caches. Separate product metrics, operational logs and academic research.
- [ ] Maintain an incident checklist covering containment, pausing sharing, account/session revocation, key rotation where needed, release rollback, affected-user communication and restoration checks.

### P2 · Additional device safeguards

Evaluate optional app locking, sensitive-screen previews, release minification, application integrity signals, certificate checks and official download verification. Keep server authorization mandatory across all clients. Review against OWASP MASVS and ASVS, then arrange an independent assessment before promoting security guarantees.

## Circles

### First version

**Joban's requirement** Let two or more friends check whether they can miss a class together while viewing their own attendance. Sharing must be optional and easy to stop at any time on Android and the PWA.

Proposed limits are three Circles per account and eight people per Circle. Duo means two, Trio means three and Squad means four to eight. Support a name, colour and optional member aliases. No public directory, contact uploads, roll-number search, competitive ranking or full chat.

1. **Create.** Choose a name, colour and sharing preset. Show a preview of what others will see. A solo user retains the normal personal dashboard.
2. **Invite.** Offer a private link, QR code, short-lived code, copy action and device share sheet for WhatsApp or other apps. Limit attempts, expiry and uses. The creator can revoke unused invitations.
3. **Review.** Open in a compatible app or web page. Limit the public preview to safe metadata. Authenticate before revealing a roster. Show permitted member names, the audience and exactly what participation shares.
4. **Join.** The invitee accepts explicitly. Existing members approve sharing with a newly expanded audience. Hide prior members' data from the newcomer until approved. For small groups, unanimous admission is the simplest initial design.
5. **Compare.** Open Today or Circles, select a class and see your projected outcome beside each authorized friend's verdict. Tap to expand only the fields they chose to share.
6. **Control.** Pause globally or per Circle, hide a subject, remove a member, block invitations, revoke links, leave, transfer ownership or delete the group. Restore sharing only through explicit action.

### Sharing contract

| Information | Default after explicit participation | Optional behaviour |
|---|---|---|
| Chosen display name | Visible to accepted members | Editable alias. Photo off by default |
| Verdict for a shared session | Minimal preset shows the decision | Pause, limit subjects or turn off |
| Overall and subject percentages | Hidden | Separate controls. Standard preset offers shared-subject values |
| Projected percentage, skip count and recovery | Hidden | Individually selectable |
| Timetable | Hidden | Selected shared times only |
| Roll number, credentials, raw history, leave details, absence reasons | Always private | No Circle exposure |
| Notifications | Generic text | Opt in to group reminders |

**Minimal** shares a decision only. **Standard** offers agreed shared-subject numbers, allowance and class availability. **Custom** controls individual fields and subjects. Display the exact preview before saving. A Circle owner manages membership and cannot expand another member's permissions.

**Pause semantics** Hide the user's local sharing view immediately. The server denies future reads as soon as revocation is committed. Clear cooperating online clients promptly and invalidate cached summaries. If the owner is offline, show “Pause pending until you reconnect” and retry. Friends' data stays in memory only and disappears when access or connectivity is lost. Do not promise to retract screenshots or previously viewed information.

### Group decisions

| Member, fictional | Before | After missing ADI | Verdict at 75% |
|---|---:|---:|---|
| You | 28/34 = 82.4% | 28/36 = 77.8% | Safe |
| Arsh | 26/34 = 76.5% | 26/36 = 72.2% | Attend |
| Karan | 27/34 = 79.4% | 27/36 = 75.0% | At limit |

**Group answer** Two of three would meet the goal. One is exactly at the limit. Show “Attend together” for this session. Only show the detailed numbers when the member chose to share them.

- Match course, section, date, time and duration. A friend with a different schedule can be unavailable for a particular event. Never infer attendance from a name match.
- Evaluate each person's goal and pending periods independently. Mark an unknown, paused, stale or unconfirmed result as unavailable. Suppress “Everyone can skip” unless every intended participant is eligible, current and meets their own goal.
- A group total must respect privacy too. Do not infer a hidden member's status by subtracting counts. A missing participant makes the whole-group answer incomplete.
- Suggest the next mutually feasible class. When evaluating multiple proposed misses, replay the entire sequence for every participant. Show which intervening classes are assumed attended.
- **3.1 vacation planner** compares a range such as Thursday–Friday with shorter or later alternatives. Explain recovery needs only when authorized. Poll responses are In, Attending and Undecided. Voting never changes an attendance verdict.

### Data design

Use one authenticated backend request for a Circle view. Verify the viewer's identity, active membership, approved audience, current permissions and source freshness before returning a filtered projection. The Firebase Admin SDK bypasses client rules, so repeat authorization at the service boundary. Keep each friend's full semester document inaccessible to other students.

| Proposed records | Purpose |
|---|---|
| `circles`, `circleMembers` | Name, owner, accepted members, roles and membership revision |
| `circleInvites` | Invitation verification, expiry, use count and revocation |
| `sharingPreferences` | Account-wide pause, per-Circle and per-subject permissions, approved audience and revision |
| `circleSummaries` | Optional derived data with source and permission revisions. Compute on demand first |
| `circlePolls` | Future opt-in plans with limited retention |

Bind any summary cache to source, membership and permission revisions. A cache hit must still check live authorization. Use the latest verified snapshots without contacting the ERP once per friend. Keep group data out of analytics payloads, research, offline storage, service worker caches and routine admin views. Test that pausing, deletion and membership changes also invalidate currently open views.

## Experience

Retain the warm paper background, restrained sage and lavender, clear typography and prominent numbers. Keep the most consequential decision visible without scrolling past banners. Use plain-language status labels alongside colour. Preserve personal utility for users who never join a group.

| Destination | Screen hierarchy |
|---|---|
| Today | Personal percentage and freshness, one decision, compact Circle summary if joined, current and upcoming classes, quieter completed classes |
| Subjects | Verified totals, goal and confidence, pending periods, change history, leave indicators, schedule and individual planner |
| Circles | Group switcher, members, Together recommendations, invitation and privacy controls, later Plans and polls |
| Insights | Trends, explainable recovery, weekly report, attendance impact and shared entry to planning |
| Profile | Settings, appearance, semester, devices, privacy, research, notifications, backup, account deletion and updates |

Keep admin tools separate and web-only. Update the [native stacks](../src/navigation/TabNavigator.js), [web navigation](../src/navigation/WebTabNavigator.js) and [web route allowlist](../src/navigation/webTabRouting.js) together. Restore the intended destination after login or update without retaining private links in analytics.

**Class card example** “System Design · 11 AM · Room TG-312” followed by the user's official and projected percentages, a short decision and a compact “3 of 3 meet their goal” action. A user can reach the group comparison in one tap. Do not let horizontal avatar strips or long member names crowd out the schedule.

| Android | Mobile and desktop PWA |
|---|---|
| Verified App Links, share sheet, optional QR scan, native back, pull-to-refresh and respectful haptics | Browser routing and back, clipboard and share fallback, camera permission only on request, responsive comparison table |
| Local reminders and optional remote group push after native integration | Existing web push plus opt-in group support. Verify installed iPhone PWA and normal browser separately |
| Test a small, lower-memory phone, font scaling, TalkBack and reduced motion | Test keyboard navigation, screen readers, safe areas, larger text, narrow widths, refresh and offline entry to lazy screens |

Use WCAG AA contrast targets of 4.5:1 for ordinary text and 3:1 for large text and relevant UI boundaries. Respect reduced motion on both platforms. Show loading, empty, partial, error, offline and permission-denied states. Test long subject names, eight members and no timetable. Share component behaviour and platform-specific navigation conventions.

## Android migration

### What older users can receive

| Capability | Tagged v2.1.0 | Current v2.2.0 source |
|---|---|---|
| Announcements | Dismissible text, no download action | Available |
| Mandatory version gate | Present, shared with web | Present |
| Optional Android update banner | Absent | Present |
| OTA and manual check | Disabled or absent | Configured. Installed delivery unverified |

An Android binary built without OTA support needs an in-place APK update first. A Git push or web deployment alone cannot add the native updater. After migration, eligible JavaScript and asset changes can use a compatible Expo runtime. Changes to native libraries, permissions and native configuration can require another APK.

### Distribution checklist

- [ ] Inventory active Android versions independently of PWA visits. Record the native version code, compatible runtime, channel and applied update ID separately. Keep unknown versions visible in the denominator.
- [ ] Inspect the distributed APK before choosing the next version code. Preserve `com.presence.app`, verify signing certificate compatibility and use a higher code than every distributed build. Test installation over the actual old release without uninstalling. Verify existing data, account and goals survive.
- [ ] Prepare the native features needed for the release. Include the OTA runtime and recovery, secure storage, verified links and intended notification capabilities. Prefer a system camera opening a QR link where possible. Include native scanning or additional permissions only if justified.
- [ ] Confirm preview and production channels in installed builds. Verify environment values and the runtime fingerprint. Review developer-controlled OTA signing availability and key custody. Test offline launch, interrupted download, next-launch activation and rollback.
- [ ] Publish the verified asset before changing the download redirect. Align [landing page](../web-landing/index.html), [Vercel redirect](../vercel.json), [update banner](../src/components/today/ApkUpdateBanner.js), admin latest version, update URL and release notes. Use [the download check](../scripts/check-apk-download.sh) and verify the APK identity separately.
- [ ] Provide a simple update page with a stable short URL, current version, install-over-existing instructions, help for failures and “Continue on web”. Never ask students to uninstall as the routine update path.
- [ ] Use a text announcement on older builds. An invitation page should let recipients authenticate and join on the web immediately or update Android and return. A native link must have a browser fallback.
- [ ] Keep legacy minimum-version enforcement off during migration. The old gate can affect web and cache a minimum without a download URL. Test broken links, offline startup, stale PWA builds and config rollback. A new Android-specific field alone cannot change old client behaviour.

**Suggested announcement after verification**

> Circles is here. Check which classes you and your friends can miss together. Install the latest Android version over your current app to get Circles and future compatible updates. You can also join on the web.

Include the verified short download address in the message before publishing.

### Rollout and release controls

| Window | Proposed action |
|---|---|
| Days 1–3 | Small voluntary pilot with real legacy upgrades and PWA fallback |
| Days 4–7 | Open the verified download, publish the announcement and watch failures |
| Days 8–14 | Use private invitation pages to help friends migrate |
| Days 15–21 | Review active-user adoption, old versions, unknown clients, data preservation and support reports |
| Day 22 onward | Consider retirement only when justified by compatibility or safety. Keep a working recovery route |

For subsequent compatible OTAs, use preview, then a small production cohort, 50% and full release. A handful of testers may be more useful than a percentage at the current scale. Pause or revert on crashes, sign-in failures, wrong decisions, permission issues or sync regressions. Keep schema changes compatible with the previous release during rollback.

**Admin release view** Show active Android builds, compatible runtimes, latest OTA adoption, restarts pending where measurable, failures and incident status. Support release notes, verified link, optional prompts, minimum supported Android build, feature switches, rollback ownership and an audit trail. Protect publishing credentials outside the ordinary admin UI.

## Stack decision

**Recommendation for 113 to 1,000 lifetime users** Keep the current architecture and improve its boundaries. A Rust rewrite would introduce another toolchain and require revalidating account behaviour, ERP parsing, Firebase integration and deployment. There is no measured CPU bottleneck or security requirement that justifies it today.

| Layer | Keep | Upgrade deliberately |
|---|---|---|
| Client | Expo, React Native, React Native Web and shared design tokens | Upgrade supported SDKs together in a preview branch. Verify OTA compatibility and new APK needs before promotion |
| API | Node.js functions on Vercel | Pin a supported LTS satisfying the locked Admin SDK's Node 22+ requirement. Introduce strict TypeScript for decisions, identities and permissions first. Use runtime schemas for requests and ERP responses |
| Storage | Firestore, Firebase Auth and personal offline state | Owner-scoped preferences, trusted server snapshots, bounded reads, revocable sessions and explicit retention |
| Security | Managed infrastructure and established libraries | MFA, least privilege, secure credential storage, per-request authorization, runtime validation, audit logs and spending alerts |
| Delivery | Existing Git project, Expo updates and web deployment | CI for tests, lint, dependency review, build checks, signed artifacts and rollback |
| Architecture | One application with small shared modules | Defer microservices, Redis, queues and database migrations until metrics demonstrate a specific need |

The lockfile at review time resolves Expo 54.0.37, React Native 0.81.5, React 19.1.0, Firebase client 10.14.1 and Firebase Admin 14.3.0. Check support and advisories at implementation time. Keep package upgrades separate from data migrations for easier rollback.

### Cost and capacity model

Most visible work involves waiting for ERP and Firestore requests. Node.js handles asynchronous network I/O. Measure before assuming those waits dominate. A faster language cannot shorten the college's response time.

**Illustrative daily load** Assume four foreground attendance requests per daily active student. For illustration, budget five Firestore reads and three writes per request. These are hypothetical inputs. The app's real operations vary by cache, login, telemetry, background tasks, admin queries and Circle use.

| Daily active students | Requests/day | Example reads/day | Example writes/day |
|---:|---:|---:|---:|
| 113 | 452 | 2,260 | 1,356 |
| 300 | 1,200 | 6,000 | 3,600 |
| 1,000 | 4,000 | 20,000 | 12,000 |

The top and bottom rows assume every registered student in that scenario is active that day. At 1,000 daily active students, four requests and **five** writes each would already reach 20,000 writes before other activity. Firestore's published free quota for an eligible database is 50,000 document reads and 20,000 writes per day. This is a planning reference, not a bill, a guaranteed free deployment or a throughput limit.

**Peak example** If 200 students open Presence within one minute before a lecture, that averages 3.3 opens per second in the window. One open may trigger authentication, attendance, timetable, settings and telemetry calls. Test this pattern against a stubbed ERP and isolated database. Never load-test the college service.

At baseline, foreground sync runs periodically every three minutes, usage pings every two minutes and Android background checks request a four-hour minimum interval. The attendance cache accepts up to five minutes by default. Cache hits can still record activity and trigger refresh work. Inspect [the sync hook](../src/hooks/useErpAutoSync.js), [usage](../src/services/usage.js), [server activity](../api/_activity.js) and [admin analytics](../api/admin-analytics.js).

### Optimize in order

1. Measure for a typical teaching week. Separate p50 and p95 time spent on cold start, ERP wait, parsing, Firestore and total response. Record reads, writes, cache hits, retries, errors and burst concurrency without storing student identifiers in performance traces.
2. Coalesce in-flight syncs, debounce saves, skip unchanged documents and reduce redundant telemetry. Batch for consistency. Count every changed document when estimating cost.
3. Check admin caches before launching shared scans. Page results, mark truncation and precompute expensive aggregates only when used. Add budget alerts for Firebase and Vercel.
4. Split the large app context. Reuse per-subject statistics and grouped timetable slots. Profile a real phone before optimizing the weekly planner. The earlier isolated eight-week benchmark gave no reason to prioritize a rewrite.
5. Split the 1,000+ line setup, reconnect, settings and admin screens into shared flows and smaller components. Consolidate theme tokens. Review 17 apparent unused modules against platform-specific and dynamic imports before removal. Add the directly imported Expo Constants dependency explicitly. Update stale workspace notes.

### When to reconsider Rust

Safe Rust offers strong memory-safety guarantees and can help CPU-heavy parsing. It does not decide which student is allowed to see a record, delete retained data, validate a sharing choice or secure a stolen admin account. Node.js already uses managed memory. Firebase lists an official Node.js Admin SDK and does not list Rust in its Admin SDK matrix. Vercel currently labels its Rust runtime beta. Recheck both at decision time.

A proposed reconsideration trigger is a persistently missed latency or cost target after the I/O fixes, with profiles showing one component consuming at least 30% of end-to-end time on slow requests. Benchmark that component alone on anonymized fixtures and compare correctness, p95 latency, cold starts, memory, cost and deployment burden. If parsing takes 100 ms of a 2,000 ms request, even eliminating parsing entirely saves only 5%. Keep an optional Rust prototype isolated from production credentials and retain Node for authentication unless evidence supports a larger change.

## Verification

### Acceptance checks before broad release

| Check | Evidence to retain |
|---|---|
| Attendance and planning | Unit, property and parity tests for repeated subjects, mixed lengths, exact targets, 0/0, unreachable 100%, missed uploads, term boundaries, holidays, cancellations, disabled or stale schedules and unsafe manual selections |
| ERP resilience | Anonymous fixtures for missing headers, duplicate names, changed codes, partial history, unknown marks, corrected totals, registration with no classes and DL/ML-only changes |
| Session and privacy | Test two fictional accounts on one device, offline logout, account switch during sync, consent decline and withdrawal, lost-device invalidation, revoked admin access, pending deletion and confirmed deletion across storage locations |
| Circles | Two groups plus a nonmember. Check each preset, new member, removed member, expired invite, changed goal, overlapping groups, paused sharing, offline viewer, privacy-preserving aggregates and cache invalidation |
| Android | Signed upgrade over legacy builds, notification permission denied, accessibility, background sync, airplane mode, OTA preview, production recovery and rollback |
| PWA | Browser and installed experience, shared computers, multiple tabs, back and deep links, offline navigation, cache cleanup, expired sessions, generic push and disabled sharing |
| Operations | Reproducible CI, dependency checks, archive exclusions, deployed rules and headers, request budgets, load tests against synthetic services, recovery drill and a named release owner |

### Proposed targets

- [ ] Zero wrong safe-skip outcomes in the regression suite and zero unauthorized disclosures in the permission matrix. Any such failure blocks rollout.
- [ ] Personal answer within ten seconds, group comparison within five seconds and creation within fifteen seconds in usability tests. Measure online and offline separately.
- [ ] Connected views remove revoked information within five seconds of server acknowledgement. Prevent new reads immediately after commit. Record network limitations honestly.
- [ ] Aim for at least 99.5% crash-free sessions. Report counts beside percentages for small samples.
- [ ] Aim for 90% of recently active legacy Android users on a supported build within 30 days. Use a fixed baseline cohort and track unknown builds separately.
- [ ] Explore 40% voluntary Circle adoption among active users. Never tie core attendance access to sharing or research participation.

### Effort and decisions

The original one-developer estimate was 28–44 focused development days across correctness and privacy (3–5), shared logic (3–4), prototypes (3–5), Circle backend (4–6), frontend (4–6), shared planning (3–5), native release preparation (3–5), admin migration (2–3) and QA (3–5). It excluded public rollout time. Re-estimate once the session redesign, historical-data cleanup, OTA prerequisites and device test matrix are known. Independent review and later products require separate estimates.

**Decisions to confirm before implementation**

- [ ] Who approves new Circle members, and how should an existing member decline a larger audience? Start with unanimous admission.
- [ ] Which official ERP fields reliably identify a shared class and indicate complete coverage? Withhold a group-safe recommendation until the mapping is reliable.
- [ ] Which previous 75% targets were deliberately customized? Preserve uncertain cases through a visible migration choice.
- [ ] Which verified APKs, signing keys, active runtimes and deployment plans are in use? Can the team support developer-signed OTA updates?
- [ ] What retention periods and administrator access are necessary? Who owns incident response, deletion requests, release approval and review of the privacy notice?

## Later work

| Idea | Useful first version |
|---|---|
| Attendance confidence | Show official, pending and conservative totals with one sentence explaining a recommendation |
| Change history | Show exactly what changed at the last sync and the effect on the student's goal |
| Vacation planning | Evaluate personal dates first, then extend to consenting friends and compare alternatives |
| Semester archive | Preserve prior terms, compare trends and support timetable and section transitions |
| Android widget | Overall percentage, next room, decision and last update with private display preferences |
| Academics | If authorized data access exists, add a separate area for ST1/ST2, best-of FA rules, internal marks, required ETE score, grade targets and SGPA/CGPA. Validate each grading scheme |
| ML research | With separate consent, compare shortage forecasts against simple baselines, estimate posting delays, flag anomalies and evaluate semester forecasts on later periods. Track calibration, false reassurance and subgroup performance |
| Natural-language questions | Translate a question such as “Can we take Thursday and Friday off and stay above 80%?” into authorized planner inputs. The deterministic evaluator owns the numbers. Exclude private records from model prompts |

Keep [existing combined-plan notes](combined-skip-plan.md), [impact calculations](attendance-impact.md), [cohort timetable](g4-timetable.md), [research proposal](AIML-RESEARCH-PLAN.md) and [previous hardening notes](HARDENING-2026-09-06.md) as background. Reconcile earlier assumptions with current code, explicit consent and verified production behaviour.

## External references

Recheck service capabilities, eligibility and quotas at implementation time.

- [Node.js and asynchronous I/O](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop) · [Rust ownership and memory safety](https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html) · [Vercel Rust runtime](https://vercel.com/docs/functions/runtimes/rust)
- [Firebase Admin SDK matrix](https://firebase.google.com/docs/admin/setup) · [Firestore quotas](https://firebase.google.com/docs/firestore/quotas) · [Firestore authorization](https://firebase.google.com/docs/firestore/security/get-started) · [Deleting subcollections](https://firebase.google.com/docs/firestore/manage-data/delete-data)
- [Firebase session revocation](https://firebase.google.com/docs/auth/admin/manage-sessions) · [Browser persistence](https://firebase.google.com/docs/firestore/manage-data/enable-offline) · [React Native storage](https://reactnative.dev/docs/security)
- [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) · [Browser storage](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html) · [MASVS](https://mas.owasp.org/MASVS/) · [ASVS](https://owasp.org/www-project-application-security-verification-standard/)
- [Android update requirements](https://developer.android.com/google/play/app-updates) · [Expo build exclusions](https://docs.expo.dev/build-reference/easignore/) · [Runtime versions](https://docs.expo.dev/eas-update/runtime-versions/) · [OTA signing](https://docs.expo.dev/eas-update/code-signing/) · [Rollouts](https://docs.expo.dev/eas-update/rollouts/)
