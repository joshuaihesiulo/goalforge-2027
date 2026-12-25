# GOAL-FORCE 2027 — Your Personal Goal Planner

**Plan. Organise. Achieve.** — Set goals, build systems and track your progress.

Next.js 16 (App Router, TypeScript, Tailwind CSS) + Supabase (Auth, Postgres, RLS) + Google Gemini (server-side only) + Resend (reminders) + Selar (one-time 2027 edition).

---

## 1. Quick start — keyless local demo (no credentials needed)

The app **automatically starts in local demo mode** when Supabase keys are absent. It runs the real SQL migrations and RLS policies on an embedded PGlite database and seeds sample goals, milestones, tasks, reviews, a pending plan draft, analytics and an active paid entitlement.

```powershell
npm install
npm run dev
```

Open `http://localhost:3000` and sign in with:

| | |
|---|---|
| Email | `demo@goal-force.local` |
| Password | `demo1234` |

Demo mode also has a second user (`tunde@goal-force.local` / `demo1234`) to test account isolation, and `demo@goal-force.local` is an admin so `/admin/*` is fully testable. AI features use a deterministic local demo provider (no external API calls). For maximum speed, demo state is held **in memory** and resets on server restart (always freshly seeded). Set `GOALFORGE_DEMO_PERSIST=1` to snapshot changes to `.demo-data/demo.dump` so edits survive restarts; delete `.demo-data/` to reset.

Set `GOALFORGE_DEMO=0` to disable demo mode and require real credentials. Set `GOALFORGE_DEMO=1` to force it. `.demo-data/` is gitignored.

> Demo mode is for local UI/UX testing only — never expose it publicly. It uses deterministic local session cookies and a built-in demo password.

---

## 2. Checks

```powershell
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm run test        # vitest (domain + PGlite migration/RLS tests)
npm run check       # all three
npm run build       # production build
```

---

## 3. Production setup with Firebase (Auth + Firestore) — alternative to Supabase

GOAL-FORCE 2027 supports **Firebase Authentication and Cloud Firestore** as an alternative database provider, behind the same internal data interface (`DATABASE_PROVIDER=firebase`). Firebase gives shared state across all Vercel serverless functions, which fixes cross-instance session/data loss that in-memory demo mode has on serverless hosts.

1. Create a Firebase project at https://console.firebase.google.com.
2. **Build → Authentication → Sign-in method**: enable **Email/Password**.
3. **Build → Firestore Database**: create a database (production mode; the app provisions its own collections and user-scoped queries).
4. **Project settings → Service accounts → Generate new private key** (download the JSON).
5. Copy `.env.example` to `.env.local` and set:

| Variable | Where to get it |
|---|---|
| `DATABASE_PROVIDER` | `firebase` |
| `FIREBASE_API_KEY` | Project settings → General → Web API key |
| `FIREBASE_PROJECT_ID` | Project settings → General → Project ID |
| `FIREBASE_CLIENT_EMAIL` | `client_email` in the service account JSON |
| `FIREBASE_PRIVATE_KEY` | `private_key` in the service account JSON (keep `\n` escapes or use real newlines) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Google AI Studio (server-side AI features) |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Real support address |

6. Add your Vercel deployment domain to **Authentication → Settings → Authorized domains**.
7. Run `npm run check && npm run build` and test sign-up/sign-in. The adapter auto-seeds default plan limits and the 2027 edition settings, and automatically creates `profiles` and `notification_settings` on first sign-in.
8. Promote an admin in Firestore by setting `profiles/{uid}.role = "admin"`.

> Firebase mode is selected automatically when all four `FIREBASE_*` variables are present and `DATABASE_PROVIDER` is blank; set `GOALFORGE_DEMO=0` if you want to force real credentials. Firebase is a full alternative to the SQL migrations below — you do **not** need to run Supabase migrations when using Firebase.

---

