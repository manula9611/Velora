# VELORA

A working cinema booking demo for Sri Lanka. Browse films from Sri Lankan listings, find adjacent seats within a group budget, simulate checkout and verify a QR ticket at the door.

[Open VELORA](https://velora-pulz27.vercel.app/) · [Project manual (PDF)](docs/competition/VELORA-Project-Manual.pdf) · [Competition presentation (PowerPoint)](docs/competition/VELORA-Competition.pptx)

Select **Book tickets** on the homepage, choose a showtime and select **Choose seats**. Review your selection, sign in and complete the simulated payment in the same tab. Open **My tickets** to see your CinemaPass. This demo does not charge money or reserve seats at a cinema.

Use the language selector in the header to choose English, සිංහල or தமிழ். A guest's choice stays in that browser. Once signed in, selecting a language also updates the profile. The catalogue keeps original titles and names. Staff-entered content appears as entered.

![VELORA home](docs/home.png)

## Competition results

On 31 December 2026 a fresh checkout of [revision 241a0e5](https://github.com/manula9611/Velora/commit/241a0e55cee603a775ddcc5883385491dc6545a1c3486c92945dd3947045d431) passed **80 of 80 competition cases** across 15 categories and **46 of 46 unit and service tests**. Sinhala and Tamil each passed 35 screen checks at four widths.

The [live homepage](https://velora-pulz27.vercel.app/) scored **above 95 for performance on all 40 Lighthouse runs**. Chrome scored 97 on the first visit and 100 on the next 19. Edge scored 100 on all 20 visits. Accessibility, best practices and SEO each scored 100 throughout, with zero layout shift.

| Browser | Runs above 95 | Lowest score | Mean score | Median largest contentful paint | Median total blocking time |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chrome 158 | 20/20 | 97 | 99.85 | 1,296.5 ms | 12 ms |
| Edge 159 | 20/20 | 100 | 100 | 1,288 ms | 5.5 ms |

Lighthouse 13.0.1 simulated a 412 × 823 mobile screen with a 4× CPU slowdown. Both browsers’ first visits count. Page 22 of the [project manual](docs/competition/VELORA-Project-Manual.pdf) lists all 40 scores. The [verification guide](docs/Verification.md) explains how to repeat the checks.

The cinema test covered 514 screenings at 10 cinemas. After a simulated payment declined in Sinhala, a retry in Tamil issued one ticket for LKR 800. Local PostgreSQL recovery restored 121 bookings and 499 seat claims across 15 tables in 464 ms. Physical phone tests and managed Cloud SQL recovery remain open.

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

