# Roles are enforced; user management and the AI Provider setting are Admin-only

Supersedes [0001](0001-ai-provider-setting-open-to-any-user.md).

Users are invited by an Admin and never register themselves, so access to the app is decided by who is invited and with which Role. That made role enforcement worth building: a `RolesGuard` with a `@Roles()` decorator now runs after the JWT guard. The guard reads the Role from the User the JWT strategy loads from the database on every request, not from the token, so a demotion or deactivation takes effect immediately instead of when the token expires.

The AI Provider setting, which changes behavior for everyone, is now Admin-only, closing the gap ADR 0001 accepted. Requests authenticated only by the ingest API key have no User and are refused on any `@Roles()` route.

Considered and rejected: trusting the `role` claim in the JWT (stale for up to the token lifetime), and keeping roles as data only with nothing enforced (an Admin role that grants nothing).
