// Permissions catalog — the single source of "who may do what".
//
// A role stays the user TYPE and the key of data scope (which rows a user
// sees: `_scopeFilters`, ownership guards). A permission names one ACTION.
// After track B a role's rights change here, not in `@Roles` on 150 routes,
// in service checks and in `role ===` comparisons in the web.
//
// Runtime-dependency-free on purpose: this module is imported by the api, by
// the web and by the Next.js edge middleware. Only TYPE imports below — no zod
// at runtime (a test asserts it).
//
// The api's `PermissionsGuard` and services read it through
// `AuthUser.permissions`. The contract that it reproduces the
// pre-track-B access exactly is
// `apps/api/src/common/authz/endpoint-permissions.spec.ts` (the generated
// per-route permission fixture against the frozen roles fixture).
// Human-readable descriptions and the table live in
// `./permissions-matrix.ts` (not exported from the barrel).
//
// Per-user overrides (B6): `GRANTABLE_EXTRA`, `DEPENDENT_PERMISSIONS`,
// `effectivePermissionsFor` and `pruneOverrides` at the bottom — the api's
// `common/authz/effective-permissions.ts` is their only runtime consumer for a
// request's set.

import type { Role } from './schemas/auth';
import type { LiderRole } from './schemas/common';

// ─── Catalog ───────────────────────────────────────────────

/**
 * Every permission, `domain.action` (snake_case inside a segment). The order is
 * the display order of the matrix and of {@link permissionsFor}.
 */
