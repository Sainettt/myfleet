// «Importuj raport GPS» — the km board file import.
//
// The weryfikator uploads the GPS system's one-day «Raport eksploatacji pojazdów»
// (.xlsx). Two endpoints, both multipart with the same `file` part:
//
//   POST /vehicles/daily-km/import/preview → GpsImportPreviewDto
//   POST /vehicles/daily-km/import         → GpsImportResultDto
//                                            (+ text part `overwriteVehicleIds`)
//
// The server is stateless between the two: `import` re-parses
// the file and RE-COMPUTES every decision (match, «km / 0 / nie jeździ»,
// conflicts); from the client it only takes which conflicting MANUAL cells
// may be overwritten. The file is never stored.
//
// Errors are RFC 7807 problems carrying `extensions.code` (one of the
// `GPS_IMPORT_*` codes below); a file over GPS_IMPORT_MAX_BYTES is the
// uploader's plain 413.

import { z } from 'zod';

import { IsoDateSchema, IsoDateTimeSchema, UuidSchema } from './common';
import { VehicleDayStateSchema, VehicleStatusSourceSchema } from './vehicles';

// ─── Upload ──────────────────────────────────────────────

/** Largest accepted report file — 2 MB (a one-day report is ~15 KB). Above it: 413. */
export const GPS_IMPORT_MAX_BYTES = 2 * 1024 * 1024;

/** The multipart file part of both endpoints. Web MUST use this name. */
export const GPS_IMPORT_FILE_FIELD = 'file';

/** The text part of `POST …/import` with the JSON array of vehicle ids («Nadpisz»). */
export const GPS_IMPORT_OVERWRITE_FIELD = 'overwriteVehicleIds';

/** Upper bound of `overwriteVehicleIds` (one per report row; reports have ~200). */
export const GPS_IMPORT_MAX_OVERWRITES = 2_000;

// ─── Error codes (422, `extensions.code`) ────────────────

/** Not a readable .xlsx (not a zip, no workbook, broken / oversized parts). */
export const GPS_IMPORT_NOT_XLSX = 'GPS_IMPORT_NOT_XLSX' as const;
export const GPS_IMPORT_NOT_XLSX_MESSAGE =
  'To nie jest plik .xlsx — wybierz raport GPS zapisany jako Excel.';

/** An .xlsx, but no «Nr rejestracyjny» + «wg GPS [km]» header row, or no «Za okres …» line. */
export const GPS_IMPORT_NOT_REPORT = 'GPS_IMPORT_NOT_REPORT' as const;
export const GPS_IMPORT_NOT_REPORT_MESSAGE =
  'To nie jest raport GPS — brak kolumn „Nr rejestracyjny” i „wg GPS [km]” albo okresu raportu.';

/** «Za okres» spans more than one calendar day. `extensions.from` / `.to` — `YYYY-MM-DD`. */
export const GPS_IMPORT_MULTI_DAY = 'GPS_IMPORT_MULTI_DAY' as const;
export const GPS_IMPORT_MULTI_DAY_MESSAGE =
  'Raport obejmuje więcej niż jeden dzień — wygeneruj w systemie GPS raport za jeden dzień.';

/** The report day is today or later (Europe/Warsaw) — still incomplete. `extensions.date`. */
export const GPS_IMPORT_NOT_PAST = 'GPS_IMPORT_NOT_PAST' as const;
export const GPS_IMPORT_NOT_PAST_MESSAGE =
  'Ten dzień jeszcze się nie skończył — importuj raport za dzień, który już minął.';

/** No data row carries a km value (no rows at all, or only «---»). */
export const GPS_IMPORT_NO_DATA = 'GPS_IMPORT_NO_DATA' as const;
export const GPS_IMPORT_NO_DATA_MESSAGE =
  'Raport nie zawiera danych — w pliku nie ma żadnego ciągnika z przebiegiem.';

/** Every `extensions.code` the two import endpoints answer with (all 422). */
export const GpsImportErrorCodeSchema = z.enum([
  GPS_IMPORT_NOT_XLSX,
  GPS_IMPORT_NOT_REPORT,
  GPS_IMPORT_MULTI_DAY,
  GPS_IMPORT_NOT_PAST,
  GPS_IMPORT_NO_DATA,
]);
export type GpsImportErrorCode = z.infer<typeof GpsImportErrorCodeSchema>;

