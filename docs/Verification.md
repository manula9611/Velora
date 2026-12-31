# VELORA verification

## Running the checks

Build the app with `npm run build`. The [test commands](../README.md#development-and-checks) start isolated servers and write temporary evidence under `tmp/`. Use a separate test environment for booking and staff actions. Keep production checks read-only.

- `npm test` covers domain rules, service transactions and language catalogue integrity.
- `npm run test:competition` records expected and observed outcomes, browser versions, commit and build in `tmp/competition/results.json`. The 80 cases follow the 15 category counts in the project plan. Screen sizes and touch are emulated.
- `npm run test:languages` checks both translated journeys at four widths, including seat labels, placeholders, preview controls, profile persistence, downloaded tickets, offline passes, cancellations and staff views. It verifies that the browser consumes the initial catalogue preload once. Names and editorial additions stay as supplied.
- `npm run test:experience` checks missing pages, retry after network loss, mobile shelf loading and scroll restoration, shared double features, both themes, seat perspective, cost sharing and repeat admission through a simulated camera.
- `npm run test:browser` exercises the two-session journey, registration, seat contention, PDF, QR, admission and the staff scheduling workflow.
- `npm run test:desktop` opens the installed Chrome and Edge with separate temporary profiles and their native window sizes. It exercises keyboard seat controls, an offline ticket, camera denial and manual check-in across the two browsers.

## Two programmes

`npm run test:cinemas` checks the ten published cinema pages, seller links, date-specific offers, simulated checkout and mobile translations in an isolated database. The seller confirms real availability, admission and prices.

The competition suite uses a predictable local timetable. Four guests can see Eka Geyi Sokari in Gampaha, Hall 2 at 18:30. F7 through F10 cost LKR 4,000. The estimated finish of 20:35 leaves 25 minutes before the deadline and LKR 500 of the budget. Public screenings change over time. Use the date and price shown on the site.

## Reproducing the full suite

Use Node 24 and installed Edge. Run from the project root in a clean checkout or an extracted source ZIP. The suites share some ports, so run them in order.

```sh
npm ci
npx playwright install chromium firefox
npm run build
npm run check
npm test
npm run test:competition
npm run test:browser
npm run test:languages
npm run test:experience
npm run test:cinemas
```

The competition results include the build ID and revision. A ZIP made with `git archive` embeds its revision through the export rule for `tests/competition.cjs`. Plain folders without this information report an unversioned copy.

## PostgreSQL recovery rehearsal

Run `npm run test:recovery` after `npm ci`. Use Node 24 and a non-root account that can start a local PostgreSQL server. The rehearsal has been tested with PostgreSQL 17.12. Put the server's `bin` directory on `PATH`, or set `VELORA_PG_BIN` to its absolute path. The directory must include `initdb`, `postgres`, `pg_ctl`, `pg_dump` and `pg_restore` from one installation. A running database service is unnecessary.

```powershell
$env:VELORA_PG_BIN = 'C:\Program Files\PostgreSQL\17\bin'
npm run test:recovery
```

The test creates a password-protected cluster listening on an available loopback port. The application runs in separate processes for the source and destination. Both use generated local connections and synthetic test identities. No Vercel, Firebase or Cloud SQL credentials are required.

1. Seed the fixed programme and create a four-seat sale, a separate hold, a group plan, three sessions, an artwork upload, an activity record and a failed sign-in.
2. Export a custom-format archive with `pg_dump`. Restore it into an empty database in one transaction with `pg_restore`. The destination role owns the objects. Original ownership and grants are outside this check.
3. Before VELORA starts on the restored database, compare every table's row count and digest, column definitions, indexes and validated constraints. Reconcile sold and held seats in both directions against the booking and hold records.
4. Reuse the restored sessions. Retry the original payment, release the outstanding hold, reject a conflicting sale and scan the ticket twice. Verify one successful admission and no duplicate payment or booking. Recheck the source to confirm that the restored application's writes stayed isolated.

Require a successful command exit and a fresh `status` of `passed` in `tmp/recovery/results.json`. It records counts and timings without customer details or session identifiers. The test stops the temporary cluster and removes its data and backup. The restore duration measures only the `pg_restore` command for the local fixture.

This exercise covers a logical restore into a separate database in the same temporary cluster. It runs the same [read-only integrity query](../tests/cloud-recovery.sql) as the [managed Cloud SQL procedure](CloudRecovery.md). Cloud SQL backup availability, point-in-time recovery, cross-instance access, Firebase identities and production recovery times require independent verification.

## Final production homepage

**18 of 20 runs scored above 95. The deployment missed the consistency target.** The target requires every individual performance score to be at least 96.

[Release 0a3962e](https://github.com/manula9611/Velora/commit/0a3962ec68e51e485e12313da191213152ada74ca72a06472a76aa9b41402f5b) · [Production homepage](https://velora-pulz27.vercel.app/) · 31 December 2026, 09:36:12 to 09:54:14 in Sri Lanka

| Browser | Performance scores in order | Above 95 | Low | Median | Mean |
| --- | --- | ---: | ---: | ---: | ---: |
| Chrome 158.0.8127.110 | 94, 100, 100, 100, 100, 100, 100, 100, 100, 100 | 9/10 | 94 | 100 | 99.4 |
| Edge 159.0.4402.78 | 99, 100, 100, 100, 100, 100, 63, 100, 100, 100 | 9/10 | 63 | 100 | 96.2 |

Chrome run 1 scored 94 with 265 ms of total blocking time. Edge run 7 scored 63 with 1372 ms of total blocking time.

| Browser | Median LCP | Highest LCP | Median TBT | Highest TBT |
| --- | ---: | ---: | ---: | ---: |
| Chrome | 1319.5 ms | 1496 ms | 19.5 ms | 265 ms |
| Edge | 1314.5 ms | 2783 ms | 23.5 ms | 1372 ms |

LCP measures when the largest visible content appeared. TBT measures total blocking time. The 18 passing runs had a median blocking time of 18.5 ms. Both misses came on the first visit in a fresh browser profile. Edge run 1 also started fresh and scored 99. Profile main-thread work during startup and repeat on a quiet machine to distinguish application work from host delays. These measurements do not establish the cause.

Accessibility, best practices and SEO scored 100 in all 20 audits. Cumulative layout shift was zero throughout.

Lighthouse 13.0.1 ran in the installed Windows browsers with mobile simulation at 412 × 823, a 4× CPU slowdown and storage resets between navigations. Chrome ran ten times in one fresh profile. The Edge session stopped after six completed audits. The remaining four ran in a second fresh profile with the same browser version and settings. All completed measurements count, including each first navigation.

The production alias resolved to `dpl_BNLoyj4zk3u2rTtz9zBw9Ehw1Db7` before and after testing. All 20 reports recorded HTTP 200 for the homepage and the same client script, `/cinema/client-ORBXMFH2.js`. These lab results cover the homepage and do not establish performance on physical phones or throughout checkout.

To repeat the benchmark, follow the mobile performance setup below and choose a new output directory.

```sh
node --max-old-space-size=256 --optimize-for-size scripts/audit.mjs https://velora-pulz27.vercel.app/ tmp/production-mobile-0a3962e 10 chrome edge
```

## Mobile performance

Use installed Chrome and Edge on a quiet machine. The script checks the default Windows install locations. On other systems or for different installations, set `CHROME_PATH` and `EDGE_PATH` to the browser executables. Install Lighthouse locally outside the application dependencies.

```sh
npm install --prefix tmp/lighthouse --no-save lighthouse@13.0.1
node scripts/audit.mjs https://velora-pulz27.vercel.app/ tmp/audit-01 10
```

Each browser starts with a fresh temporary profile. Lighthouse uses its standard mobile settings and storage reset. The run includes the first navigation and records every report, in order, plus a summary of versions, scores, blocking time, layout shift and transfer size. Use an unused output folder for each batch. Any score below 96 fails the performance target. Keep runs with slow hardware benchmarks when assessing variation.

Each audit also saves a compact `-tasks.json` file. It lists main-thread events lasting at least 0.5 ms. Timestamps and durations are in microseconds. Compare `dur` (elapsed time) with `tdur` (CPU time when available). Nested events overlap, so avoid summing them. These raw measurements are separate from Lighthouse's simulated total blocking time.

The summary pairs the longest task's elapsed time (`maxTaskMs`) with its CPU time (`maxTaskCpuMs`). It also records the lowest available system memory (`minFreeMiB`) and the audit process's peak resident memory (`runnerMiB`) sampled once per second and at the start and end of each run. The runner measurement excludes browser processes. These samples help diagnose slow runs but do not establish their cause.

On a machine with limited free memory, the command below bounds the Node collector's old-generation heap while leaving the browser and Lighthouse settings unchanged. Record which command you used and keep all the results.

```sh
node --max-old-space-size=256 --optimize-for-size scripts/audit.mjs https://velora-pulz27.vercel.app/ tmp/audit-02 10
```

## Visual evidence

- [Homepage](home.png) and [mobile discovery](mobile.png)
- [Group suggestions](together.png) and [seat selection](seats.png)
- [Mobile ticket](pass-example.png) and [repeat admission](admission.png)

The screenshots include simulated bookings. They have no real admission value.

## Desktop and phone checks

After `npm run build`, run `npm run test:desktop` on a computer with both Chrome and Edge installed. Keep the two windows open until the test closes them. Chrome selects four seats and reopens the ticket in a fresh tab with browser networking disabled. Edge denies camera permission before opening the scanner, checks focus in the reference field and admits the group once. A second attempt must be rejected. Chrome then removes the used ticket after reconnecting.

Require a successful exit and check `tmp/desktop/results.json` for the current build, browser versions, screen and window dimensions, and completed checks. The network interruption is scoped to Chrome's temporary context. The desktop test uses no phone profile or camera feed. The separate experience suite uses a simulated video stream to check QR decoding and that the stream stops after a scan, manual cancellation or backgrounding.

### Real phones and camera

Use a private HTTPS test deployment with test identities, a disposable database and a second device for staff verification. Keep the local test server bound to loopback. Use simulated checkout only. Record the build, phone model, operating system, browser, time and result for each step. Keep references, QR images and personal details out of shared evidence.

1. On Android Chrome with TalkBack, then iPhone Safari with VoiceOver, check navigation and seat announcements in English, Sinhala and Tamil. A seat should announce its row and number, tier, state and price. Check focus and selected seats after rotating the screen.
2. Save a test pass, close its tab, disable connectivity and reopen the previously saved wallet URL. Match the reference and QR against the issued ticket. Restore connectivity.
3. On the staff device, deny camera access. Confirm the error is announced and focus moves to the reference input. Verify the reference without confirming admission.
4. Allow camera access and start a fresh scan. Check that the previous confirmation is cleared. Switch apps, return and confirm the scanner has stopped. Restart it and scan the ticket displayed by the other device. Confirm once and scan again. Expect “Already used”.
5. Refresh the customer session. Verify the used pass disappears from the offline wallet. Close the scanner and confirm the phone's camera indicator turns off.

Track any step without physical hardware as pending. An emulated viewport or synthetic stream cannot verify a phone's operating system, hardware camera or screen reader.

## Manual checks

Check real Android and iOS devices, screen readers and a physical camera. Have fluent speakers review the Sinhala and Tamil journeys. Keep credentials, recordings and test databases out of the public repository.
