// Pure rules of the km-board's low-km layer.
//
// Kept pure (like `planner-transfer.rules.ts`) so the decision matrix is tested
// without a database, and shared by the mutation (403) and the board DTO's
// `canExplain` flag so the UI and the server can never disagree.

import type { AuditTargetType } from '@myfleet/shared';

import { can } from '../../common/authz/can';
import type { AuthUser } from '../auth/decorators/current-user.decorator';
import type { VehiclePlannerLink } from './vehicles.repository';

/**
 * Audit identity of `PUT /vehicles/:id/daily-km/:date/explanation`: target key = `<vehicleId>:<YYYY-MM-DD>` (the cell).
 */
export const DAILY_KM_EXPLAIN_AUDIT = {
  action: 'vehicle.explainDailyKm',
  targetType: 'VehicleDailyKm' satisfies AuditTargetType,
} as const;

/**
 * May `viewer` write the explanation of this vehicle's days?
 *  - admin — any vehicle;
 *  - planista — the vehicle's CURRENT planista (`Vehicle.plannerId`) only. A
 *    lider is no exception (revised 2026-11-17: a lider sees and explains
 *    only his own vehicles' km — before, let him explain his
 *    planistów' days too);
 *  - anyone else — no.
 * Scope only: the route's `@RequirePermission('km.explain')` decides who
 * reaches the handler at all.
 */
export function mayExplainDailyKm(
  viewer: Pick<AuthUser, 'sub' | 'role'>,
  vehicle: VehiclePlannerLink,
): boolean {
  // scope: the vehicles whose days a caller may explain — admin all; planista
  // Vehicle.plannerId = sub; keyed on role, not on `permissions`.
  if (viewer.role === 'admin') return true;
  if (viewer.role !== 'planista') return false;
  return vehicle.plannerId !== null && vehicle.plannerId === viewer.sub;
}

/**
 * The board / history row flag `canExplain`: the capability (`km.explain`,
 * which a per-user denial can remove) AND the scope above.
 */
export function canExplainDailyKm(
  viewer: Pick<AuthUser, 'sub' | 'role' | 'permissions'>,
  vehicle: VehiclePlannerLink,
): boolean {
  return can(viewer, 'km.explain') && mayExplainDailyKm(viewer, vehicle);
}

/**
 * Who reads the low-km classification. A CARRIER never sees it — `lowKm` is
 * always `false`, `explanation` always `null`, no threshold («na
 * własnej tablicy przewoźnika podświetlenia nie ma — to wewnętrzna
 * klasyfikacja winy»). Everyone else who reaches a km read is myfleet staff.
 */
export type DailyKmAudience = 'internal' | 'carrier';

export function dailyKmAudience(viewer: Pick<AuthUser, 'role'>): DailyKmAudience {
  // scope: the carrier is the external party of the blame classification —
  // keyed on role like the rest of the km-report scope.
  return viewer.role === 'przewoznik' ? 'carrier' : 'internal';
}
