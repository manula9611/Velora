# Architecture and API

## Request path

Next.js serves the cinema and its API. `app/cinema.tsx` owns navigation, the session-aware state, theme and sign-in return. The discovery, personal, booking and admin modules render the feature areas. The browser sends JSON to `app/api/[...path]/route.ts`. The server dispatches to `lib/service.ts` and runs staff operations in `lib/staff.ts`. `lib/model.ts` contains the shared price, inventory, screening and recommendation rules. The seed catalogue and rolling programme live in `lib/seed.ts`.

The home page, seat map and account share one URL with hash navigation. During development, the Next.js page renders the React tree with Fast Refresh. The production build runs `scripts/build-client.tsx` to render the same opening view to HTML, inline the stylesheet and bundle the browser code with esbuild. The standalone browser build maps React imports to Preact compatibility modules. This keeps the browser runtime small while Next.js and the static HTML renderer use React. Both render the same component tree. A Next.js rewrite serves that file at the root. The HTML contains no customer or inventory data. The browser requests current availability from the API during startup. Only hashed files under `/cinema` receive year-long immutable caching. The language catalogue and individual screens load when needed. The image build creates smaller versions of the supplied artwork for phones and seat previews.

```mermaid
sequenceDiagram
  participant C as Customer
  participant S as Next.js API
  participant D as Database
  participant A as Staff
  C->>S: Hold screening and selected seats
  S->>D: Check account, time, seat rules and price
  alt All seats available
    D-->>C: Atomic hold and server expiry
    C->>S: Simulate payment against hold
    S->>D: Recheck and convert claim to sale
    D-->>C: One booking reference and CinemaPass
    A->>S: Verify reference and confirm entry
    S->>D: Record first check-in
    D-->>A: Accepted or previous status
  else Conflict
    D-->>C: No partial hold, refresh map
  end
```

## Persistence

The database schema is created by `lib/db.ts`. Related values such as movie metadata, user preferences and historical line items live in JSON text columns. A relational key protects each screening and seat pair. This compact schema groups several of the plan's proposed tables.

| Tables | Stored data |
| --- | --- |
| users, sessions, attempts | Identity, salted scrypt hashes, role and preferences, session ownership and expiry, time-limited login failures |
| movies, artwork, venues, halls, shows, settings | Film metadata, public image payloads, cinema and seat configurations, schedules and screening prices, genres and rolling programme date |
| holds, inventory | One live hold per account. Unique primary key on screening and seat. Each inventory row points at a hold or confirmed booking. Absence represents a free seat. |
| bookings, payments | Unique reference and source hold, owner, line items, ticket state, first admission timestamp, rating and simulated payment attempts |
| plans, activity | Revocable 48-hour plan filters and staff audit records. Cancellation and release alerts are stored on affected accounts. |

The app serializes booking changes and authenticated reads using a process queue and either SQLite BEGIN IMMEDIATE or a PostgreSQL transaction advisory lock. Those transactions purge expired holds.

On Vercel, a guest with no session cookie reads the public catalogue in one PostgreSQL statement. It excludes past shows, ignores expired holds and returns no customer or claim identifiers. If the programme needs to roll over, the regular transaction publishes the new day. The browser starts the first request while loading the app. State responses use Cache-Control no-store. The Server-Timing state metric covers the service call before JSON serialization. The browser refreshes on navigation, focus, reconnection and periodic polling. On a visit to either planner it allows 300 ms for the first render before refreshing. Opening a seat map requests a fresh snapshot immediately. The database decides ownership, expiration, seat availability and price at confirmation. Repeated successful payment requests return the original booking through the unique source hold. Booking history remains after cancellation. The original seat assignment and amounts are stored with the booking.

The initial seed provides 24 films, four cities, 12 halls, four layouts, 10 customers, one administrator, 100 historical orders and 20 upcoming orders. At a change of local date, the server extends the sample schedule for the original halls without overwriting edited shows. Each hall keeps its existing layout once it has screenings. Create a new version for future use.

## SmartSeat and TimeMatch

1. Enumerate same-row blocks of the requested size and reject any crossing a physical aisle. Exclude unavailable seats, invalid companion or couple allocations and prices above the hard budget.
2. Calculate a weighted score using centre alignment (30), distance from the preferred row (25), adjacency (20), value (15) and aisle preference (10). Strict proposals always keep the party together. The default favours an interior block. Aisle mode requires an edge. Value mode compares price first. Resolve ties by lower price and then seat ID.
3. In the 16-column Gampaha Hall 2, aisles follow 4 and 12. F7 through F10 form one centred block. Placing an aisle after 8 rules it out. Standard seats cost LKR 1,000 each. Replacing one adult with a child in a group of three yields LKR 2,650. A couple pair consumes two seats and contributes one LKR 3,200 line.
4. Interpret local dates and times at UTC+05:30. A screening at 18:30 with 15 minutes of trailers and a 110-minute film ends at 20:35. The cutoff is inclusive. Turnaround applies to hall scheduling only, so a 10-minute turnaround permits the next start at 20:45.

## Group planning and seat previews

Together considers adjacent blocks that fit the party and child count. It sorts matches by group cost and seat score. For equal scores a deadline favours a later departure to the cinema, while an open-ended search favours an earlier start. Film rating and screening ID break remaining ties. If no exact match exists, the planner suggests changing just one constraint. Each plan or poll expires after 48 hours and can be revoked.

Double feature uses `lib/outings.ts` to price each eligible screening once. It then pairs different films at one branch with the chosen minimum break and a maximum gap of two hours. It ranks by combined cost, shorter break, then seat quality. The link carries public filters and screening IDs in its fragment. It does not create a hold. Checkout remains separate for each film.

