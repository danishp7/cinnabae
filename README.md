# Cinnabae

Online cinnamon roll ordering for cinnabaepk.com. Angular 22 (standalone, zoneless, signals) on Netlify, with Supabase for data.
The full plan lives in `../Cinnabae Angular Design Plan.md` (one folder up).

## Requirements

- Node **22.22.3+** or **24.15+** (`node -v` to check)
- Nothing global. The Angular CLI is a dev dependency of this project, so use `npx ng ...` or the npm scripts below.

## Run it

```bash
npm install        # first time only
npm start          # http://localhost:4400
npm run build      # production build into dist/cinnabae/browser
npm test           # unit tests (Vitest)
```

Generate code with the project's own CLI, e.g. `npx ng g c shared/ui/qty-stepper`.

## Structure

```
src/styles/          _tokens.scss (colors, fonts, shape), _mixins.scss (sticker, pressable, pill-toggle), _base.scss
src/environments/    Supabase URL + anon key
src/app/core/        SupabaseService, OrderApi (typed RPC calls), order.types.ts, image-compress
supabase/            migrations/ (the database script), tests/ (checks.sql, race.sh)
src/app/shared/ui/   cb-hl, hero-roll (more in M2)
src/app/features/    home (hero), order (steps + store), track (/o/REF), admin (/admin), dev-ui
netlify.toml         build command, publish dir, SPA redirect, cache headers
```

Components can use the shared mixins with `@use 'mixins' as *;` (the `src/styles` folder is on the Sass include path).

## Deploy (Netlify)

1. Push this folder to a GitHub repo.
2. Netlify > Add new site > Import from Git > pick the repo. `netlify.toml` fills in the build settings.
3. Leave cinnabaepk.com on the current site until M7; use the Netlify preview URL until then.

## Database setup (M3, once)

1. **Create the project** at supabase.com > New project. Pick the region closest to Lahore (Mumbai, `ap-south-1`).
2. **Run the script:** Dashboard > SQL Editor > New query, paste all of `supabase/migrations/20261204000001_init.sql`, then Run.
   It creates the tables, order logic, security rules, the private `payment-proofs` bucket and the 3 flavors (hold = 10 min).
   Running it a second time is harmless.
3. **Check it (optional, 10 seconds):** paste `supabase/tests/checks.sql` into a new query and Run. Every message should say PASS
   and the last one "ALL CHECKS PASSED". It rolls back, so it leaves no test data behind.
4. **Lock down sign-ups:** Authentication > Sign In / Providers > turn off "Allow new users to sign up".
5. **Create your admin login:** Authentication > Users > Add user (email + password, auto-confirm). Then in the SQL Editor:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
   ```
6. **Connect the app:** Project Settings > API Keys. Copy the Project URL and the publishable (anon) key into
   `src/environments/environment.ts`. Both are safe in the browser; never put the secret / service_role key in the app.

After this, everything is automatic: customers' holds, orders and receipts are written by the app through the RPCs,
and you manage everything from `/admin`: orders, bake days and capacity, flavors, prices and the hold length. Sign in with the admin
login from step 5. A login that is not in the `admins` table is refused.


### What the database enforces

- Customers (the anon key) can't read or change any table. They can only call `app_settings`, `open_days`, `availability`,
  `create_hold`, `release_hold`, `submit_order` and `track_order`.
- Two people grabbing the last roll at once: holds for a day queue behind a row lock, so exactly one wins
  (`tests/race.sh` proves it; without the lock both would get it).
- Holds expire after `settings.hold_minutes`. A receipt that arrives late is still accepted if the rolls weren't taken meanwhile.
- Receipts can only be uploaded to `payment-proofs/{order_id}/{token}.jpg`, only while that order is on hold. Only admins can view them.
- Only users listed in `admins` can see orders or change anything, even if someone else manages to log in.
