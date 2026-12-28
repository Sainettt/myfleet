// Pure rules of the «Importuj raport GPS» dialog:
// the client-side file checks, the api error → message mapping, the preview →
// view-model (row order, filters, «Nadpisz» ticks, the footer count) and the
// week the board jumps to afterwards. Framework-free (no React, no
// next-intl — the component translates the keys returned here) so every rule
// is unit-tested in node (`gpsImport.test.ts`).
//
// The server decides everything that is written: this
// module only READS the preview — which rows the server will write, given the
// conflicts the weryfikator ticked — and never re-derives «km / 0 / nie
// jeździ» itself.

import {
  GPS_IMPORT_MAX_BYTES,
  GPS_IMPORT_MULTI_DAY,
  GPS_IMPORT_NO_DATA,
  GPS_IMPORT_NOT_REPORT,
  GPS_IMPORT_NOT_PAST,
  GPS_IMPORT_NOT_XLSX,
  type GpsImportRow,
} from '@myfleet/shared';

import { ApiResponseError } from '@/lib/api/client';
import { problemCode, problemExtensions } from '@/lib/api/problemCode';
import { formatDayMonthYear, isoWeekParam, mondayOf } from '@/lib/format/week';

// ── File checks before any request ────────────

/** Why a picked file is refused before upload. */
export type GpsImportFileProblem = 'notXlsx' | 'tooLarge';

/** The `accept` of the file input: the extension plus the xlsx MIME type. */
export const GPS_IMPORT_ACCEPT =
  '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * `null` — the file may go to the preview. By EXTENSION, not MIME: browsers
 * report an empty or `application/octet-stream` type for .xlsx on some
 * systems, and the server checks the content anyway (`GPS_IMPORT_NOT_XLSX`).
 * The type is checked first — a 5 MB PDF is «not .xlsx», not «too large».
 */
export function checkGpsImportFile(
  file: Pick<File, 'name' | 'size'>,
): GpsImportFileProblem | null {
  if (!/\.xlsx$/i.test(file.name.trim())) return 'notXlsx';
  if (file.size > GPS_IMPORT_MAX_BYTES) return 'tooLarge';
  return null;
}

const PL_SIZE = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 });

/** «512 B» / «48 KB» / «1,2 MB» — the file line of the dialog. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${PL_SIZE.format(kb / 1024)} MB`;
}

// ── Errors ────────────────────────────────────────────────────

export type GpsImportErrorKind =
  | 'notXlsx'
  | 'tooLarge'
  | 'notReport'
  | 'multiDay'
  | 'notPast'
  | 'noData'
  | 'readFailed'
  | 'saveFailed';

/**
 * One error box: a bold title + a «what to do» line. Keys are relative to the
 * `weryfikator.km.import` namespace; `values` are already formatted strings.
 */
export interface GpsImportErrorView {
  kind: GpsImportErrorKind;
  titleKey: string;
  bodyKey: string;
  values: Record<string, string>;
}

function errorView(
  kind: GpsImportErrorKind,
  values: Record<string, string> = {},
  bodyKey = `error.${kind}.body`,
): GpsImportErrorView {
  return { kind, titleKey: `error.${kind}.title`, bodyKey, values };
}

/** The box of a file refused on the client (no request was made). */
export function fileProblemView(problem: GpsImportFileProblem): GpsImportErrorView {
  return errorView(problem);
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function isoDay(value: unknown): string | null {
  return typeof value === 'string' && ISO_DAY.test(value) ? value : null;
}

/** `fetch` aborted by «Anuluj» / closing the dialog — not a failure. */
export function isAbortError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    (err as { name?: unknown }).name === 'AbortError'
  );
}

/**
 * The box for a failed `preview` / `import` request. By status and the stable
 * `extensions.code` (never the human `detail`):
 *  - 413 — the uploader's size limit → «Plik jest za duży»;
 *  - 422 `GPS_IMPORT_*` → its own text; `MULTI_DAY` with `from` / `to`
 *    names the period (without them — `multiDayNoDates`), `NOT_PAST` the day;
 *  - anything else (network, 5xx, 400, 403, an unknown 422) → «Nie udało się
 *    odczytać raportu» for the preview, «Nie udało się zapisać importu» for the
 *    write (one transaction — nothing was saved).
 * `null` for an aborted request: the dialog is closing or a new file replaced it.
 */
