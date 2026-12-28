// Root query key of the planner-transfer lists. Kept in its own
// dependency-free module so `useVehicles` can invalidate it (a vehicle
// deactivation / deletion cancels the vehicle's pending request server-side)
// without an import cycle with `usePlannerTransfers`.
export const PLANNER_TRANSFERS_KEY = ['plannerTransfers'] as const;
