# VELORA verification

## Running the checks

Build the app with `npm run build`. The [test commands](../README.md#development-and-checks) start isolated servers and write temporary evidence under `tmp/`. Use a separate test environment for booking and staff actions. Keep production checks read-only.

- `npm test` covers domain rules, service transactions and language catalogue integrity.
- `npm run test:competition` records expected and observed outcomes, browser versions, commit and build in `tmp/competition/results.json`. The 80 cases follow the 15 category counts in the project plan. Screen sizes and touch are emulated.
- `npm run test:languages` checks both translated journeys at four widths, including seat labels, placeholders, preview controls, profile persistence, downloaded tickets, offline passes, cancellations and staff views. It verifies that the browser consumes the initial catalogue preload once. Names and editorial additions stay as supplied.
- `npm run test:experience` checks missing pages, retry after network loss, shared double features, both themes, seat perspective, cost sharing and repeat admission through a simulated camera.
- `npm run test:browser` exercises the two-session journey, registration, seat contention, PDF, QR, admission and the staff scheduling workflow.

## Original local baseline

Local demonstration build 1.0.0, checked on Windows on 29 December 2026 using Node.js 24.20.0, Next.js 16.5.3 and SQLite. Browser checks used Microsoft Edge under Playwright with independent browser contexts. The demonstrations used a separate disposable database.

## Results

| Check | Observed result |
| --- | --- |
| Production compilation and TypeScript | Passed. Next.js generated the application entry point and a dynamic API route. |
| `npm test` | 17 passed, 0 failed. The tests cover pricing, eligibility, scheduling, inventory, permissions, account controls, payment, sharing and staff operations. |
| `npm run test:browser` | Passed on the production build. The desktop booking and mobile registration flows completed. |
| Reference outing | Nightfall, Gampaha Hall 2, 18:30–20:35, F7 through F10, LKR 4,000. LKR 500 and 25 minutes remained. |
| Contention and refresh | One overlapping group obtained the hold. The losing group received no partial allocation. A second browser showed the clock state and then the booked state. |
| Payment and recovery | Simulated decline, retry and success worked. Repeated submissions returned a single order. Reloading the confirmation kept the same reference. |
| Pass | The displayed QR decoded to the booking reference. Poppler rendered the downloaded one-page PDF, and jsQR decoded the same reference from its rendered image. |
| Verification | The first confirmed check-in returned Accepted. The following verification returned Already used. The test used reference entry. |
| Persistence | A separate production process reopened the same disposable database. The customer's booking, admission timestamp and four sold seats survived the restart. |
| Operations | The administrator uploaded a poster, published a movie and scheduled a screening. A second account saw that poster and could open the new public screening. |
| Mobile | A new account registered from the seat map, booked one seat, opened the pass and cancelled the unused ticket. Mobile staff pages had no page-level horizontal overflow at 390 px. |
| Local timings | Ten warm authenticated GET /api/state requests took 17–42 ms including JSON parsing over loopback after restart. This is a single-user smoke measurement. |

## Visual evidence

- [Desktop discovery](home.png) and [phone discovery](mobile.png)
- [Group suggestions](together.png) and [seat selection](seats.png)
- [Mobile ticket](pass-example.png) and [repeat admission response](admission.png)

The ticket screenshots come from disposable test sessions. They do not validate against the main demo.

## Limitations of the original local baseline

- The optional PostgreSQL path has not been exercised against a running PostgreSQL instance. The local database and tests use SQLite.
- Staff camera capture depends on device permissions. QR decoding and manual admission were tested. Live camera capture, physical Android and iOS devices, Firefox, screen readers and the plan's full 80-case and Lighthouse programme remain unverified.
- The interface defaults to dark. Light and system appearance are available. Sinhala and Tamil cover selected navigation and booking labels. Full translated copy and language review remain open.
- Group recommendations keep people in one row. Guests can choose split seats manually. Perspective feedback is a text estimate. The planner accepts one branch or all branches. The pricing demo covers child and tier rates without a separate promotion engine.
- This release is local. It includes no public hosting, live payments, competition submission or recorded walkthrough.