export function gpsImportErrorView(
  err: unknown,
  phase: 'preview' | 'save',
): GpsImportErrorView | null {
  if (isAbortError(err)) return null;
  const fallback = errorView(phase === 'preview' ? 'readFailed' : 'saveFailed');
  if (!(err instanceof ApiResponseError)) return fallback;
  if (err.status === 413) return errorView('tooLarge');
  if (err.status !== 422) return fallback;

  const extensions = problemExtensions(err) ?? {};
  switch (problemCode(err)) {
    case GPS_IMPORT_NOT_XLSX:
      return errorView('notXlsx');
    case GPS_IMPORT_NOT_REPORT:
      return errorView('notReport');
    case GPS_IMPORT_MULTI_DAY: {
      const from = isoDay(extensions.from);
      const to = isoDay(extensions.to);
      return from && to
        ? errorView('multiDay', {
            from: formatDayMonthYear(from),
            to: formatDayMonthYear(to),
          })
        : errorView('multiDay', {}, 'error.multiDayNoDates');
    }
    case GPS_IMPORT_NOT_PAST: {
      const date = isoDay(extensions.date);
      return errorView('notPast', { date: date ? formatDayMonthYear(date) : '—' });
    }
    case GPS_IMPORT_NO_DATA:
      return errorView('noData');
    default:
      return fallback;
  }
}

/** The write's box — never `null` (the write is not abortable). */
export function gpsImportSaveErrorView(err: unknown): GpsImportErrorView {
  return gpsImportErrorView(err, 'save') ?? errorView('saveFailed');
}

// ── Preview → view-model (the spec states 3.4–3.6, footer) ─────────────────────

/** The segmented control above the table. */
export const GPS_IMPORT_FILTERS = ['all', 'conflicts', 'outsideTrip'] as const;
/**
 * Summary tiles that filter the table — keys of
 * `GpsImportSummary`. «Konflikty» is the same filter as the segment.
 */
export const GPS_IMPORT_TILE_FILTERS = ['km', 'zeroKm', 'idle', 'noData', 'conflicts'] as const;
export type GpsImportFilter =
  | (typeof GPS_IMPORT_FILTERS)[number]
  | (typeof GPS_IMPORT_TILE_FILTERS)[number];
/** Summary tiles that are lists under the table, not rows of it — a click scrolls there. */
export type GpsImportListTile = 'notFound' | 'skipped';

/** A stable React key — one file row per (vehicle, file number). */
export function importRowKey(row: Pick<GpsImportRow, 'vehicle' | 'number'>): string {
  return `${row.vehicle.id}:${row.number}`;
}

const plateCollator = new Intl.Collator('pl', { sensitivity: 'base' });

function rowRank(row: GpsImportRow): number {
  if (row.conflict) return 0;
  if (row.outsideTrip) return 1;
  return 2;
}

/**
 * Conflicts first (they need a decision), then «jeździ poza
 * wyjazdem» (worth a look), then the rest; inside each group by plate
 * (sorting keys stay the plate), then the file number. Stable; the
 * input (file order) is not mutated.
 */
export function sortImportRows(rows: readonly GpsImportRow[]): GpsImportRow[] {
  return [...rows].sort(
    (a, b) =>
      rowRank(a) - rowRank(b) ||
      plateCollator.compare(a.vehicle.plateNumber, b.vehicle.plateNumber) ||
      plateCollator.compare(a.number, b.number),
  );
}

/**
 * Does `row` belong to `filter`? The four value tiles split the rows by the
 * file value exactly like the server's `summary` (`summarizeImport`): no
 * write («---») → `noData`; `idle`; `drove` with km > 0 → `km`, else `zeroKm`.
 */
export function rowMatchesFilter(row: GpsImportRow, filter: GpsImportFilter): boolean {
  switch (filter) {
    case 'conflicts':
      return row.conflict;
    case 'outsideTrip':
      return row.outsideTrip;
    case 'noData':
      return row.write == null;
    case 'idle':
      return row.write?.state === 'idle';
    case 'km':
      return row.write?.state === 'drove' && (row.write.km ?? 0) > 0;
    case 'zeroKm':
      return row.write?.state === 'drove' && (row.write.km ?? 0) === 0;
    default:
      return true;
  }
}

/** The filter's rows (order kept). */
export function filterImportRows(
  rows: readonly GpsImportRow[],
  filter: GpsImportFilter,
): GpsImportRow[] {
  return rows.filter((r) => rowMatchesFilter(r, filter));
}

const ALL_FILTERS: readonly GpsImportFilter[] = [
  ...GPS_IMPORT_FILTERS,
  ...GPS_IMPORT_TILE_FILTERS.filter((f) => f !== 'conflicts'),
];

/** Rows per filter — «Wszystkie (n)» = the matched rows; a filter at 0 is disabled. */
export function importFilterCounts(
  rows: readonly GpsImportRow[],
): Record<GpsImportFilter, number> {
  return Object.fromEntries(
    ALL_FILTERS.map((f) => [f, rows.filter((r) => rowMatchesFilter(r, f)).length]),
  ) as Record<GpsImportFilter, number>;
}

/** A click on a value tile: its filter, or back to «Wszystkie» when it is already on. */
export function toggleTileFilter(
  current: GpsImportFilter,
  tile: GpsImportFilter,
): GpsImportFilter {
  return current === tile ? 'all' : tile;
}

/** Vehicle ids of the conflicting rows («Nadpisz» candidates), row order. */
export function conflictVehicleIds(rows: readonly GpsImportRow[]): string[] {
  return rows.filter((r) => r.conflict).map((r) => r.vehicle.id);
}

