// The staff badges of a vehicle
// without a planista / team: «Brak planisty» in the «Planista» cell, «Brak
// zespołu» in the «Zespół» cell (`VehiclesView`, `VehicleDetailModal` for an
// employee). The rule itself is the shared `vehicleAssignmentGaps` — an
// INACTIVE team is a team (no badge). The planista / dyspozytor tables do not
// use this (rule 4), and the carrier never sees it.

import { vehicleAssignmentGaps, type VehicleAssignmentGap, type VehicleAssignmentLike } from '@myfleet/shared';

export interface StaffAssignmentBadges {
  /** «Brak planisty» in the «Planista» cell. */
  noPlanner: boolean;
  /** «Brak zespołu» in the «Zespół» cell. */
  noTeam: boolean;
  /**
   * The modal's one consequence line (`vehicles.unassigned.warning`) goes
   * under the FIRST missing item only — never under both; `null` = nothing
   * missing.
   */
  consequenceUnder: VehicleAssignmentGap | null;
}

export function staffAssignmentBadges(vehicle: VehicleAssignmentLike): StaffAssignmentBadges {
  const gaps = vehicleAssignmentGaps(vehicle);
  return {
    noPlanner: gaps.includes('planner'),
    noTeam: gaps.includes('team'),
    consequenceUnder: gaps[0] ?? null,
  };
}
