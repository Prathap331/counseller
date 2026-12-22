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

**Database:** run `supabase/counseller_profiles.sql` once in the SQL Editor. It links profiles to logins, sets who can
read and edit them, and creates the photo bucket.
Then run `supabase/claim_counsellor_signup.sql` once, so Google sign-ups here go to `counseller_profiles` only.

**Authentication > URL Configuration**
- Site URL: leave it as it is; FirstSkill uses the same project
- Redirect URLs: `http://localhost:3000/**` and `https://counseller.firstskill.in/**`

**Authentication > Sign In / Providers > Google**
1. In Google Cloud Console, create an OAuth client of type "Web application".
2. Add `https://<project>.supabase.co/auth/v1/callback` as an authorised redirect URI.
3. Paste the client ID and secret into the Supabase Google provider and enable it.

When deploying, send every path to `index.html` so deep links and `/auth/callback` work. `vercel.json` does this on Vercel.

## Where things are

- `src/auth` login, sign-up, Google, password reset, 15-minute idle sign-out
- `src/data/seed.js` sample data; `src/data/Store.jsx` where it is saved
- `src/pages` screens; `src/pages/record` the client record tabs

## Before using real client data

The counsellor's profile is saved in Supabase. All other app data is sample data kept in this browser's `localStorage`, unencrypted. Move it to a database with
row-level security first. Email, invites, Google Calendar, file storage and two-way video are not connected.
`src/lib/dates.js` fixes "today" to 21 December 2026 to match the sample data.
# counseller