export const PERMISSIONS = [
  // wnioski
  'claims.read',
  'claims.submit',
  'claims.verify',
  'claims.verify_pending_authorization',
  'dashboard.read',
  // carriers
  'carriers.read',
  'carriers.read_own',
  'carriers.write',
  'carriers.archive',
  'carriers.delete',
  'carrier_documents.read',
  'carrier_documents.add',
  'carrier_documents.delete',
  'carrier_documents.verify',
  'carrier_documents.edit_expiry',
  // fleet
  'vehicles.read',
  'vehicles.rates.read',
  'vehicles.fuel_card.read',
  'vehicles.planner_transfer.request',
  'vehicles.planner_transfer.decide',
  'vehicles.planner_history.read',
  'drivers.read',
  'trailers.read',
  'fleet.write',
  'fleet.hard_delete',
  'fleet.carrier_fields.write',
  'gps.read',
  'gps.refresh',
  'gps_devices.read',
  'gps_devices.manage',
  'gps_devices.rename',
  // delegations + km
  'delegations.read',
  'delegations.create',
  'delegations.cancel',
  'delegations.mark_ready',
  'delegations.transit',
  'delegations.restore',
  'km.read',
  'km.verify',
  'km.explain',
  // role panels
  'panel.opiekun',
  'panel.planista',
  'panel.dyspozytor',
  'panel.carrier',
  // lookups + integrations
  'lookups.staff',
  'lookups.carriers',
  'integrations.external',
  'live.subscribe',
  'push.subscribe',
  // administration
  'users.manage',
  'teams.manage',
  'trailer_types.manage',
  'limits.manage',
  'audit.read',
  'diagnostics.manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const KNOWN_PERMISSIONS: ReadonlySet<string> = new Set<string>(PERMISSIONS);

/** True for a catalog string — e.g. to ignore unknown stored overrides (B6). */
export function isPermission(value: string): value is Permission {
  return KNOWN_PERMISSIONS.has(value);
}

// ─── Role → permissions ────────────────────────────────────

/**
 * What each role may do by role alone (no leader flag). Keys are in
 * `RoleSchema.options` order (a test pins it); {@link rolesSatisfying} returns
 * roles in this order.
 *
 * `fleet.carrier_fields.write`: admin (any carrier) and przewoznik
 * (his own) — NOT the opiekun. Besides the carrier route it is checked in
 * `POST` / `PATCH /trailers`: a carrier-owned key (the mats) there needs it —
 * admin corrects mats in the trailer form, an opiekun gets 403
 * `CARRIER_OWNED_FIELD_FORBIDDEN`.
 *
 * `admin` is NOT "every permission": today admin cannot file a wniosek or an
 * outing, and has no carrier panel (`claims.submit`, `delegations.create`,
 * `panel.carrier`, `carriers.read_own` — «Moja firma» reads the caller's OWN
 * carrier, which admin has none of), and gets no Web Push (`push.subscribe`) — do not "simplify" it to `PERMISSIONS`. He does file
 * planner-transfer requests (reversed 2026-10-23); R4 in
 * `planner-transfer.rules.ts` keeps him from deciding his own.
 */
export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  admin: [
    'claims.read',
    'claims.verify',
    'claims.verify_pending_authorization',
    'dashboard.read',
    'carriers.read',
    'carriers.write',
    'carriers.archive',
    'carriers.delete',
    'carrier_documents.read',
    'carrier_documents.add',
    'carrier_documents.delete',
    'carrier_documents.verify',
    'carrier_documents.edit_expiry',
    'vehicles.read',
    'vehicles.rates.read',
    'vehicles.fuel_card.read',
    'vehicles.planner_transfer.request',
    'vehicles.planner_transfer.decide',
    'vehicles.planner_history.read',
    'drivers.read',
    'trailers.read',
    'fleet.write',
    'fleet.hard_delete',
    'fleet.carrier_fields.write',
    'gps.read',
    'gps.refresh',
    'gps_devices.read',
    'gps_devices.manage',
    'gps_devices.rename',
    'delegations.read',
    'delegations.cancel',
    'delegations.mark_ready',
    'delegations.transit',
    'delegations.restore',
    'km.read',
    'km.verify',
    'km.explain',
    'panel.opiekun',
    'panel.planista',
    'panel.dyspozytor',
    'lookups.staff',
    'lookups.carriers',
    'integrations.external',
    'live.subscribe',
    'users.manage',
    'teams.manage',
    'trailer_types.manage',
    'limits.manage',
    'audit.read',
    'diagnostics.manage',
  ],
  // `carrier_documents.verify`: the document verification
  // queue of ALL carriers — the only carrier-related right of the role. It
  // reads the files through its own module (`/document-verification`), never
  // through `carrier_documents.read` / `vehicles.read` / … (none of them is his).
  pracownik: [
    'claims.read',
    'claims.verify',
    'dashboard.read',
    'carrier_documents.verify',
    'lookups.carriers',
    'live.subscribe',
  ],
  // No `carrier_documents.edit_expiry`: an
  // opiekun sets a document date only together with a new file (upload / the
  // `<field>ExpiresAt` part of a form), never on an already uploaded one.
  // `carrier_documents.delete` (reverting
  // 2026-11-04 when it was admin-only): an opiekun deletes the company and
  // fleet (vehicle / trailer / driver) documents of the carriers he looks after
  // — both the DELETE routes and `removeAttachmentIds` of
  // PATCH /vehicles|trailers|drivers/:id. Scoped to his own carriers by
  // `@OpiekunOwns` on those routes (another opiekun's carrier → 403). Revocable
  // per user (B6 denial).
  // `gps_devices.read` / `.manage`: the GPS device
  // registry «Urządzenia GPS» — every device, not only those in his carriers'
  // vehicles (myfleet property, no carrier scope). No `gps_devices.rename`: he edits a device's ID and note, never its
  // number — only admin renames.
  // `carriers.archive`: «Archiwizuj» /
  // «Przywróć» of the carriers he looks after (`@OpiekunOwns`); «Usuń trwale»
  // stays `carriers.delete`, admin only.
  opiekun: [
    'carriers.read',
    'carriers.write',
    'carriers.archive',
    'carrier_documents.read',
    'carrier_documents.add',
    'carrier_documents.delete',
    'vehicles.read',
    'vehicles.rates.read',
    'vehicles.fuel_card.read',
    'vehicles.planner_transfer.request',
    'vehicles.planner_history.read',
    'drivers.read',
    'trailers.read',
    'fleet.write',
    'gps.read',
    'gps_devices.read',
    'gps_devices.manage',
    'delegations.read',
    'km.read',
    'panel.opiekun',
    'lookups.staff',
    'lookups.carriers',
    'integrations.external',
    'live.subscribe',
  ],
  // `km.explain`: the explanation of a day below the
  // km threshold on the km-board — on his OWN vehicles, and as a lider on his
  // planistów' vehicles (service scope, not a `LIDER_PERMISSIONS` entry: the
  // right is the same, only the vehicle set widens).
  planista: [
    'vehicles.read',
    'vehicles.rates.read',
    'vehicles.planner_transfer.request',
    'vehicles.planner_history.read',
    'gps.read',
    'delegations.read',
    'km.read',
    'km.explain',
    'panel.planista',
    'live.subscribe',
  ],
  dyspozytor: [
    'vehicles.read',
    'gps.read',
    'delegations.read',
    'km.read',
    'panel.dyspozytor',
    'live.subscribe',
  ],
  // `fleet.carrier_fields.write`: the
  // carrier fills in the «carrier-owned» fields of his OWN fleet — today the
  // trailer mats (`CARRIER_OWNED_FIELDS`), through
  // PATCH /carriers/:id/trailers/:trailerId/carrier-fields, scoped by
  // `@CarrierOwns`. A role right of every przewoznik, never a
  // per-user grant; his only write into fleet DATA — `fleet.write` stays
  // staff-only.
  // `carriers.read_own`: «Moja firma» —
  // `GET /carriers/me`, the caller's OWN carrier (session-scoped, no id in the
  // path). A role right of the przewoznik only, never a per-user grant.
  przewoznik: [
    'claims.read',
    'claims.submit',
    'carriers.read_own',
    'vehicles.read',
    'vehicles.rates.read',
    'vehicles.fuel_card.read',
    'drivers.read',
    'trailers.read',
    'fleet.carrier_fields.write',
    'gps.read',
    'delegations.read',
    'delegations.create',
    'delegations.cancel',
    'km.read',
    'panel.carrier',
  ],
  // `vehicles.rates.read`: eksport and weryfikator see the «Stawki» block of the
  // delegation modal (server scrub hides it from dyspozytor only). They cannot open a vehicle card, so the vehicle-side scrub never
  // sees them.
  // `push.subscribe`: the only two roles that get
  // Web Push — eksport on a new `zgloszony` wyjazd, weryfikator on `gotowy`.
  eksport: [
    'vehicles.rates.read',
    'delegations.read',
    'delegations.mark_ready',
    'km.read',
    'live.subscribe',
    'push.subscribe',
  ],
  weryfikator: [
    'vehicles.rates.read',
    'delegations.read',
    'delegations.transit',
    'km.read',
    'km.verify',
    'live.subscribe',
    'push.subscribe',
  ],
} satisfies Record<Role, readonly Permission[]>;