## 4. Production setup with Supabase

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local` and fill in:

| Variable | Where to get it |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Your public origin, e.g. `https://goal-force.example.com` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** — Supabase → Project Settings → API |
| `GEMINI_API_KEY` | **Server only** — Google AI Studio |
| `GEMINI_MODEL` | A model your key can access; default `gemini-3.8-flash` — verify availability on your account |
| `RESEND_API_KEY`, `EMAIL_FROM` | Resend + a verified sending domain |
| `CRON_SECRET` | Any long random string you generate |
| `SELAR_CHECKOUT_URL` | Your Selar product checkout link |
| `SELAR_WEBHOOK_SECRET` | Shared secret configured on your Selar webhook |
| `SELAR_WEBHOOK_HEADER`, `SELAR_WEBHOOK_SIGNATURE_FORMAT` | Optional; set after inspecting a live test delivery (`hex`, `base64`, `base64url`) |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Real support address (replaces `support@example.com`) |

3. Apply migrations **in order** in the Supabase SQL editor (or `supabase db push`):

```
supabase/migrations/20261223000001_schema.sql
supabase/migrations/20261223000002_functions.sql
supabase/migrations/20261223000003_rls.sql
supabase/migrations/20261223000004_seed.sql
supabase/migrations/20261223000005_apply_plan_draft.sql
supabase/migrations/20261223000006_goal_field_edit_guard.sql
```

4. Supabase Auth → URL Configuration: set **Site URL** to your production origin and add redirect URLs `https://<domain>/auth/callback`, `https://<domain>/reset-password`, `https://<domain>/login` (plus `http://localhost:3000/...` for local development).
5. Sign up once, then promote your admin account in the SQL editor (client-side role edits are blocked by RLS):

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

---

## 5. AI privacy launch gate (important)

`src/app/privacy/page.tsx` documents an explicit launch gate: during pre-launch testing, Google Gemini's **free tier may use prompts and responses to improve Google's products**, which conflicts with the PRD §11 promise not to use private goals, notes or personal records to train shared models.

**Before public launch**, either move to a paid / zero-data-retention Gemini tier or switch `src/lib/ai/gemini.ts` to a provider with equivalent data protections, and update the privacy notice accordingly. Never put API keys in `NEXT_PUBLIC_*` variables.

---

## 6. Payments (Selar)

- Paid access is granted **only** by a signed `/api/webhooks/selar` delivery verified against the raw body with `SELAR_WEBHOOK_SECRET`. A checkout redirect only creates a pending `payment_intents` row.
- Point your Selar webhook at `https://<domain>/api/webhooks/selar`.
- **Before launch**, set the 2027 edition price in **Admin → Settings** (integer minor units, e.g. `1500000` = ₦15,000). The seed defaults `priceMinor` to `null`, which skips amount matching until configured.
- Confirm the real webhook header name, signature encoding and event payload against a live Selar test delivery; set `SELAR_WEBHOOK_HEADER` / `SELAR_WEBHOOK_SIGNATURE_FORMAT` if they differ from the defaults.
- Duplicate webhooks are ignored via `webhook_events`, refunds revoke entitlements, and failed events are flagged in Admin → Payments for manual review.

---

## 7. Email reminders & cron

`vercel.json` schedules `/api/cron/reminders` daily at 08:00 UTC (`0 8 * * *`, compatible with Vercel Hobby), protected by `CRON_SECRET` as a Bearer token. Reminder delivery is idempotent via `reminder_deliveries`. Email reminders require `RESEND_API_KEY`, `EMAIL_FROM` (verified sender domain) and the paid entitlement's `emailReminders` setting; in-app notifications work on every tier. **Hourly reminders require Vercel Pro** — change the schedule to `0 * * * *` after upgrading or run an external scheduler.

---

## 8. Plans, limits & analytics

- Free/paid limits and edition pricing are configurable in **Admin → Settings**; defaults are in `supabase/migrations/20261223000004_seed.sql`. Per-user overrides are available on the user detail page.
- **Admin → Analytics** reports PRD §13 metrics: registration-to-onboarding rate, % creating a goal, % saving an action plan, weekly active users, repeat planning sessions, tasks/milestones completed, weekly/monthly reviews, AI success rate and average response time, paid conversion and refunds. No private notes or journal text are ever queried or displayed in admin.

---

## 9. Deployment

Deploy to Vercel (or any Node.js host) with `npm run build`, configure all environment variables above, enable Vercel Cron, and verify `/admin` system health shows all integrations green. Keep `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `SELAR_WEBHOOK_SECRET`, `RESEND_API_KEY` and `CRON_SECRET` server-side only.
