# Authentication Sessions

Authentication uses signed JWT access tokens with database-backed sessions and rotating refresh tokens. All four roles, including Superadmin, retain their existing permissions.

## Implemented Features

### JWT Access Tokens

- Login and completed registration issue an HS256-signed JWT using `jose`.
- Access tokens last 15 minutes and cannot outlive their database session.
- Verification checks the signature, algorithm, token type, issuer, audience, user identifier, session identifier, issued-at time, maximum age, and expiry.
- Unsigned, malformed, tampered, future-issued, and expired tokens are rejected. Bearer tokens are limited to 4096 characters.
- Tokens contain identifiers and timing claims, without passwords, contact details, or role snapshots. Signed JWT payloads are readable; they are not encrypted.

### Database-Backed Sessions

- Sessions expire seven days after login or registration. Refreshing does not extend this limit.
- Every authenticated request checks the current database session and account status.
- Permissions come from the user's current database role, so role changes affect subsequent requests immediately.
- Inactive, archived, or permanently deleted accounts cannot authenticate.

### Refresh Token Rotation and Reuse Detection

- Refresh tokens contain 32 cryptographically random bytes encoded as base64url.
- Only SHA-256 hashes are stored in the database.
- Each successful refresh replaces the current refresh token and marks the previous token as consumed.
- Rotation runs in a transaction. A compare-and-swap update ensures only one request can claim the current hash.
- Reusing a consumed refresh token revokes its entire session. Independent sessions remain valid.
- Failed rotations roll back both the session hash and consumption marker.

### Immediate Session Revocation

- Logout revokes the current session.
- Email password resets and Superadmin password resets revoke all sessions for the account.
- Account deactivation, archival, and permanent deletion prevent further access.
- Deleting a session also deletes its refresh-token history through a database cascade.

### Browser Session Handling

- Access and refresh tokens are stored only in `sessionStorage`, under `nexus.auth.token` and `nexus.auth.refreshToken`.
- An expired access token triggers automatic refresh and one retry of the original request.
- Concurrent expired requests in the same tab share one refresh operation.
- Invalid signatures, wrong passwords, and authorization denials do not trigger refresh.
- Logout and confirmed authentication failures clear both stored tokens. Logout clears them even when the API can't be reached, and then says that the server session may still be active.
- During any other request, network errors, throttling, and temporary server failures preserve tokens for retry.
- Session version checks prevent delayed requests, login replies, and refresh replies from restoring a signed-out session or affecting a replacement account.
- After sign-in, clients (`USER`) land on `/dashboard`. Workforce accounts (`STAFF`, `ADMIN`, and `SUPERADMIN`) go directly to the workspace selector at `/module`. Signed-in users opening login or registration are sent to the same role-specific destination.

### Request Protection

- Authentication responses and browser API requests use `no-store` caching controls.
- Registration, login, and refresh have per-source, per-process limits of 10, 60, and 120 requests per minute respectively. Throttled responses include `Retry-After`.
- The existing failed-login limiter remains enabled.
- The existing per-request nonce-based Content Security Policy is retained. Production scripts do not permit `unsafe-inline` or `unsafe-eval`; development permits eval for Next.js debugging.
- Existing password hashing and role restrictions remain in place.

## API Contract