/**
 * What the leader flag (`User.lider`) adds on top of the base role.
 * Leader only ADDS (a test pins `permissionsFor(r, true) ⊇ permissionsFor(r, false)`);
 * leader scope, if ever needed, lives inside the base role's scope branch.
 *
 * `planista` → deciding planner transfers. The service still checks
 * that the decider is the lider of THIS transfer's `fromPlanner` and neither
 * its author nor its target (`planner-transfer.rules.ts`).
 */
export const LIDER_PERMISSIONS: Readonly<Partial<Record<LiderRole, readonly Permission[]>>> = {
  planista: ['vehicles.planner_transfer.decide'],
} satisfies Partial<Record<LiderRole, readonly Permission[]>>;

// Widened view so a plain `Role` can index it (non-leader roles have no entry).
const LIDER_EXTRAS: Readonly<Partial<Record<Role, readonly Permission[]>>> = LIDER_PERMISSIONS;

function isRoleKey(value: string): value is Role {
  return Object.prototype.hasOwnProperty.call(ROLE_PERMISSIONS, value);
}

/** Every role, in `ROLE_PERMISSIONS` key order (= `RoleSchema.options`). */
const ROLE_ORDER: readonly Role[] = Object.keys(ROLE_PERMISSIONS).filter(isRoleKey);

// ─── Queries ───────────────────────────────────────────────

const effectiveCache = new Map<string, readonly Permission[]>();

/**
 * The permissions of `(role, lider)`: `ROLE_PERMISSIONS[role] ∪
 * (lider ? LIDER_PERMISSIONS[role] : [])`, deduplicated, in catalog order.
 *
 * Fails closed: a string that is not a role (e.g. an unverified JWT claim on
 * the edge) yields no permissions.
 */
export function permissionsFor(role: Role, lider = false): readonly Permission[] {
  const key = `${role}\u0000${lider ? '1' : '0'}`;
  const cached = effectiveCache.get(key);
  if (cached) return cached;
  if (!isRoleKey(role)) return [];

  const granted = new Set<Permission>(ROLE_PERMISSIONS[role]);
  if (lider) {
    for (const p of LIDER_EXTRAS[role] ?? []) granted.add(p);
  }
  const ordered = PERMISSIONS.filter((p) => granted.has(p));
  effectiveCache.set(key, ordered);
  return ordered;
}

