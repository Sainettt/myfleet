// Pure side of <OnboardingMissingBadge>: which «Brak:» chips a carrier gets, and when a chip is a button.
// Kept free of React so `onboardingMissing.test.ts` can pin it.

import type { OnboardingDto } from '@myfleet/shared';

/** A fleet entity a carrier may be missing — one chip each. */
export type MissingFleetEntity = 'vehicle' | 'trailer' | 'driver';

/**
 * The missing entities in the fixed chip order (ciągnik → naczepa →
 * kierowca). Empty for a complete carrier — and, defensively, when
 * `isComplete` is false but no single flag is.
 */
export function missingFleetEntities(onboarding: OnboardingDto): MissingFleetEntity[] {
  if (onboarding.isComplete) return [];
  const missing: MissingFleetEntity[] = [];
  if (!onboarding.hasVehicle) missing.push('vehicle');
  if (!onboarding.hasTrailer) missing.push('trailer');
  if (!onboarding.hasDriver) missing.push('driver');
  return missing;
}

/**
 * The chip's click handler in the carrier card, or `undefined` for the
 * static status badge: a button only with `fleet.write` AND a
 * caller that can open the form. The carriers table never passes a handler, so its chips stay static whatever the rights.
 */
export function fleetChipAction(
  canWriteFleet: boolean,
  onAddFleet: ((entity: MissingFleetEntity) => void) | undefined,
): ((entity: MissingFleetEntity) => void) | undefined {
  return canWriteFleet && onAddFleet ? onAddFleet : undefined;
}