| Endpoint                         | Behavior                                                                                                                                                                                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/register`        | Sends a code and returns `202` with a `challengeId`. Submit the registration details with that ID and a valid `verificationCode` to create the account and receive `201` with the session. If account email is disabled, signup returns `503`. |
| `POST /api/auth/forgot-password` | Accepts `{ "email": "..." }` and returns `204` for every valid address when enabled. Eligible accounts receive a reset link.                                                                                                                   |
| `POST /api/auth/reset-password`  | Accepts `{ "token": "...", "newPassword": "..." }`, consumes the link, changes the password, and revokes existing sessions in one transaction. Returns `204`.                                                                                  |
| `POST /api/auth/login`           | Authenticates credentials and returns `token`, `refreshToken`, `expiresIn`, and `user`                                                                                                                                                         |
| `POST /api/auth/refresh`         | Accepts `{ "refreshToken": "..." }` and returns rotated `token`, `refreshToken`, and `expiresIn`                                                                                                                                               |
| `GET /api/auth/me`               | Returns the current account after JWT and database validation                                                                                                                                                                                  |
| `POST /api/auth/logout`          | Revokes the authenticated session                                                                                                                                                                                                              |
| `POST /api/auth/change-password` | Changes the password after checking the current password.                                                                                                                                                                                      |

Access JWTs use token type `at+jwt`, issuer `nexus-api`, audience `nexus-web`, and claims `sub`, `sid`, `iss`, `aud`, `iat`, `exp`, and `jti`. Verified expired tokens return HTTP 401 with code `ACCESS_TOKEN_EXPIRED`; the browser uses that code to initiate refresh.

Login returns HTTP 403 with code `ACCOUNT_DEACTIVATED` only when the password matches an inactive, unarchived account. The browser shows a localized toast with reactivation guidance. Unknown accounts, incorrect passwords, and archived accounts receive the same HTTP 401 credential error.

## Database Records

| Record                       | Purpose                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `Session`                    | Links the user to the absolute expiry and current refresh-token hash in `tokenHash`                     |
| `RefreshToken`               | Stores issued refresh-token hashes, their session, creation time, and optional `consumedAt` timestamp   |
| `RegistrationEmailChallenge` | Stores a keyed hash of the registration code, expiry, and the remaining attempts for one email address. |
| `PasswordResetChallenge`     | Stores the current reset-link hash and expiry for an account.                                           |

Migration `20261030180000_jwt_sessions` creates refresh-token persistence and invalidates legacy opaque-token sessions. Business records are preserved. The migration was tested offline and has not been applied to the live database as part of this implementation.

## Configuration

`JWT_SECRET` is a required server-only base64url key containing 32 to 128 decoded bytes. The API refuses to start with missing or invalid configuration. There is no built-in fallback key. Docker Compose also requires this variable.

Generate a key locally:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Store the value in the API secret configuration, `apps/api/.env` for direct development, or the root `.env` for Docker Compose. Never commit it or expose it through a public environment variable. API replicas must use the same key.

### Resend account emails

Verify a sending domain in Resend and create a sending API key. Keep click tracking disabled for the account email domain so reset links go directly to Converyn. [Resend domain setup](https://resend.com/docs/dashboard/domains/introduction)

Set the following on the API. For direct development and development Compose, use `apps/api/.env.local`. For production Compose, pass the variables to Compose and use `PROD_WEB_ORIGIN` for the public web address.

| Variable             | Value                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `AUTH_EMAIL_ENABLED` | `true` enables public client signup and self-service password resets. Signup requires an emailed verification code. The default is `false`. |
| `AUTH_EMAIL_FROM`    | A sender on the verified domain, such as `Converyn <accounts@auth.example.com>`.                                                            |
| `RESEND_API_KEY`     | Server-only Resend sending key.                                                                                                             |
| `WEB_ORIGIN`         | The public HTTPS web origin used in reset links. Loopback HTTP is supported for local development.                                          |

Apply migration `20261209000000_auth_email_challenges` before deploying the API and web changes together. Hosted Supabase migrations require the approved production release workflow. Enable the setting on all API replicas together.

Migration `20261209010000_auth_email_runtime_policies` enables row-level security on both challenge tables and grants challenge access to the database role used by the Express API. The approved release obtains that role from its verified `DATABASE_URL` connection. Supabase client roles have no access to the challenge tables. The release sets the role input inside the migration transaction so both direct PostgreSQL and Supabase session pooler connections can run it. After checking the policies and privileges, it records the checked-in migration through Prisma. Apply it through the database release workflow and deploy the API from the same release commit so its readiness check matches the database's migration history.

Six-digit registration codes expire after 15 minutes and allow up to five attempts per code. A new code replaces the previous one. Reset links expire after 30 minutes and can be used once. Requests for a new code or reset email have a one-minute cooldown per address or account in addition to the API's per-source limits. Successful registration or password recovery records verification of the current email address. Changing the address clears that record. Changing email, password, role, or account lifecycle status invalidates pending reset links.

Existing active clients and workforce accounts can request a reset at the address on their account. Changing that address switches the account to assisted recovery so an editor cannot gain password-reset access by assigning a new address. The recovery page directs clients to support and workforce users to a Superadmin if the link does not arrive. Reset delivery runs asynchronously in the API process, and provider failures are logged without recipient addresses or secrets. A user can request another email after the cooldown if delivery fails or the API restarts during delivery.

The database migration and coordinated API/web rebuild are required before enabling this implementation in a deployed environment. The migration signs existing sessions out. Production requires HTTPS and the intended `WEB_ORIGIN`. The production runtime image does not include migration tooling; migrations run from the source checkout or a dedicated migration job.

Expired session records can be removed by a scheduled database cleanup; their refresh history is deleted automatically. Consumed refresh records must remain while their session is active for reuse detection. Signing-key rotation requires revoking existing sessions as well as replacing the key.

## Known Limits

- Same-origin JavaScript can read `sessionStorage`. The CSP reduces script-injection exposure but does not eliminate token-theft risk.
- Duplicated tabs can inherit the same refresh token. Competing refreshes can trigger reuse detection and require another sign-in.
- A lost successful refresh response can require another sign-in because the consumed token cannot be reused.
- In-memory rate limits are per API process. Multiple replicas need shared or trusted-ingress rate limiting. Clients behind a proxy may share its source address.
- MFA and a separate administrator password-reset endpoint are not included.

## Verification

Results recorded on 2026-10-30:

| Check                                                                          | Result                                                                                                  |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Full offline API suite                                                         | 62 passed                                                                                               |
| Browser API unit tests                                                         | Six passed, covering refresh coordination, failures, sign-out, account switching, and delayed responses |
| Chrome against the production build                                            | 17 authentication and CSP checks passed                                                                 |
| Production build, web/API type checks, lint, formatting, and whitespace checks | Passed                                                                                                  |
| Full frontend unit suite                                                       | 25 passed; one existing Client Management Superadmin access expectation fails and remains unchanged     |

Backend lifecycle tests use the real Express API with offline PGlite fixtures. Browser tests mock API responses. PGlite uses one database connection, so these tests do not reproduce independent PostgreSQL transaction lock contention. Production-specific contention requires isolated PostgreSQL validation.

## Implementation Files

- `apps/api/src/features/auth/auth.jwt.ts`: JWT configuration, signing, and verification.
- `apps/api/src/features/auth/auth.service.ts`: Login, registration, refresh, and password-change behavior.
- `apps/api/src/features/auth/auth.repository.ts`: Session persistence and transactional refresh rotation.
- `apps/api/src/features/auth/auth.middleware.ts`: JWT, session, and account validation.
- `apps/web/src/features/auth/api/auth-api.ts`: Browser storage, automatic refresh, and session version checks.
- `apps/web/src/proxy.ts` and `apps/web/src/lib/content-security-policy.ts`: Existing browser script policy.

## References

- [JWT Best Current Practices (RFC 8725)](https://www.rfc-editor.org/rfc/rfc8725.html)
- [jose documentation](https://github.com/panva/jose/tree/main/docs)