/** True when `(role, lider)` holds `permission`. */
export function hasPermission(role: Role, permission: Permission, lider = false): boolean {
  return permissionsFor(role, lider).includes(permission);
}

/** Any-of: true when `(role, lider)` holds at least one of `permissions`. */
export function hasAnyPermission(
  role: Role,
  permissions: readonly Permission[],
  lider = false,
): boolean {
  const granted = permissionsFor(role, lider);
  return permissions.some((p) => granted.includes(p));
}

export interface RolesSatisfyingOptions {
  /**
   * Count a role when its LEADER variant satisfies the requirement. This is
   * how the catalog is compared with the pre-track-B role sets (the api's
   * `endpoint-roles` fixture), which could not express the flag: admin and
   * planista on the planner-transfer decide routes ⇔
   * `vehicles.planner_transfer.decide`, held by admin and by a planista only
   * through `LIDER_PERMISSIONS`.
   */
  lider?: boolean;
}

/**
 * The roles admitted by an any-of requirement — what a route guarded by
 * `@RequirePermission(...required)` lets through, in role order. An empty
 * requirement admits nobody. Used by the B1/B2 equivalence specs against the
 * `endpoint-roles` snapshot.
 */
export function rolesSatisfying(
  required: readonly Permission[],
  options: RolesSatisfyingOptions = {},
): Role[] {
  const lider = options.lider ?? false;
  return ROLE_ORDER.filter((role) => hasAnyPermission(role, required, lider));
}

// ─── Per-user overrides ────────────────────
//
// `User.extraPermissions` grants rights ON TOP of the role, `User.
// deniedPermissions` removes rights FROM the role's base set. Both are text[]
// columns without a DB check against the catalog (it changes without a
// migration), so validity is enforced here twice: the api refuses a write that
// does not fit (422), and {@link effectivePermissionsFor} filters the stored
// values again on read — a write path that missed a prune can never widen
// access.

/**
 * Which rights may be granted ON TOP of a role (`User.extraPermissions`). A
 * role without an entry may be granted nothing.
 *
 * Every entry must be a right whose data scope the role ALREADY has — a
 * capability without a scope branch either shows empty screens or, worse,
 * falls into "sees everything". Example of a refusal: `planista` +
 * `claims.verify` (no planista branch in the wnioski scope).
 *
 * przewoznik → `carrier_documents.read` / `.add` (first real case): the documents of the carrier's OWN company, scoped by
 * `CarrierOwnershipGuard` (`@CarrierOwns('id','param','carrierId')`) on the
 * five carrier-document routes. Never `.delete` (a test pins it).
 *
 * `carrier_documents.verify` is granted to nobody per user: its scope is "all carriers", so it stays a role right of pracownik and
 * admin only (a test pins it).
 *
 * `carrier_documents.edit_expiry` is likewise granted to nobody per user:
 * changing the date of an ALREADY uploaded document is an admin-only role
 * right (a test pins it). Setting the date at upload stays with `.add` /
 * `fleet.write` / `carriers.write`.
 *
 * `carrier_documents.delete` is granted to nobody per user either: deleting a
 * carrier or fleet document is a role right of admin and the carrier's opiekun
 * (reverting 2026-11-04 when it was admin-only;
 * the opiekun is scoped to his own carriers by `@OpiekunOwns`). przewoznik
 * never gets it, by role or per user (a test pins it). An opiekun's stored
 * denial of it takes effect again — the right is revocable per user (B6).
 *
 * `km.explain` is granted to nobody per user either: its scope is resource-level — the vehicle's current planista,
 * that planista's lider, or an admin (`VehicleDailyKmService`, `// scope:`) —
 * so on any other role it would have no scope branch. A test
 * pins it.
 *
 * `gps_devices.read` / `gps_devices.manage` are granted to nobody per user
 * either: the registry is an opiekun / admin tool
 * whose writes touch any vehicle (mount / unmount change which device a
 * vehicle carries) — a role right only (a test pins it). The same holds for
 * `gps_devices.rename`: changing a device's
 * NUMBER is an admin-only role right on top of `.manage` (a test pins it).
 *
 * `fleet.carrier_fields.write` is granted to nobody per user either: every przewoznik holds it by role, and an opiekun must not
 * write the carrier's fields (a test pins it).
 *
 * `delegations.restore` is granted to nobody per user either: «Przywróć» of an auto-cancelled wyjazd is an admin-only role
 * right (a test pins it).
 *
 * `carriers.archive` is granted to nobody per user either:
 * «Archiwizuj» / «Przywróć» of a carrier is a role right of admin and the
 * carrier's opiekun (`@OpiekunOwns`), revocable per user like any staff right
 * (a test pins it).
 *
 * `live.subscribe` (the SSE stream `GET /live/stream`)
 * is a role right of the seven staff roles and is never granted per user: a
 * przewoznik gets no live updates, neither by role nor through this map (a
 * test pins both). Like any staff right it can be revoked per user (B6).
 *
 * `carriers.read_own` (`GET /carriers/me`)
 * is a role right of the przewoznik only and is never granted per user: the
 * route reads the caller's OWN carrier, which no other role has (a test pins
 * it). It can be revoked per user (B6) like any role right.
 *
 * `push.subscribe` (Web Push, `/push/*`) is a
 * role right of eksport and weryfikator only and is never granted per user:
 * the push events go to exactly those two roles, so on any other role the
 * right would have nothing to deliver (a test pins both). It can be revoked
 * per user (B6) — the sender re-checks the effective right of every recipient
 * at send time.
 */
