# Completing the Neon cutover

The Flutter client uses the existing Node API for login and data. Remaining
PostgREST-shaped queries go to `/api/data` on that same backend and use the
existing backend access token. There is no Supabase SDK, provider URL/key,
Edge Function call, or database fallback. Existing service class names are
retained so screens do not need unrelated rewrites.

## Render deployment

1. Deploy the backend first with its existing Neon `DATABASE_URL`, authentication
   secrets, build command and `npm start`. The database URL must use the owner
   role: startup applies `backend/migrations/20261020_neon_application_api.sql`
   once in a transaction. This restores missing application RPCs and row access
   policies over the imported tables; it does not import or rewrite payroll rows.
   A private migration record prevents repeat execution on restart.
2. On the **frontend** Render service, set **Build Command** to `npm run build`
   and **Publish Directory** to `build/web`. Older Render services configured
   with `npm install` also build through the frontend postinstall hook when
   Render sets `RENDER=true`. The backend keeps its separate
   `backend/package.json` and existing build command.
3. If using a different backend domain, set frontend `API_BASE_URL` before the
   build. It defaults to `https://hasaniworkhub.onrender.com`. Keep the frontend
   domain in the backend's existing CORS allowlist.
4. Redeploy the frontend after the backend is healthy. Reload the browser and
   sign in again to refresh its session. A previous prebuilt `build/web` bundle
   will continue to call the old provider until it is rebuilt and served.
   Render's build prints a web bundle ID and publishes versioned JavaScript
   filenames so browsers can fetch the current site after an update.

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `NEON_DATA_API_URL`, and a separate Data API
JWT signing key are not used by this Flutter connection. Do not run `prisma db
push` against the imported production schema to deploy this change.

## Photos and notifications

Photos are stored as optimized image bytes in private Neon table
`app_private.employee_photos`. The backend creates this table at startup.
No R2 account, storage API key or additional Render variable is needed.
Authenticated `/api/employee-photos/:employeeId` requests return bytes only
when the caller can see that employee through existing Neon row policies.
Only administrators within their existing employee scope may upload/delete.
JPEG, PNG and WebP uploads are limited to 512 KB; the app optimizes to 480 px.

Existing Supabase photo files must be copied separately. See
[photo migration instructions](backend/docs/neon-employee-photos.md).

Notifications are saved in Neon's inbox. For Firebase push, set backend
`FIREBASE_SERVICE_ACCOUNT_JSON` (or `FIREBASE_SERVICE_ACCOUNT`) to the Firebase
service account JSON previously used by the Edge Function. Without it, inbox
delivery still works and the response reports `pushConfigured: false`.
Device registration uses the authenticated Neon RPC. Scheduled payslip releases
run in the Node backend every minute instead of the former provider's cron job;
Render must be running for that worker to execute.

## Access controls

The generic adapter exposes only the tables and RPCs used by the app, validates
identifiers and parameterizes values. Each transaction sets the verified server
identity then switches to the `authenticated` database role, enforcing employee
and branch row policies. Application accounts, PIN hashes and device tokens are
not exposed as generic tables. Existing dedicated Neon APIs remain in place.

CI checks the migration against a schema-only local Postgres fixture, including
cross-employee/branch access denial, and builds the Flutter web client.


## Create the first Super Admin

From the Hasani Payroll project root, install backend dependencies and point
`DATABASE_URL` at the Hasani Payroll Neon database before running these commands:

```powershell
npm --prefix backend ci
npm --prefix backend run db:migrate-administration
if ($LASTEXITCODE -ne 0) { throw 'Administration migration failed.' }
npm --prefix backend run admin:create-superadmin
```

The last command prompts for the username, email, and password. Use a unique
login and a password of at least 16 characters and at most 72 bytes. Sign in
through the regular login screen to open the Super Admin dashboard. The account
retains the existing administrator permissions for payroll operations. Keep the
password in your password manager. The employee IC recovery flow is disabled for
this account.


## Admin User Management

For an existing installation, rerun `npm --prefix backend run db:migrate-administration`
against the Hasani Payroll database before opening **Admin User Management** from
the Super Admin sidebar. The existing Super Admin account is retained.
Administrators created here must replace their temporary passwords at first sign-in.
The built-in administrator and its legacy sign-in aliases are managed separately.


Use **Operational access** to choose Branch Management, Attendance Review, and
Payroll Review for an administrator. Restricting operations routes the account
to its assigned tools. Branch Management edits assigned branch details.
Attendance and payroll reviews show records for the selected month.
Branch-restricted payroll review requires a recorded payroll branch.
Payroll created for the current or a future month records its assigned branch
when possible. Older payroll with no recorded branch is visible in all-branch review.

Use **Configuration permissions** to delegate Login and access settings or
Payroll controls. These settings apply across the company, including when the
administrator's operational access is restricted by branch. Changes to an
administrator's access take effect at the next sign-in.


## Configure payroll as Super Admin

The backend applies the administration migrations at startup before serving payroll rules. Super Admins
can schedule a company rule or employee exception for normal overtime and
recurring allowances. Payroll Configuration controls the company-wide daily
overtime payout cutoff and monthly short-hours waiver. Check Payroll Rules shows
which settings apply in a selected month. The generation and administrator
preview flows use those settings. Existing saved payroll retains its amounts.

One-time bonuses, commissions, and advance deductions are entered from
**Edit Payroll** for the employee and payroll month.

On the owner dashboard, open **Customize Configuration** from the sidebar
or the button beside the monthly overview. The ordinary administrator dashboard
does not show this menu.