// ─── Request — POST /vehicles/daily-km/import ────────────

/**
 * Reads the multipart text part: a JSON array string (`'["uuid", …]'`), or
 * already an array (a JSON body in tests). Blank → `[]`. A string that is not
 * JSON is passed through unchanged, so the array schema reports it as a
 * validation issue (400) — the parse failure is never swallowed.
 */
function parseJsonArrayPart(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  if (text === '') return [];
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return value;
  }
}

/**
 * `overwriteVehicleIds` — the vehicles whose conflicting MANUAL cell may be
 * replaced by the report value. Ids that are not a
 * conflict of this import are ignored (a `gps_import` cell is overwritten
 * anyway; an empty / equal cell needs no permission). Duplicates collapse.
 */
export const GpsImportOverwriteIdsSchema = z
  .preprocess(parseJsonArrayPart, z.array(UuidSchema).max(GPS_IMPORT_MAX_OVERWRITES))
  .transform((ids) => [...new Set(ids)]);

/** Text parts of `POST …/import` (the file is the separate `file` part). Strict. */
export const GpsImportBodySchema = z
  .object({ overwriteVehicleIds: GpsImportOverwriteIdsSchema.optional() })
  .strict()
  .transform((b) => ({ overwriteVehicleIds: b.overwriteVehicleIds ?? [] }));
export type GpsImportBody = z.infer<typeof GpsImportBodySchema>;

// ─── Response — preview ──────────────────────────────────

/**
 * Why a report row matched no vehicle:
 *  - `notFound` — no live mounted device with that number and no live
 *    vehicle with that plate;
 *  - `ambiguous` — several live mounted devices, or several live vehicles
 *    with that plate (another carrier's truck may share it);
 *  - `deleted` — the only match is a soft-deleted vehicle.
 */
export const GpsImportUnmatchedReasonSchema = z.enum(['notFound', 'ambiguous', 'deleted']);
export type GpsImportUnmatchedReason = z.infer<typeof GpsImportUnmatchedReasonSchema>;

/**
 * Why a MATCHED row is left alone («Pominięto»):
 *  - `inactive` — the vehicle is switched off (`active = false`; the board
 *    does not show it);
 *  - `duplicate` — several report rows resolve to this one vehicle (e.g. its
 *    device number and its plate): none of them is written, there is no
 *    telling which km is right.
 */
export const GpsImportSkippedReasonSchema = z.enum(['inactive', 'duplicate']);
export type GpsImportSkippedReason = z.infer<typeof GpsImportSkippedReasonSchema>;

/** The matched tractor, enough for `<VehicleLabel>`the carrier. */
export const GpsImportVehicleSchema = z.object({
  id: UuidSchema,
  plateNumber: z.string(),
  sideNumber: z.string().nullable(),
  /** `{ id, name }` — `name` is `carrier.user.name`, as on the km board. */
  carrier: z.object({ id: UuidSchema, name: z.string().nullable() }).nullable(),
});
export type GpsImportVehicle = z.infer<typeof GpsImportVehicleSchema>;

/** A cell value: `drove` + km (`0` allowed, one decimal) or `idle` (km null). */
export const GpsImportCellSchema = z.object({
  state: VehicleDayStateSchema,
  km: z.number().nullable(),
});
export type GpsImportCell = z.infer<typeof GpsImportCellSchema>;

/** The board cell as it is now (`null` on the row = no record that day). */
export const GpsImportCurrentCellSchema = GpsImportCellSchema.extend({
  source: VehicleStatusSourceSchema,
});
export type GpsImportCurrentCell = z.infer<typeof GpsImportCurrentCellSchema>;

/**
 * One matched report row:
 *  - `number` — «Nr rejestracyjny» as in the file (trimmed);
 *  - `matchedByPlate` — matched through the plate fallback, not a device;
 *  - `fileKm` — «wg GPS [km]», one decimal; `null` = «---» (no data);
 *  - `write` — what the import writes (`drove` + km / `idle`); `null` with
 *    `fileKm: null` (nothing is written);
 *  - `current` — the cell now, with its source;
 *  - `unchanged` — `current` already holds exactly `write` («bez zmian»),
 *    nothing is written;
 *  - `conflict` — a MANUAL cell with a different value: written only when
 *    the vehicle id is in `overwriteVehicleIds`;
 *  - `outsideTrip` — km > 0 but the vehicle was not «w wyjeździe» that day: written anyway, flagged.
 * Exactly the rows with `write`, `!unchanged` and (`!conflict` or ticked)
 * are written.
 */