export const GRANTABLE_EXTRA: Readonly<Partial<Record<Role, readonly Permission[]>>> = {
  przewoznik: ['carrier_documents.read', 'carrier_documents.add'],
} satisfies Partial<Record<Role, readonly Permission[]>>;

/**
 * right → the rights it is useless without. For the UI only: revoking a right
 * someone else in this map depends on makes the admin form warn and offer to
 * revoke the dependants too. The api does not enforce it — a user left with
 * `claims.verify` but without `claims.read` simply gets 403 on the list.
 *
 * Not an invariant of the role matrix: eksport and weryfikator hold
 * `vehicles.rates.read` without `vehicles.read` (they read rates in the
 * delegation modal only, never on a vehicle card).
 */
export const DEPENDENT_PERMISSIONS: Readonly<Partial<Record<Permission, readonly Permission[]>>> = {
  'claims.verify': ['claims.read'],
  'claims.verify_pending_authorization': ['claims.verify'],
  'claims.submit': ['claims.read'],
  'carrier_documents.add': ['carrier_documents.read'],
  'carrier_documents.delete': ['carrier_documents.read'],
  'carrier_documents.edit_expiry': ['carrier_documents.read'],
  'vehicles.rates.read': ['vehicles.read'],
  'vehicles.fuel_card.read': ['vehicles.read'],
  'vehicles.planner_transfer.request': ['vehicles.read'],
  'vehicles.planner_transfer.decide': ['vehicles.read'],
  'vehicles.planner_history.read': ['vehicles.read'],
  'fleet.carrier_fields.write': ['trailers.read'],
  'gps.refresh': ['gps.read'],
  'gps_devices.manage': ['gps_devices.read'],
  'gps_devices.rename': ['gps_devices.manage'],
  'km.verify': ['km.read'],
  'km.explain': ['km.read'],
  'delegations.create': ['delegations.read'],
  'delegations.cancel': ['delegations.read'],
  'delegations.mark_ready': ['delegations.read'],
  'delegations.transit': ['delegations.read'],
  'delegations.restore': ['delegations.read'],
} satisfies Partial<Record<Permission, readonly Permission[]>>;

const NONE: readonly Permission[] = [];

/** `GRANTABLE_EXTRA[role]` in catalog order; `[]` for a role without an entry or a non-role. */
export function grantableExtraFor(role: Role): readonly Permission[] {
  if (!isRoleKey(role)) return NONE;
  const grantable = new Set<Permission>(GRANTABLE_EXTRA[role] ?? NONE);
  return PERMISSIONS.filter((p) => grantable.has(p));
}

/**
 * What may be put into `User.deniedPermissions` for `(role, lider)`: the base
 * set — except for `admin`, who can never be denied anything (
 * the api answers 422 `USER_ADMIN_CANNOT_BE_DENIED`).
 */
