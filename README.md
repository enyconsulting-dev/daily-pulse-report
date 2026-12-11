# Welcome to your Lovable project

## Vercel environment variables

Configure these variables in Vercel. Keep every secret server-only; do not prefix secrets with `VITE_`.

- `ADMIN_PASSWORD`: server-only password for admin login. Remove the old `VITE_ADMIN_PASSWORD` variable; it is no longer accepted.
- `DASHBOARD_PASSWORD`: separate server-only password for `/dashboard`, configured in the Vercel Production environment.
- `ADMIN_SESSION_SECRET`: recommended randomly generated secret used to sign the HttpOnly admin session cookie. If unset, the session secret is derived from the configured admin password.
- `STAFF_GLOBAL_PASSWORD`: optional testing-only, server-only fallback accepted for staff report and timesheet submission. It is limited to 6 characters and is rejected on Vercel Production deployments. Set it only in Vercel Preview or local development, use a separate test database, and remove it once testing is complete.
- `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY`: Supabase server-only admin key for protected staff, report, dashboard, and AI APIs.
- `SUPABASE_URL`: Supabase project URL for server APIs. If omitted, they use `VITE_SUPABASE_URL`.
- `ANTHROPIC_API_KEY`: server-only Claude API key used by the dashboard report-summary endpoint. Never prefix it with `VITE_`.
- `ANTHROPIC_MODEL`: optional server-only Claude model ID; defaults to `claude-sonnet-5-5`.
- `HR_PARTNER_API_KEY`: server-only HR Partner API key.
- `GOOGLE_CHAT_WEBHOOK_URL`: optional server-only Google Chat webhook used for report notifications.

The Supabase admin key bypasses row-level security and must never be exposed to browser code. Individual staff passwords are verified on the server and stored using scrypt; existing SHA-256 hashes are upgraded on successful authentication. The optional `STAFF_GLOBAL_PASSWORD` is a weak testing-only fallback, is not stored in the database, and is blocked on Vercel Production. Anyone who knows it can submit reports or timesheets as any selected active staff member, so use it only with an isolated test database and remove it after testing. Dashboard report reads, staff directory lookups, report status, report writes, HR Partner operations, and admin mutations use server-side APIs. Apply the migration in `supabase/migrations/20261209060000_lock_down_staff_and_report_writes.sql` to remove public staff, report, and timesheet access policies.

The admin/dashboard login, staff-password verification, and AI-summary limits are in-memory and best-effort per serverless instance. Configure Vercel Firewall or a shared rate-limit service for durable, distributed abuse protection.

The previously exposed Google Chat webhook must be revoked and rotated in Google Chat; removing it from the browser code does not invalidate the old URL. Set the replacement in `GOOGLE_CHAT_WEBHOOK_URL`.

After a report is saved, the server sends a Google Chat card with staff, department, date, metric values, and each non-empty section for completed tasks, blockers, and next-day priorities. The report form warns when saving succeeds but the webhook notification is not confirmed.

Use `vercel dev` locally so the serverless endpoints are available.

The dashboard's AI Report Summary supports individual, single-department, and all-department summaries. The CEO-ready all-department mode supports weekly and monthly ranges, compares the immediately preceding matching number of days, includes deterministic department/staff report counts and evidence-based data gaps, and provides downloadable Word (`.docx`) and Excel (`.xlsx`) reports. The workbook includes department totals, individual counts, and row-level metric observations. Revenue currencies are kept separate and unsupported totals are not inferred. All-department requests with more than 300 records in either period are rejected rather than silently sampled. The feature requires a valid dashboard or admin session, `ANTHROPIC_API_KEY`, and a server-only Supabase admin key. Staff profile details such as email, employee code, and password hashes are not sent to Claude. Existing individual/department note fields longer than 1,000 characters are shortened; all-department notes are shortened to 300 characters per field, with truncation disclosed. AI summaries are drafts for human review and editing; email delivery and scheduled automation are not enabled.

The unauthenticated `GET /api/health` endpoint provides a short-cache application/Supabase check. It includes an `X-Request-Id` and `Server-Timing` value to correlate health-check latency with Vercel function logs without returning secret or report data.

## Project info

**URL**: https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and click on Share -> Publish.

## Can I connect a custom domain to my Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/features/custom-domain#custom-domain)
