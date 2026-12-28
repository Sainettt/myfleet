'use client';

// TanStack Query mutations of «Importuj raport GPS»:
//
//   • useGpsImportPreview — POST /vehicles/daily-km/import/preview (abortable)
//   • useGpsImport        — POST /vehicles/daily-km/import
//
// Both are mutations (a file upload, not a cacheable read) and both opt out of
// the global error toast: every failure is a box INSIDE the dialog,
// mapped by `gpsImportErrorView`.
//
// After a write the import touches up to ~200 cells of one day, so every view
// that reads daily km or `Vehicle.lastDroveAt` is invalidated in one go —
// `GPS_IMPORT_INVALIDATE_KEYS` below (prefix match).

import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import type {
  GpsImportPreviewDto,
  GpsImportResultDto,
} from '@myfleet/shared';

import { importGpsReport, previewGpsImport } from '@/lib/api/vehicles';
import { SUPPRESS_GLOBAL_ERROR } from '@/lib/query/globalErrors';

import { DYSPOZYTOR_FLEET_KEY } from './useDyspozytorFleet';
import { KONTROLA_KEY } from './useKontrola';
import { MY_FLEET_KEY } from './useMyFleet';
import { PLANISTA_FLEET_KEY } from './usePlanistaFleet';
import { CLAIMS_PREVIEW_KEY } from './useVehicleKm';
import { VEHICLES_KEY } from './useVehicles';

/**
 * What a written import makes stale:
 *  - `['vehicles']` — the km board / read-reports / «Moje ciągniki — przebieg»
 *    and the per-vehicle history (`['vehicles', 'daily-km', …]`: month modal,
 *    wyjazd km calendar) + the vehicle lists with `lastDroveAt`;
 *  - the wniosek live preview (`['claims', 'preview', …]`) — its mileage is
 *    Σ daily km, cached 60 s;
 *  - Kontrola (`['opiekun', 'kontrola', …]`) — km and shortfall per week;
 *  - the fleet panels with `lastDroveAt` (carrier, planista, dyspozytor).
 */
export const GPS_IMPORT_INVALIDATE_KEYS: readonly QueryKey[] = [
  VEHICLES_KEY,
  CLAIMS_PREVIEW_KEY,
  KONTROLA_KEY,
  MY_FLEET_KEY,
  PLANISTA_FLEET_KEY,
  DYSPOZYTOR_FLEET_KEY,
];

/** Marks every view fed by daily km stale (active ones refetch). */
export function invalidateAfterGpsImport(qc: QueryClient): Promise<void> {
  return Promise.all(
    GPS_IMPORT_INVALIDATE_KEYS.map((queryKey) => qc.invalidateQueries({ queryKey })),
  ).then(() => undefined);
}

interface PreviewVars {
  file: File;
  /** Aborted by «Anuluj» / closing the dialog / picking another file. */
  signal: AbortSignal;
}

/** The read-only preview of one GPS report. Nothing is cached or invalidated. */
export function useGpsImportPreview() {
  return useMutation<GpsImportPreviewDto, Error, PreviewVars>({
    mutationFn: ({ file, signal }) => previewGpsImport(file, { signal }),
    meta: SUPPRESS_GLOBAL_ERROR,
  });
}

interface ImportVars {
  file: File;
  /** The ticked conflicts («Nadpisz») — `overwriteRequestIds`. */
  overwriteVehicleIds: readonly string[];
}

/**
 * Writes the report. Invalidates on SETTLE, not only on success: a lost
 * response (network) may still have committed, and a refetch costs nothing.
 */
export function useGpsImport() {
  const qc = useQueryClient();
  return useMutation<GpsImportResultDto, Error, ImportVars>({
    mutationFn: ({ file, overwriteVehicleIds }) =>
      importGpsReport(file, overwriteVehicleIds),
    meta: SUPPRESS_GLOBAL_ERROR,
    onSettled: () => {
      void invalidateAfterGpsImport(qc);
    },
  });
}