export function revocablePermissionsFor(role: Role, lider = false): readonly Permission[] {
  return role === 'admin' ? NONE : permissionsFor(role, lider);
}

/**
 * The rights that depend on `permission` (directly or through a chain) in
 * {@link DEPENDENT_PERMISSIONS}, in catalog order — what the admin form offers
 * to revoke together with it.
 */
export function permissionsDependingOn(permission: Permission): Permission[] {
  const found = new Set<Permission>();
  const queue: Permission[] = [permission];
  while (queue.length > 0) {
    const current = queue.shift() as Permission;
    for (const candidate of PERMISSIONS) {
      if (found.has(candidate) || candidate === permission) continue;
      if ((DEPENDENT_PERMISSIONS[candidate] ?? NONE).includes(current)) {
        found.add(candidate);
        queue.push(candidate);
      }
    }
  }
  return PERMISSIONS.filter((p) => found.has(p));
}

/**
 * The effective rights of one user, in catalog order:
 *
 *   (permissionsFor(role, lider) ∪ (extra ∩ GRANTABLE_EXTRA[role])) − denied
 *
 * Denial wins. Both lists are the STORED values (`string[]`): an entry outside
 * the catalog matches nothing, an extra outside `GRANTABLE_EXTRA[role]` is
 * ignored, a denial outside the base set has nothing to remove. On every row a
 * write path can produce (extra ⊆ grantable, denied ⊆ base, and the two sets
 * are disjoint — a test pins it) this equals `… − (denied ∩ base)`; on a row
 * that missed a prune, a right listed in BOTH lists stays denied.
 *
 * Fails closed like {@link permissionsFor}: a non-role gets nothing, extras
 * included.
 */
export function effectivePermissionsFor(
  role: Role,
  lider: boolean,
  extra: readonly string[],
  denied: readonly string[],
): Permission[] {
  const granted = new Set<string>(permissionsFor(role, lider));
  const grantable = new Set<string>(grantableExtraFor(role));
  for (const p of extra) if (grantable.has(p)) granted.add(p);
  for (const p of denied) granted.delete(p);
  return PERMISSIONS.filter((p) => granted.has(p));
}

/** What {@link pruneOverrides} keeps and what it drops. */
export interface PrunedOverrides {
  /** The extras that still fit `(role)`, deduplicated, in catalog order. */
  extra: Permission[];
  /** The denials that still fit `(role, lider)`, deduplicated, in catalog order. */
  denied: Permission[];
  /** Distinct stored entries dropped — unknown strings included — in input order. */
  removed: { extra: string[]; denied: string[] };
}

/**
 * Drops the overrides a `(role, lider)` no longer admits: extras outside
 * `GRANTABLE_EXTRA[role]`, denials outside {@link revocablePermissionsFor}
 * (every denial on `admin`), anything outside the catalog, and an extra that
 * is denied as well (denial wins, so it never took effect). Applied by the api
 * whenever `role` or `lider` changes, in
 * the same UPDATE.
 *
 * Never changes what the row grants under `(role, lider)`: for every role but
 * `admin`, `effectivePermissionsFor` of the result equals that of the input (a
 * test pins it); on `admin` it only drops denials.
 */
export function pruneOverrides(
  role: Role,
  lider: boolean,
  extra: readonly string[],
  denied: readonly string[],
): PrunedOverrides {
  const deniedInput = new Set<string>(denied);
  const keepExtra = splitByAllowed(
    extra,
    grantableExtraFor(role).filter((p) => !deniedInput.has(p)),
  );
  const keepDenied = splitByAllowed(denied, revocablePermissionsFor(role, lider));
  return {
    extra: keepExtra.kept,
    denied: keepDenied.kept,
    removed: { extra: keepExtra.dropped, denied: keepDenied.dropped },
  };
}

function splitByAllowed(
  values: readonly string[],
  allowed: readonly Permission[],
): { kept: Permission[]; dropped: string[] } {
  const allowedSet = new Set<string>(allowed);
  const present = new Set<string>();
  const dropped: string[] = [];
  for (const value of values) {
    if (allowedSet.has(value)) {
      present.add(value);
    } else if (!dropped.includes(value)) {
      dropped.push(value);
    }
  }
  return { kept: PERMISSIONS.filter((p) => present.has(p)), dropped };
}
