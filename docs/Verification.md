# VELORA verification

## Running the checks

Build the app with `npm run build`. The [test commands](../README.md#development-and-checks) start isolated servers and write temporary evidence under `tmp/`. Use a separate test environment for booking and staff actions. Keep production checks read-only.

- `npm test` covers domain rules, service transactions and language catalogue integrity.
- `npm run test:competition` records expected and observed outcomes, browser versions, commit and build in `tmp/competition/results.json`. The 80 cases follow the 15 category counts in the project plan. Screen sizes and touch are emulated.
- `npm run test:languages` checks both translated journeys at four widths, including seat labels, placeholders, preview controls, profile persistence, downloaded tickets, offline passes, cancellations and staff views. It verifies that the browser consumes the initial catalogue preload once. Names and editorial additions stay as supplied.
- `npm run test:experience` checks missing pages, retry after network loss, mobile shelf loading and scroll restoration, shared double features, both themes, seat perspective, cost sharing and repeat admission through a simulated camera.
- `npm run test:browser` exercises the two-session journey, registration, seat contention, PDF, QR, admission and the staff scheduling workflow.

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

## Manual checks

Check real Android and iOS devices, screen readers and a physical camera. Have fluent speakers review the Sinhala and Tamil journeys. Use a separate database to rehearse restoring a PostgreSQL backup. The local recovery drill covers SQLite. Keep credentials, recordings and test databases out of the public repository.
