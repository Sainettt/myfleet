import { UserOrIpThrottlerGuard } from './common/throttling/user-or-ip-throttler.guard';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from './modules/auth/guards/permissions.guard';

/**
 * The global guards, registered as `APP_GUARD` in app.module.ts. Order of
 * registration = order of execution; controller `@UseGuards` (ownership guards,
 * `AuthRateLimitGuard`) run after all of them.
 * Pinned by app.guards.spec.ts.
 *
 *  1. `JwtAuthGuard` — 401 without a valid access token (except `@Public`);
 *     puts the `AuthUser` into `req.user`.
 *  2. `UserOrIpThrottlerGuard` — the global rate limit.
 *     After JwtAuthGuard, because it keys on `req.user.sub` (the office shares
 *     one IP); a public route has no user and is counted per IP.
 *  3. `PermissionsGuard`, the authorization gate. Deny by
 *     default: `@Public` passes, `@AuthenticatedOnly(reason)` passes any
 *     session, `@RequirePermission` checks `req.user.permissions` (built by
 *     JwtAccessStrategy, fail closed when missing), a route with none of the
 *     three is 403. The inverse rule (common/authz/endpoint-permissions.spec.ts)
 *     keeps such a route from shipping.
 */
export const GLOBAL_GUARDS = [JwtAuthGuard, UserOrIpThrottlerGuard, PermissionsGuard] as const;
