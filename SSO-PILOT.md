# Hasani One Payroll SSO pilot

This development branch adds a disabled-by-default connector between the existing
Payroll Node/Neon API and Hasani One IAM. It does not change Supabase, add accounts,
change roles, reset passwords or modify the database schema. Normal native login,
staff scopes, attendance Android pilot and employee login remain unchanged.

The exact mapped native username must already be an active unrestricted Super Admin
with a configured bcrypt password and no outstanding first-login password change.
Only the browser app at https://hasanihub.onrender.com/ supports this pilot.
The existing native sign-ins remain available on all frontend origins.

Backend environment: IAM_SSO_ENABLED=true, IAM_SSO_KEY (unique new random 32-byte
hex secret), IAM_SSO_ADMIN_ID (exact approved existing username). Central IAM:
IAM_SSO_PAYROLL_ENABLED=true, IAM_SSO_PAYROLL_KEY (same secret),
IAM_SSO_PAYROLL_ACCOUNT_ID (same username). Do not share either secret with the
browser. Do not enable until the matched account and both deployments are verified.

Run backend npm test, Flutter format/analyze/test and web build; test both normal
login and SSO in staging using an authorized test administrator. Confirm IAM logout,
source credential changes, source role revocation, and disabled flag deny subsequent
SSO requests. Test the production web origin/callback and CORS before enabling.
No direct Data API JWT is issued to an SSO session. Normal source sessions are independent.
The local isolated tests cover source account eligibility, key and origin validation,
revocation and browser state, but are not a full Flutter/production verification.
