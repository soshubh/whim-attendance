# WHIM Attendance

WHIM Attendance is a Next.js + RushDB attendance workspace for tracking check-ins, check-outs, leave, work-from-home days, and recurring weekly offs. It is built around a user-scoped dashboard, an onboarding/setup flow, and shortcut URLs that can be used from iPhone automations or other lightweight clients.

## What The App Does

- Authenticates users with Resend email codes
- Creates a per-user dashboard with month-based attendance history
- Supports manual and automatic attendance events:
  - `IN`
  - `OUT`
  - `LEAVE`
  - `WFH`
- Generates two personal shortcut URLs for attendance automation:
  - office arrival
  - office leave
- Lets users configure recurring weekly offs and alternate weekday patterns
- Shows day-level detail in a right-side activity panel
- Supports deleting user-created activity directly from the selected-day panel

## Product Structure

### Main routes

- `/landing` and `/` for the marketing/entry experience
- `/get-access` for unauthenticated entry
- `/login`, `/signup`, `/forgot-password`, `/reset-password`
- `/setup` for onboarding and shortcut link generation
- `/dashboard` for the authenticated attendance workspace
- `/settings` for standalone settings access

### Main app areas

- `app/(marketing)` contains the public-facing marketing experience
- `app/(product)` contains authenticated flows and product UI
- `app/api` contains route handlers for attendance, setup, settings, shortcut logging, and bootstrap/admin support
- `lib` contains RushDB queries, auth helpers, settings parsing, env loading, and shared server utilities

## Core Flows

### Authentication

Users sign in through a server-side session stored in RushDB. The app supports:

- email OTP flow


On successful auth, the app ensures a `profiles` record exists for the user and uses that profile to track onboarding completion.

### Setup and Onboarding

When a user lands in the app for the first time:

1. a profile is created or updated
2. a per-user shortcut token is generated
3. the setup page exposes two shortcut URLs
4. completing setup marks `profiles.onboarding_completed = true`

If onboarding is incomplete, authenticated users are redirected to `/setup`.

### Dashboard

The dashboard loads:

- user profile details
- recent and surrounding month attendance logs
- attendance settings derived from user logs
- personal shortcut URLs for the in-dashboard setup panel

The dashboard includes:

- top panel
- left summary panel
- center month calendar
- right panel for setup, settings, and selected-day activity

### Shortcut Logging

Each user gets two personal URLs:

- `.../api/shortcut/log?token=...&event=IN`
- `.../api/shortcut/log?token=...&event=OUT`

The shortcut route validates the token, resolves the owning user, and inserts a row into `attendance_logs`.

## Attendance Model

The app stores attendance history in a user-scoped `attendance_logs` table. The main fields used by the product are:

- `user_id`
- `event_type`
- `event_time`
- `leave_category`
- `event_label`

Supported `event_type` values:

- `IN`
- `OUT`
- `LEAVE`
- `WFH`

Recurring weekly offs are represented as generated `LEAVE` rows with internal labels prefixed by:

```txt
AUTO_WEEKLY_OFF:RULE:
```

Those labels are used for settings/state reconstruction, but the UI hides the internal metadata from end users.

## Attendance Settings

Attendance settings are derived from and persisted back into attendance logs. The current settings model supports:

- recurring weekly off rules
- specific leave dates
- specific WFH dates

Recurring rules support:

- `every`
- `alternate`

Alternate patterns support:

- `first-third`
- `second-fourth`

## Local setup

Use npm ci and npm run dev. Set the following in .env.local and restart after configuration changes.

- NEXT_PUBLIC_APP_URL=http://localhost:3000 (use the actual HTTPS origin for deployments)
- RUSHDB_API_KEY for a dedicated RushDB Cloud project with JSON Records read/write and transaction access
- RESEND_API_KEY for sending transactional mail
- RESEND_FROM for a verified sender. onboarding@resend.dev only supports the account owner.
- WHIM_AUTH_SECRET generated using openssl rand -hex 32
- WHIM_ADMIN_EMAIL optionally assigns the first administrator at first verified login for that email.

Secrets must stay server-side. Use separate keys for each environment. The database starts empty. Accounts are created after code verification. The code expires in ten minutes, permits five attempts and is bound to the requesting browser. Sessions last fourteen days. Add gateway rate limits before public deployment. Test real mail delivery, concurrent redemption, account isolation and attendance writes in a staging project before release. Schedule removal of expired Whim_session and Whim_code records.

Dashboard views refresh every 30 seconds while visible.
