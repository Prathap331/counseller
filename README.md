# Counsellor workspace

React (Vite) app with Supabase login.

## Run it

1. Fill in `.env.local`:
   ```
   VITE_SUPABASE_URL=https://<project>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon or publishable key>
   ```
   Everything starting with `VITE_` is visible in the browser. Never put the `service_role` / secret key here.
2. `npm install`, then `npm run dev`, and open http://localhost:3000. Restart after changing `.env.local`.

## Supabase setup

**Database:** run `supabase/setup.sql` in the SQL Editor. It adds the tables, access rules and storage buckets this website needs,
and can be run again safely. It expects the FirstSkill tables (`bookings`, `children`, `user_profiles`, `packages`,
`counseller_profiles`) to exist.

**Chat:** then run `supabase/chat.sql` the same way. It adds the chat table and its access rules, and changes nothing else.

**Package payments:** then run `supabase/packages.sql`. It works out what each package costs, lets the parent pay for it on FirstSkill,
and holds back the sessions you book until it's paid. The first session, and any the parent booked and paid for, are never held back.

**Authentication > URL Configuration**
- Site URL: leave it as it is; FirstSkill uses the same project
- Redirect URLs: `http://localhost:3000/**` and `https://counseller.firstskill.in/**`

**Authentication > Sign In / Providers > Google**
1. In Google Cloud Console, create an OAuth client of type "Web application".
2. Add `https://<project>.supabase.co/auth/v1/callback` as an authorised redirect URI.
3. Paste the client ID and secret into the Supabase Google provider and enable it.

When deploying, send every path to `index.html` so deep links and `/auth/callback` work. `vercel.json` does this on Vercel.

## Optional settings in `.env.local`

- `VITE_GOOGLE_CLIENT_ID`: turns on Google Calendar busy times. In Google Cloud Console, enable the Google Calendar API, add the scope
  `calendar.freebusy` to the consent screen, and add this website's address as an authorised JavaScript origin on the OAuth client.
- `VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL`: a TURN server for video calls on networks that block direct
  connections. Visitors can see these values, so use credentials made for this website only.

## Where things are

- `src/auth` login, sign-up, Google, password reset, sign-out after 7 days without activity
- `src/data/db.js` reads the Supabase tables into the app and saves changes back; `src/data/Store.jsx` decides when
- `src/data/slots.js` the slot format in `counseller_profiles."Availability"`
- `src/lib/call.js` video calls; `src/pages/Join.jsx` the page parents open from a join link
- `src/lib/chat.js` messages with parents. FirstSkill has the same file, so change both together
- `src/pages` screens; `src/pages/record` the client record tabs

## How data moves

- A FirstSkill booking is a row in `bookings`. Its child becomes a client here, and sessions booked here are rows there too.
- `counseller_profiles.bookings` lists the taken slots. The database works it out from `bookings`.
- Clinical records and notes are in their own tables, which only that counsellor can read. Signed notes are locked.
- Your backend, not the website, sets `payments.status` to `paid`, which marks the package paid (`client_packages.paid`), and adds rows to `counsellor_payouts`.

## Not built yet

Files in chat, email and SMS, supervisor accounts and co-signing, and two-step verification.