export const GpsImportRowSchema = z.object({
  vehicle: GpsImportVehicleSchema,
  number: z.string(),
  matchedByPlate: z.boolean(),
  fileKm: z.number().nullable(),
  write: GpsImportCellSchema.nullable(),
  current: GpsImportCurrentCellSchema.nullable(),
  unchanged: z.boolean(),
  conflict: z.boolean(),
  outsideTrip: z.boolean(),
});
export type GpsImportRow = z.infer<typeof GpsImportRowSchema>;

/** A row that matched no vehicle («Nie znaleziono»). `km` — from the file, `null` = «---». */
export const GpsImportUnmatchedSchema = z.object({
  number: z.string(),
  km: z.number().nullable(),
  reason: GpsImportUnmatchedReasonSchema,
});
export type GpsImportUnmatched = z.infer<typeof GpsImportUnmatchedSchema>;

/** A matched row that is not imported («Pominięto»). */
export const GpsImportSkippedSchema = z.object({
  vehicle: GpsImportVehicleSchema,
  number: z.string(),
  km: z.number().nullable(),
  reason: GpsImportSkippedReasonSchema,
});
export type GpsImportSkipped = z.infer<typeof GpsImportSkippedSchema>;

/**
 * The seven counters. `km` / `zeroKm` / `idle` / `noData` split
 * the matched `rows` by the file value (their sum = `rows.length`):
 * km > 0 (incl. outside a trip) / 0 on a trip / 0 without a trip / «---».
 * `conflicts` is a subset of them; `notFound` = `unmatched.length`,
 * `skipped` = `skipped.length`.
 */
export const GpsImportSummarySchema = z.object({
  km: z.number().int().nonnegative(),
  zeroKm: z.number().int().nonnegative(),
  idle: z.number().int().nonnegative(),
  noData: z.number().int().nonnegative(),
  notFound: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  conflicts: z.number().int().nonnegative(),
});
export type GpsImportSummary = z.infer<typeof GpsImportSummarySchema>;

/**
 * The last import of the day (a warning, not a refusal): the
 * newest `vehicle.importDailyKm` audit row of that date, else the newest
 * `gps_import` cell of that date. `by` — the importer (`name` falls back to
 * the login), `null` when unknown.
 */
export const GpsImportAlreadyImportedSchema = z.object({
  at: IsoDateTimeSchema,
  by: z.object({ id: UuidSchema, name: z.string().nullable() }).nullable(),
});
export type GpsImportAlreadyImported = z.infer<typeof GpsImportAlreadyImportedSchema>;

/**
 * `POST /vehicles/daily-km/import/preview` — what `import` would do with this
 * file now. `date` — the report day (`YYYY-MM-DD`, from «Za okres»);
 * `fileRows` — data rows in the file (= `rows` + `unmatched` + `skipped`).
 * `rows` keep the file order.
 */
export const GpsImportPreviewSchema = z.object({
  date: IsoDateSchema,
  fileRows: z.number().int().nonnegative(),
  alreadyImported: GpsImportAlreadyImportedSchema.nullable(),
  summary: GpsImportSummarySchema,
  rows: z.array(GpsImportRowSchema),
  unmatched: z.array(GpsImportUnmatchedSchema),
  skipped: z.array(GpsImportSkippedSchema),
});
export type GpsImportPreviewDto = z.infer<typeof GpsImportPreviewSchema>;

// ─── Response — import ───────────────────────────────────

/**
 * `POST /vehicles/daily-km/import` — what was written (one transaction):
 *  - `written` — cells created or overwritten (the toast's «Zapisano N dni»);
 *  - `skipped` — the «Pominięto» rows (disabled vehicle / duplicate), as in
 *    the preview summary;
 *  - `conflictsKept` — conflicting manual cells left as they were (not ticked).
 */
export const GpsImportResultSchema = z.object({
  date: IsoDateSchema,
  written: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  conflictsKept: z.number().int().nonnegative(),
});
export type GpsImportResultDto = z.infer<typeof GpsImportResultSchema>;