The sightline illustration in `app/seat-view.tsx` projects a screen and foreground rows from the selected position, adding space for aisles. Dimensions are estimates. Cost sharing divides whole rupees and assigns the remainder one rupee per guest, or follows the existing ticket lines.

## API reference

All paths below use the `/api/` prefix. POST accepts JSON objects, the `X-Velora: 1` header and same-origin browser requests. Sign-in sets a 14-day HttpOnly SameSite session cookie. The server applies the Secure attribute under HTTPS. Shared plans expose the filters, expiry and any poll options and counts. A signed-in voter can also see their own choice. QR codes contain just the ticket reference. Access checks run on the server before staff or account operations.

| Method and path | Access | Inputs and successful result |
| --- | --- | --- |
| GET state | Public | Returns catalogue, cinemas, halls, screening prices, unavailable labels and server time. Includes the viewer's profile, orders, plans and hold when signed in. |
| GET groups/{id} | Link holder | Returns safe plan filters and expiry while active. |
| GET artwork/{id} | Public | Returns uploaded PNG, JPEG or WebP content. |
| POST auth/register, auth/login | Public | Email and password, plus name for registration. Returns true and sets a cookie. |
| POST auth/logout | Any | Empty body. Ends the current session. |
| POST profile | Signed in | Name, appearance, genre preferences, branch, session or password controls. Returns true. |
| POST watchlist | Signed in | Movie id toggles saved status. |
| POST groups, groups/revoke | Signed in | Party, children, dates, cinema, film, times and budget return an expiring plan. Revoke accepts an owned plan id. |
| POST groups/vote | Signed in | Plan id and screening id. An empty show withdraws the current vote. Returns updated totals. |
| POST holds, holds/release | Signed in | Show id, seats, child count and quoted total return an expiring hold. Release uses the hold id. |
| POST payments | Hold owner | Hold id and Success, Decline or Cancel. Returns the booking on success or the simulated outcome. |
| POST bookings/cancel, bookings/rate | Booking owner | Reference id and optional rating from one to five. Enforces admission and timing constraints. |
| GET admin/overview | Staff | Orders, account summaries, attempts, live hold count and audit records. |
| POST admin/movies, admin/genres, admin/artwork | Staff | Movie metadata, genre changes or image MIME type and base64 payload up to 2 MB decoded. Returns id or success. |
| POST admin/cinemas, admin/halls | Staff | Branch or hall details, access, capacity, aisles, custom seat categories. Returns success. |
| POST admin/showtimes, admin/showtimes/cancel | Staff | Film, hall, timestamp, trailer and turnaround minutes, language, format and prices return a show id. Cancellation expects a show id and reviewed booking count. |
| POST admin/prices | Staff | Show id and all six positive whole LKR rates. Only unlocked shows may change. |
| POST admin/users | Staff | Account id, version, reason, optional sessionsOnly. Revokes sessions or changes access. |
| POST admin/verify | Staff | Reference id with optional admit flag. Returns Active, Accepted, Already used, Cancelled, Expired or Invalid and available booking details. |

Failures return an error string in a JSON object. Common statuses are 400 for validation, 401 for authentication, 403 for permissions or request origin, 404 for missing resources, 409 for conflicts and 429 for repeated failed sign-in attempts.

## Hosted operation

In production, the server authenticates email and password through Firebase. The corresponding user id is stored in the PostgreSQL user record. The configured staff UID determines access. Login creates an application session. The Vercel production identity exchanges OIDC credentials through Google Workload Identity Federation. The Cloud SQL connector and IAM provide database access. Local SQLite uses separate test identities.

## Deployment boundary

This is a demonstration implementation. It serializes database work, polls for changes and loads a full schedule snapshot. For a public production service, separate the demo seed and staff access, move uploaded media to managed storage, review account recovery and retention, and load-test the target database and inventory strategy. The current checkout only simulates outcomes.

## Catalogue updates

The programme setting records the catalogue version. A guest read with an older version falls back to the normal transaction, which installs the new films once under the same lock used for seat sales. The migration keeps historical film IDs and protects booked or held screenings, active shared plans and staff edits. New shows use separate IDs and skip occupied times. Old tickets still resolve to the original film for their owners.

## Cinema schedules

The public programme uses the ten [cinema listings](https://fdfs.lk/ticket-prices) in `lib/cinema-source.ts`. A checked snapshot supplies the initial data. A state request after four hours schedules a background refresh. A short database lease prevents concurrent workers from fetching the same set of pages. The network requests run outside the booking transaction. A missing or malformed page leaves the previous offers for that venue in place. The UI excludes screenings after their start time.

Each published offer records the cinema, film, Sri Lanka date and time, format, lowest advertised price and the seller’s date-specific link for source matching. Available shows open VELORA’s own seat picker. Sign-in, the seat hold, simulated checkout and the QR pass stay in the same tab. No seats are reserved with the cinema.

An imported title without editorial details can still have a bookable screening. The timetable supplies the title and starting fare. Until the runtime is available, the finish is unconfirmed, the calendar entry includes only the start, and the pass expires at the start. Finish-by filters, group plans and double features exclude these screenings. The programme upgrade converts future listings saved in the old venue format without replacing existing holds or repricing booked shows.

A published price change creates a separate offer and withdraws the earlier one from discovery. Booked tickets and existing holds retain their original quote. The seat map is a shared illustration with separate inventory per show. In the simulator each seat uses the starting fare, including child seats. Couples count twice. VELORA does not query physical seat availability or process payments for any cinema.

The competition and legacy workflow suites opt into a fixed local programme to reproduce the Gampaha time, hall and budget in the brief. Vercel always uses published screenings. `npm run test:cinemas` exercises the normal programme on a disposable database.
