# VELORA

A working cinema booking demo for Sri Lanka. Browse films from Sri Lankan listings, find adjacent seats within a group budget, simulate checkout and verify a QR ticket at the door.

[Open VELORA](https://velora-pulz27.vercel.app/) · [Project manual (PDF)](docs/competition/VELORA-Project-Manual.pdf) · [Competition presentation (PowerPoint)](docs/competition/VELORA-Competition.pptx)

Select **Book tickets** on the homepage, choose a showtime and select **Choose seats**. Review your selection, sign in and complete the simulated payment in the same tab. Open **My tickets** to see your CinemaPass. This demo does not charge money or reserve seats at a cinema.

Use the language selector in the header to choose English, සිංහල or தமிழ். A guest's choice stays in that browser. Once signed in, selecting a language also updates the profile. The catalogue keeps original titles and names. Staff-entered content appears as entered.

![VELORA home](docs/home.png)

## Competition results

On 1 January 2027 a fresh checkout of [revision 8d8c863](https://github.com/manula9611/Velora/commit/8d8c8630a27d6d8c90904e83d0cf39defb39ff66bc7431036cebaac97369bbd7) passed all ten verification commands on the first attempt. The results included **80 of 80 competition cases** across 15 categories and **46 of 46 unit and service tests**. Sinhala and Tamil each passed 35 screen checks at four widths.

The [live homepage](https://velora-pulz27.vercel.app/) scored **above 95 on all 40 visits in the repeat Lighthouse test**, with a mean of 99.90. Chrome scored 99 on its first visit. Edge scored 98 on visit 12 and 99 on visit 13. The other 37 visits scored 100.

| Browser | Repeat scores above 95 | Lowest score | Mean score | Median largest contentful paint | Median total blocking time |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chrome 158 | 20/20 | 99 | 99.95 | 1,403.5 ms | 26 ms |
| Edge 159 | 20/20 | 98 | 99.85 | 1,400.5 ms | 15.5 ms |

The first series on the same deployment cleared 95 on 39 of 40 visits. Edge scored 93 on visit 17, putting the combined result at **79 of 80 above 95**. All 80 visits scored 100 for accessibility, best practices and SEO with zero layout shift.

Lighthouse 13.0.1 simulated a 412 × 823 mobile screen with 4× CPU slowdown. Both series included each browser’s first visit and reset storage before each navigation. Page 22 of the [manual](docs/competition/VELORA-Project-Manual.pdf) and the speaker notes on slide 10 of the [presentation](docs/competition/VELORA-Competition.pptx) list all 40 repeat scores. The [verification guide](docs/Verification.md) explains how to run the checks.

The cinema test refreshed listings for ten venues and counted 614 screenings. A simulated payment declined in Sinhala. Retrying in Tamil issued one ticket for the displayed price of LKR 800. The local PostgreSQL rehearsal restored 121 bookings and 499 seat claims across 15 tables in 433 ms. Physical phone tests and managed Cloud SQL recovery remain open.

## Run locally

Use Node.js 24 and npm. Start from the folder containing `package.json`.

```sh
npm ci
npm run dev
```

Open [VELORA](http://127.0.0.1:3000/). The first API request creates and seeds `data/velora.sqlite`. You can close the browser or restart the app without losing your bookings. To run the optimized build use `npm run build` followed by `npm start`. Both commands that start a server bind to the local machine by default.

## Plan a longer visit

[Build a double feature](https://velora-pulz27.vercel.app/#double) to match two different films at the same branch. Set a minimum interval, one group budget and optional access requirements. The planner checks seat availability for both films. Copy the itinerary to share filters and times, then book each show separately.

Use **Highlight seats** to find a price category. Select a seat and open **View from your seat** to compare illustrated positions. Hall geometry is approximate. After checkout, **Split the cost** can divide the total evenly or list the ticket prices. The copied note leaves out admission codes and seat numbers.

## Try a complete booking

1. Open [Together](http://127.0.0.1:3000/#together). The default group has four guests, LKR 4,500 and a 21:00 deadline. The planner starts on the first evening with a matching group of seats. Change the dates or the budget to see other choices.
2. Select **Review seats**. The group quote uses the starting fare for that cinema, date and time. Seating is simulated and end times are estimates based on film runtimes.
3. Select **Review selection** and sign in with the demo customer button. The server holds the block for up to five minutes.
4. Open the same screening in a private window. The clock icons indicate held seats. Return to the first window, continue to checkout and try **Decline**, then **Retry payment** and **Success**.
5. Download the CinemaPass PDF or copy the reference. Visit [Staff](http://127.0.0.1:3000/#admin/verify) in the private window, sign in as demo admin and verify the reference. Confirm check-in once. Verifying again returns *Already used*.
6. Return to [History](http://127.0.0.1:3000/#history) in the customer window. A checked-in visit can be rated and counts toward Cinema Journey. An unused future booking can be cancelled.

## Local demo sign-in

| Role | Email | Password |
| --- | --- | --- |
| Customer | demo@velora.test | Movies27! |
| Administrator | admin@velora.test | Cinema27! |

These sample accounts are shared by people using the same demo database. Use fictional data only. Anyone with demo administrator access can read and change operational records. No money moves and the cinema tickets have no real-world admission value.

## Main views

The app uses hash navigation, tabs and dialogs to group the 40 planned views.

| Area | Entry points |
| --- | --- |
| Discovery | [Home](http://127.0.0.1:3000/), [Explore](http://127.0.0.1:3000/#explore), [Coming soon](http://127.0.0.1:3000/#soon), [Cinemas](http://127.0.0.1:3000/#cinemas), [Showtimes](http://127.0.0.1:3000/#showtimes), [MoodMatch](http://127.0.0.1:3000/#mood), [Together](http://127.0.0.1:3000/#together) |
| Account and help | Sign-in and registration dialogs, [Help](http://127.0.0.1:3000/#help), [About](http://127.0.0.1:3000/#about), [Privacy](http://127.0.0.1:3000/#privacy) |
| Booking | Choose a showtime to access the seat map, review, payment, confirmation, recovery and pass |
| Personal | [Account](http://127.0.0.1:3000/#account), [Tickets](http://127.0.0.1:3000/#tickets), [History](http://127.0.0.1:3000/#history), [Watchlist](http://127.0.0.1:3000/#watchlist), [Journey](http://127.0.0.1:3000/#journey), [Profile](http://127.0.0.1:3000/#profile) |
| Staff | [Admin](http://127.0.0.1:3000/#admin), movie editor, genres, branches, hall versions, scheduling, pricing, bookings, users, verification, reports, activity |

## Configuration

- SQLite is the default for a single local instance. To try a second dataset set `VELORA_SQLITE` to a fresh path in an existing folder before starting. The original database remains untouched.
- For PostgreSQL, put a private connection string in `DATABASE_URL` using a local `.env.local` based on `.env.example`. The database user must be able to create tables and indexes. Use a dedicated empty database. This seeds a separate demo. There is no automatic migration of SQLite data.
- Set **both** `VELORA_ADMIN_PASSWORD` and `VELORA_DEMO_PASSWORD` before the first run on a new database to replace the public test passwords and hide the shortcuts. Changing environment values later does not rotate credentials on an existing database. Use Profile to change a password.
- Camera scanning requires browser permission and a secure context such as localhost or HTTPS. Reference entry works without a camera.
- Use a Node runtime with persistent PostgreSQL for a hosted trial. Configure the secrets before the first request, use HTTPS, run the production build, then verify server restarts, simultaneous holds and duplicate admission on the actual host. Production runs on Vercel with Firebase email/password authentication and Firebase SQL Connect for PostgreSQL. Sample logins are disabled there. The Vercel production identity uses short-lived Google credentials. Set VELORA_ADMIN_UID to the Firebase UID of a trusted staff member and redeploy to enable staff access.

## Development and checks

| Command | Purpose |
| --- | --- |
| `npm run check` | Strict TypeScript check |
| `npm test` | Domain and transaction tests in an isolated in-memory SQLite database |
| `npm run test:recovery` | Run the [native PostgreSQL recovery rehearsal](docs/Verification.md#postgresql-recovery-rehearsal) with disposable local data. Requires the PostgreSQL server and command-line tools. |
| `npm run build` | Production build |
| `npm run test:cinemas` | Follow the homepage booking link, check ten venue schedules and complete a translated payment retry and ticket confirmation in one tab. |
| `npm run test:browser` | After building, launch a disposable production server on port 3110 and exercise two browser sessions. Requires Microsoft Edge. Screenshots and test files go to `tmp/browser`. |
| `npm run test:desktop` | Check a booking across installed Chrome and Edge in real desktop windows. Requires a graphical session. Uses a disposable local server on port 3119. See [device verification](docs/Verification.md#desktop-and-phone-checks). |
| `npm run test:languages` | After building, check Sinhala and Tamil on four viewport widths in Edge. Uses port 3110. Run separately from the browser suite. |
| `npm run test:experience` | After building, use Edge on port 3116 to test missing pages, loading, reconnection, itineraries, seat previews, cost sharing and a simulated camera stream. |
| `npm run test:competition` | After building, run the 80 competition cases with disposable SQLite databases on port 3114. Requires Edge and the Playwright Chromium and Firefox browsers. |
| `npm run format` | Format source files with Prettier |

Install the test browsers with `npx playwright install chromium firefox`. These suites do not require hosted credentials. Competition results and screenshots are written to `tmp/competition`. Language screenshots and sample PDF tickets are written to `tmp/locales`.

Run the [mobile Lighthouse checks](docs/Verification.md#mobile-performance) after deploying. The audit saves every Chrome and Edge report and returns a failure when any performance score is 95 or lower.

See [Architecture and API](docs/Architecture.md) and [Verification](docs/Verification.md) for design choices, tested behavior and remaining limitations.

## Credits

Next.js, React and TypeScript power the app. Styling uses native CSS. The server uses Node SQLite or Postgres.js. QRCode generates passes, jsQR reads them, and jsPDF handles downloads. Icons come from Lucide. Fontsource supplies Space Grotesk, Inter, Barlow Condensed, IBM Plex Mono and Noto Sans Sinhala and Tamil. Fonts and library licenses are included in the respective installed packages. Playwright and Sharp support testing.

The [film catalogue and credits](docs/Artwork.md) cover the featured listings. [Sri Lankan cinema pages](https://fdfs.lk/theatres/regal-gampaha) supply dated showtimes and starting fares for ten venues. The [cinema view](https://velora-pulz27.vercel.app/#cinemas) includes sources, time checked and local price ranges. All available shows use VELORA’s own booking flow, including films whose runtime has yet to be published. Cinema availability, prices and admission are controlled by the venue. The VELORA mark is a local SVG.

