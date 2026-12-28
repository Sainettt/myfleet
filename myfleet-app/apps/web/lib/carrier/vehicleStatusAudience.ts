// Whose words a tractor's status badge speaks
//  — the text keys of <VehicleStatusBadge> per audience.
//
// `'internal'` (the default everywhere) is today's `vehicleStatus.<status>.*`
// for every status — the internal panels do not change. `'carrier'` — passed
// explicitly by the carrier portal only — differs in two statuses:
//   - `do_usuniecia` → «Stoi od 29+ dni» (`carrier.fleet.idle29.*`): the
//     «Do usunięcia» threshold is the admins' «wycofać» signal, not a carrier
//     word; the badge also turns warning + `CalendarClock` (Y1),
//     which the component decides;
//   - `aktywna` → «Z wyjazdem» with the carrier's own `title`
//     (`carrier.fleet.withTrip.*`): «zgłoszony, załadowany lub w trasie» — the
//     carrier's word for `gotowy` is «Załadowany»; the EN label is
//     "With a trip", never the "On a trip" of the internal EN bundle (that is
//     «W trasie»).
// The other four keep the internal keys.
//
// Pure, framework-free, unit-tested (`vehicleStatusAudience.test.ts`).

import type { VehicleLifecycleStatus } from '@myfleet/shared';

export type VehicleStatusAudience = 'internal' | 'carrier';

/** Full message keys (from the bundle root) of a badge's label and `title`. */
export interface VehicleStatusTextKeys {
  label: string;
  tooltip: string;
}

/** The carrier's own keys — only where the internal word is not his. */
const CARRIER_KEYS: Partial<Record<VehicleLifecycleStatus, VehicleStatusTextKeys>> = {
  aktywna: { label: 'carrier.fleet.withTrip.label', tooltip: 'carrier.fleet.withTrip.tooltip' },
  do_usuniecia: { label: 'carrier.fleet.idle29.badge', tooltip: 'carrier.fleet.idle29.tooltip' },
};

export function vehicleStatusTextKeys(
  status: VehicleLifecycleStatus,
  audience: VehicleStatusAudience = 'internal',
): VehicleStatusTextKeys {
  const carrier = audience === 'carrier' ? CARRIER_KEYS[status] : undefined;
  return (
    carrier ?? {
      label: `vehicleStatus.${status}.badge`,
      tooltip: `vehicleStatus.${status}.tooltip`,
    }
  );
}

/** The statuses of the carrier's fleet legend, in the ramp order. */
export const CARRIER_LEGEND_STATUSES: readonly VehicleLifecycleStatus[] = [
  'aktywna',
  'bez_wyjazdu',
  'stojaca',
  'nieaktywna',
  'do_usuniecia',
  'wylaczona',
];