/**
 * The server writes exactly the rows with a `write`, not `unchanged`, and not
 * a conflict — unless the conflict is ticked (GpsImportRowSchema).
 */
export function rowIsWritten(
  row: GpsImportRow,
  overwrite: ReadonlySet<string>,
): boolean {
  if (row.write == null || row.unchanged) return false;
  return !row.conflict || overwrite.has(row.vehicle.id);
}

/** The live «Zostanie zapisanych N dni» of the footer. */
export function willWriteCount(
  rows: readonly GpsImportRow[],
  overwrite: ReadonlySet<string>,
): number {
  return rows.filter((r) => rowIsWritten(r, overwrite)).length;
}

/**
 * `overwriteVehicleIds` of `POST …/import` — the ticked ids that ARE conflicts
 * of this preview (a stale tick never travels), each once, row order.
 */
export function overwriteRequestIds(
  rows: readonly GpsImportRow[],
  overwrite: ReadonlySet<string>,
): string[] {
  return [...new Set(conflictVehicleIds(rows).filter((id) => overwrite.has(id)))];
}

export type TickAllState = 'none' | 'some' | 'all';

/** The tri-state «Nadpisz wszystkie konflikty» header checkbox. */
export function tickAllState(
  conflictIds: readonly string[],
  overwrite: ReadonlySet<string>,
): TickAllState {
  const ticked = conflictIds.filter((id) => overwrite.has(id)).length;
  if (ticked === 0) return 'none';
  return ticked === conflictIds.length ? 'all' : 'some';
}

/** Header click: all ticked → none; otherwise (none / some) → all. */
export function toggleAllConflicts(
  conflictIds: readonly string[],
  overwrite: ReadonlySet<string>,
): Set<string> {
  return tickAllState(conflictIds, overwrite) === 'all'
    ? new Set()
    : new Set(conflictIds);
}

/** One row's «Nadpisz» checkbox. */
export function toggleOverwrite(
  overwrite: ReadonlySet<string>,
  vehicleId: string,
  checked: boolean,
): Set<string> {
  const next = new Set(overwrite);
  if (checked) next.add(vehicleId);
  else next.delete(vehicleId);
  return next;
}

/**
 * The footer line: «Zostanie zapisanych N dni», or «Nic do zapisania —
 * tablica ma już te wartości» when nothing would be written AND no conflict
 * waits for a tick (every row unchanged / no data / no matched row). With
 * unticked conflicts the count (0) stays — ticking one changes it.
 */
export type ImportFooterView = { kind: 'willWrite'; n: number } | { kind: 'nothing' };

export function importFooterView(
  rows: readonly GpsImportRow[],
  overwrite: ReadonlySet<string>,
): ImportFooterView {
  const n = willWriteCount(rows, overwrite);
  if (n === 0 && conflictVehicleIds(rows).length === 0) return { kind: 'nothing' };
  return { kind: 'willWrite', n };
}

/**
 * The «Zapis» mini-cell:
 *  - `noData` — «---» in the file, the cell is not touched («— brak danych»);
 *  - `unchanged` — the cell already holds this value («bez zmian»);
 *  - `drove` — «✓ 632,7 km»; `onTrip` at 0 km («✓ 0 km w trasie» — the server
 *    writes `drove 0` only for a tractor on a trip that day);
 *  - `idle` — «Nie jeździ».
 */
export type ImportWriteView =
  | { kind: 'noData' }
  | { kind: 'unchanged' }
  | { kind: 'drove'; km: number; onTrip: boolean }
  | { kind: 'idle' };

export function importWriteView(row: GpsImportRow): ImportWriteView {
  if (row.write == null) return { kind: 'noData' };
  if (row.unchanged) return { kind: 'unchanged' };
  if (row.write.state === 'idle') return { kind: 'idle' };
  const km = row.write.km ?? 0;
  return { kind: 'drove', km, onTrip: km === 0 };
}

/** Under a conflict's value: «nie zostanie zapisane» / «nadpisze wpis ręczny». */
export function conflictNote(
  row: GpsImportRow,
  overwrite: ReadonlySet<string>,
): 'kept' | 'overwrite' | null {
  if (!row.conflict) return null;
  return overwrite.has(row.vehicle.id) ? 'overwrite' : 'kept';
}

// ── After the write ─────────────────────────────────────────────

/** Monday `YYYY-MM-DD` of the report day's ISO week — the board jumps there. */
export function reportWeekMonday(reportDate: string): string {
  return mondayOf(reportDate);
}

/** `?week=` of the report day («2026-W45»). */
export function reportWeekParam(reportDate: string): string {
  return isoWeekParam(reportWeekMonday(reportDate));
}

/** «czwartek» / "Thursday" — the report day's weekday in the UI locale. */
export function reportWeekdayLong(reportDate: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(`${reportDate}T00:00:00Z`),
  );
}
