// The pure rules of «Importuj
// raport GPS» — client-side file checks, the api error → message mapping (rendered
// through the REAL message bundles, so every key exists and its ICU parses in
// both locales), the preview → view-model (row order, filters, ticks, the
// footer count) and the week the board jumps to.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTranslator, type AbstractIntlMessages } from 'next-intl';
import { describe, expect, it } from 'vitest';
import {
  GPS_IMPORT_MAX_BYTES,
  GPS_IMPORT_MULTI_DAY,
  GPS_IMPORT_NO_DATA,
  GPS_IMPORT_NOT_REPORT,
  GPS_IMPORT_NOT_PAST,
  GPS_IMPORT_NOT_XLSX,
  GpsImportErrorCodeSchema,
  GpsImportSkippedReasonSchema,
  GpsImportUnmatchedReasonSchema,
  type GpsImportRow,
} from '@myfleet/shared';

import { ApiResponseError } from '@/lib/api/client';

import {
  GPS_IMPORT_TILE_FILTERS,
  checkGpsImportFile,
  conflictNote,
  conflictVehicleIds,
  fileProblemView,
  filterImportRows,
  formatFileSize,
  gpsImportErrorView,
  gpsImportSaveErrorView,
  importFilterCounts,
  importFooterView,
  importRowKey,
  importWriteView,
  overwriteRequestIds,
  reportWeekMonday,
  reportWeekParam,
  reportWeekdayLong,
  rowIsWritten,
  sortImportRows,
  tickAllState,
  toggleAllConflicts,
  toggleOverwrite,
  toggleTileFilter,
  willWriteCount,
  type GpsImportErrorView,
} from './gpsImport';

// ── Message bundles ─────────────────────────────────────────────────────────

function load(locale: 'pl' | 'en'): AbstractIntlMessages {
  const file = fileURLToPath(new URL(`../../messages/${locale}.json`, import.meta.url));
  return JSON.parse(readFileSync(file, 'utf8')) as AbstractIntlMessages;
}

function translator(locale: 'pl' | 'en') {
  const t = createTranslator({
    locale,
    messages: load(locale),
    namespace: 'weryfikator.km.import',
    onError: (error) => {
      throw error;
    },
  });
  return (key: string, values?: Record<string, string | number>) =>
    t(key as Parameters<typeof t>[0], values);
}

function render(view: GpsImportErrorView, locale: 'pl' | 'en' = 'pl'): string {
  const t = translator(locale);
  return `${t(view.titleKey, view.values)} | ${t(view.bodyKey, view.values)}`;
}

/** Every leaf key path of a nested message object. */
function leafKeys(node: unknown, prefix = ''): string[] {
  if (typeof node !== 'object' || node === null) return [prefix];
  return Object.entries(node).flatMap(([k, v]) => leafKeys(v, prefix ? `${prefix}.${k}` : k));
}

// ── Fixtures ────────────────────────────────────────────────────────────────

const CARRIER = { id: 'c1', name: 'Trans-Pol' };

function row(
  id: string,
  plateNumber: string,
  over: Partial<Omit<GpsImportRow, 'vehicle'>> = {},
): GpsImportRow {
  return {
    vehicle: { id, plateNumber, sideNumber: null, carrier: CARRIER },
    number: `MOB${id}`,
    matchedByPlate: false,
    fileKm: 632.7,
    write: { state: 'drove', km: 632.7 },
    current: null,
    unchanged: false,
    conflict: false,
    outsideTrip: false,
    ...over,
  };
}

const conflict = (id: string, plate: string, over: Partial<GpsImportRow> = {}) =>
  row(id, plate, {
    conflict: true,
    current: { state: 'drove', km: 580, source: 'manual' },
    ...over,
  });
const outside = (id: string, plate: string) => row(id, plate, { outsideTrip: true });
const unchanged = (id: string, plate: string) =>
  row(id, plate, {
    unchanged: true,
    current: { state: 'drove', km: 632.7, source: 'manual' },
  });
const noData = (id: string, plate: string) =>
  row(id, plate, { fileKm: null, write: null });
const idle = (id: string, plate: string) =>
  row(id, plate, { fileKm: 0, write: { state: 'idle', km: null } });
const zeroOnTrip = (id: string, plate: string) =>
  row(id, plate, { fileKm: 0, write: { state: 'drove', km: 0 } });

function apiError(status: number, extensions?: Record<string, unknown>) {
  return new ApiResponseError(
    status,
    'detail',
    extensions ? { detail: 'x', extensions } : { detail: 'x' },
  );
}

// ── Client-side file checks ─────────────────────────────────────────────────

describe('checkGpsImportFile (before any request)', () => {
  const file = (name: string, size = 15_000) => ({ name, size });

  it('accepts a .xlsx up to 2 MB, any case of the extension', () => {
    expect(checkGpsImportFile(file('raport_eksploatacji_pojazdow-2026-11-06_15_05_39.xlsx'))).toBeNull();
    expect(checkGpsImportFile(file('RAPORT.XLSX'))).toBeNull();
    expect(checkGpsImportFile(file('raport.xlsx', GPS_IMPORT_MAX_BYTES))).toBeNull();
  });

  it('refuses anything that is not .xlsx — by extension, first', () => {
    for (const name of ['raport.xls', 'raport.csv', 'raport.xlsx.pdf', 'raport', 'xlsx']) {
      expect(checkGpsImportFile(file(name))).toBe('notXlsx');
    }
    // A big PDF is «not .xlsx», not «too large».
    expect(checkGpsImportFile(file('scan.pdf', 5 * 1024 * 1024))).toBe('notXlsx');
  });

  it('refuses a .xlsx over 2 MB', () => {
    expect(checkGpsImportFile(file('raport.xlsx', GPS_IMPORT_MAX_BYTES + 1))).toBe('tooLarge');
  });

  it('renders the client-side boxes in both locales', () => {
    expect(render(fileProblemView('notXlsx'))).toBe(
      'To nie jest plik .xlsx | Wybierz raport GPS zapisany jako Excel (.xlsx).',
    );
    expect(render(fileProblemView('tooLarge'), 'en')).toMatch(/^The file is too large \| The maximum size is 2 MB\./);
  });

  it('formats the file size', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(48 * 1024 + 100)).toBe('48 KB');
    expect(formatFileSize(1.25 * 1024 * 1024)).toBe('1,3 MB');
  });
});

// ── Error → message ─────────────────────────────────────────────────────────

describe('gpsImportErrorView', () => {
  it('maps every GPS_IMPORT_* code of the shared enum', () => {
    const kinds = GpsImportErrorCodeSchema.options.map(
      (code) => gpsImportErrorView(apiError(422, { code }), 'preview')?.kind,
    );
    expect(kinds).toEqual(['notXlsx', 'notReport', 'multiDay', 'notPast', 'noData']);
  });

  it('names the period of a multi-day report, or falls back without dates', () => {
    const withDates = gpsImportErrorView(
      apiError(422, { code: GPS_IMPORT_MULTI_DAY, from: '2026-11-02', to: '2026-11-08' }),
      'preview',
    )!;
    expect(render(withDates)).toBe(
      'Raport obejmuje więcej niż jeden dzień | Okres w raporcie: 02.11.2026 – 08.11.2026. Wygeneruj w systemie GPS raport za jeden dzień.',
    );
    const noDates = gpsImportErrorView(
      apiError(422, { code: GPS_IMPORT_MULTI_DAY, from: 'nonsense' }),
      'preview',
    )!;
    expect(noDates.bodyKey).toBe('error.multiDayNoDates');
    expect(render(noDates, 'en')).toBe(
      'The report covers more than one day | Generate a one-day report in the GPS system.',
    );
  });

  it('names the day of a report that is not over yet', () => {
    const view = gpsImportErrorView(
      apiError(422, { code: GPS_IMPORT_NOT_PAST, date: '2026-11-09' }),
      'preview',
    )!;
    expect(render(view)).toBe(
      'Ten dzień jeszcze się nie skończył | Raport za 09.11.2026 jest niepełny. Importuj raport za dzień, który już minął.',
    );
  });

  it('413 is «too large» in both phases', () => {
    expect(gpsImportErrorView(apiError(413), 'preview')?.kind).toBe('tooLarge');
    expect(gpsImportErrorView(apiError(413), 'save')?.kind).toBe('tooLarge');
  });

  it('a code also counts on the write (same file)', () => {
    expect(
      gpsImportErrorView(apiError(422, { code: GPS_IMPORT_NOT_REPORT }), 'save')?.kind,
    ).toBe('notReport');
    expect(
      gpsImportErrorView(apiError(422, { code: GPS_IMPORT_NO_DATA }), 'save')?.kind,
    ).toBe('noData');
    expect(
      gpsImportErrorView(apiError(422, { code: GPS_IMPORT_NOT_XLSX }), 'save')?.kind,
    ).toBe('notXlsx');
  });

  it('anything else falls back by phase', () => {
    const others: unknown[] = [
      apiError(422, { code: 'SOMETHING_ELSE' }),
      apiError(422),
      apiError(400),
      apiError(403),
      apiError(500),
      new TypeError('Failed to fetch'),
      new Error('boom'),
      'nope',
    ];
    for (const err of others) {
      expect(gpsImportErrorView(err, 'preview')?.kind).toBe('readFailed');
      expect(gpsImportErrorView(err, 'save')?.kind).toBe('saveFailed');
    }
    expect(render(gpsImportErrorView(apiError(500), 'save')!)).toBe(
      'Nie udało się zapisać importu | Nic nie zostało zapisane. Spróbuj ponownie.',
    );
  });

  it('an aborted preview is not an error; the write never yields null', () => {
    const abort = new DOMException('The user aborted a request.', 'AbortError');
    expect(gpsImportErrorView(abort, 'preview')).toBeNull();
    expect(gpsImportSaveErrorView(abort).kind).toBe('saveFailed');
    expect(gpsImportSaveErrorView(apiError(413)).kind).toBe('tooLarge');
  });

  it('every box renders in PL and EN', () => {
    const views: GpsImportErrorView[] = [
      fileProblemView('notXlsx'),
      fileProblemView('tooLarge'),
      gpsImportErrorView(apiError(422, { code: GPS_IMPORT_NOT_REPORT }), 'preview')!,
      gpsImportErrorView(
        apiError(422, { code: GPS_IMPORT_MULTI_DAY, from: '2026-11-02', to: '2026-11-03' }),
        'preview',
      )!,
      gpsImportErrorView(apiError(422, { code: GPS_IMPORT_MULTI_DAY }), 'preview')!,
      gpsImportErrorView(apiError(422, { code: GPS_IMPORT_NOT_PAST, date: '2026-11-09' }), 'preview')!,
      gpsImportErrorView(apiError(422, { code: GPS_IMPORT_NO_DATA }), 'preview')!,
      gpsImportErrorView(apiError(500), 'preview')!,
      gpsImportErrorView(apiError(500), 'save')!,
    ];
    for (const locale of ['pl', 'en'] as const) {
      for (const view of views) {
        expect(render(view, locale)).not.toMatch(/[{}]|weryfikator\./);
      }
    }
  });
});

// ── Preview → view-model ────────────────────────────────────────────────────

describe('sortImportRows', () => {
  it('conflicts → outside a trip → the rest, by plate inside each group', () => {
    const rows = [
      row('1', 'WGM9'),
      outside('2', 'WGM5'),
      conflict('3', 'WGM7'),
      row('4', 'WGM1'),
      conflict('5', 'WGM2', { outsideTrip: true }),
      outside('6', 'WGM3'),
    ];
    const before = rows.map((r) => r.vehicle.id);
    expect(sortImportRows(rows).map((r) => r.vehicle.id)).toEqual(['5', '3', '6', '2', '4', '1']);
    // The input (file order) is untouched.
    expect(rows.map((r) => r.vehicle.id)).toEqual(before);
  });

  it('ties on the plate fall back to the file number; case-insensitive plates', () => {
    const a = row('a', 'wgm1', { number: 'MOB2' });
    const b = row('b', 'WGM1', { number: 'MOB1' });
    expect(sortImportRows([a, b]).map((r) => r.vehicle.id)).toEqual(['b', 'a']);
  });

  it('keys rows by vehicle and file number', () => {
    expect(importRowKey(row('v1', 'X', { number: 'MOB124' }))).toBe('v1:MOB124');
  });
});

describe('filters', () => {
  const rows = [conflict('1', 'A'), outside('2', 'B'), conflict('3', 'C', { outsideTrip: true }), row('4', 'D')];

  it('counts: all = matched rows; conflicts and outside a trip may overlap', () => {
    expect(importFilterCounts(rows)).toEqual({
      all: 4,
      conflicts: 2,
      outsideTrip: 2,
      km: 4,
      zeroKm: 0,
      idle: 0,
      noData: 0,
    });
    expect(importFilterCounts([])).toEqual({
      all: 0,
      conflicts: 0,
      outsideTrip: 0,
      km: 0,
      zeroKm: 0,
      idle: 0,
      noData: 0,
    });
  });

  it('filters keep the order', () => {
    expect(filterImportRows(rows, 'all').map((r) => r.vehicle.id)).toEqual(['1', '2', '3', '4']);
    expect(filterImportRows(rows, 'conflicts').map((r) => r.vehicle.id)).toEqual(['1', '3']);
    expect(filterImportRows(rows, 'outsideTrip').map((r) => r.vehicle.id)).toEqual(['2', '3']);
  });
});

describe('summary tiles as filters', () => {
  const rows = [
    row('k1', 'A'),
    outside('k2', 'B'),
    unchanged('k3', 'C'),
    zeroOnTrip('z1', 'D'),
    idle('i1', 'E'),
    noData('n1', 'F'),
    conflict('c1', 'G'),
    conflict('c2', 'H', { fileKm: 0, write: { state: 'drove', km: 0 } }),
  ];
  const ids = (filter: Parameters<typeof filterImportRows>[1]) =>
    filterImportRows(rows, filter).map((r) => r.vehicle.id);

  it('split the rows by the file value like the server summary (unchanged / conflicts included)', () => {
    expect(ids('km')).toEqual(['k1', 'k2', 'k3', 'c1']);
    expect(ids('zeroKm')).toEqual(['z1', 'c2']);
    expect(ids('idle')).toEqual(['i1']);
    expect(ids('noData')).toEqual(['n1']);
    expect(ids('conflicts')).toEqual(['c1', 'c2']);
  });

  it('the four value tiles add up to «Wszystkie»', () => {
    const c = importFilterCounts(rows);
    expect(c.km + c.zeroKm + c.idle + c.noData).toBe(c.all);
  });

  it('a click turns the tile on; the same tile again → «Wszystkie»; another tile switches', () => {
    expect(toggleTileFilter('all', 'zeroKm')).toBe('zeroKm');
    expect(toggleTileFilter('zeroKm', 'zeroKm')).toBe('all');
    expect(toggleTileFilter('zeroKm', 'idle')).toBe('idle');
    expect(toggleTileFilter('outsideTrip', 'conflicts')).toBe('conflicts');
  });

  it('every tile filter is a key of the server summary', () => {
    const summaryKeys = ['km', 'zeroKm', 'idle', 'noData', 'notFound', 'skipped', 'conflicts'];
    for (const f of GPS_IMPORT_TILE_FILTERS) expect(summaryKeys).toContain(f);
  });
});

describe('«Nadpisz» and the footer count', () => {
  const rows = [
    conflict('c1', 'A'),
    conflict('c2', 'B'),
    row('w1', 'C'),
    zeroOnTrip('w2', 'D'),
    idle('w3', 'E'),
    unchanged('u1', 'F'),
    noData('n1', 'G'),
  ];
  const none = new Set<string>();

  it('writes rows with a value that are not unchanged; conflicts only when ticked', () => {
    expect(rows.filter((r) => rowIsWritten(r, none)).map((r) => r.vehicle.id)).toEqual(['w1', 'w2', 'w3']);
    expect(willWriteCount(rows, none)).toBe(3);
    expect(willWriteCount(rows, new Set(['c2']))).toBe(4);
    expect(willWriteCount(rows, new Set(['c1', 'c2']))).toBe(5);
    // A tick on a non-conflict changes nothing.
    expect(willWriteCount(rows, new Set(['w1', 'u1', 'n1']))).toBe(3);
  });

  it('sends only ticked ids that are conflicts of this preview', () => {
    expect(conflictVehicleIds(rows)).toEqual(['c1', 'c2']);
    expect(overwriteRequestIds(rows, none)).toEqual([]);
    expect(overwriteRequestIds(rows, new Set(['c2', 'w1', 'stale']))).toEqual(['c2']);
    expect(overwriteRequestIds(rows, new Set(['c2', 'c1']))).toEqual(['c1', 'c2']);
  });

  it('the tri-state header: none / some / all, toggling to all then none', () => {
    const ids = conflictVehicleIds(rows);
    expect(tickAllState(ids, none)).toBe('none');
    expect(tickAllState(ids, new Set(['c1']))).toBe('some');
    expect(tickAllState(ids, new Set(['c1', 'c2', 'w1']))).toBe('all');
    expect([...toggleAllConflicts(ids, none)]).toEqual(['c1', 'c2']);
    expect([...toggleAllConflicts(ids, new Set(['c1']))]).toEqual(['c1', 'c2']);
    expect([...toggleAllConflicts(ids, new Set(['c1', 'c2']))]).toEqual([]);
  });

  it('one row toggles without mutating the previous set', () => {
    const prev = new Set(['c1']);
    const next = toggleOverwrite(prev, 'c2', true);
    expect([...next]).toEqual(['c1', 'c2']);
    expect([...prev]).toEqual(['c1']);
    expect([...toggleOverwrite(next, 'c1', false)]).toEqual(['c2']);
  });

  it('footer: «nothing to save» only when no row writes and no conflict waits', () => {
    expect(importFooterView(rows, none)).toEqual({ kind: 'willWrite', n: 3 });
    expect(importFooterView([unchanged('u', 'A'), noData('n', 'B')], none)).toEqual({ kind: 'nothing' });
    expect(importFooterView([], none)).toEqual({ kind: 'nothing' });
    // Only unticked conflicts left — the count (0) stays, ticking changes it.
    const onlyConflicts = [conflict('c', 'A'), unchanged('u', 'B')];
    expect(importFooterView(onlyConflicts, none)).toEqual({ kind: 'willWrite', n: 0 });
    expect(importFooterView(onlyConflicts, new Set(['c']))).toEqual({ kind: 'willWrite', n: 1 });
  });

  it('renders the footer and the toast with Polish plurals', () => {
    const t = translator('pl');
    expect([1, 2, 5, 22, 187].map((n) => t('willWrite', { n }))).toEqual([
      'Zostanie zapisany 1 dzień',
      'Zostaną zapisane 2 dni',
      'Zostanie zapisanych 5 dni',
      'Zostaną zapisane 22 dni',
      'Zostanie zapisanych 187 dni',
    ]);
    expect([1, 3, 12].map((n) => t('toast', { n }))).toEqual([
      'Zapisano 1 dzień',
      'Zapisano 3 dni',
      'Zapisano 12 dni',
    ]);
    expect(t('toastConflictsKept', { n: 2 })).toBe('· pominięte konflikty: 2');
    expect(translator('en')('willWrite', { n: 1 })).toBe('1 day will be saved');
  });
});

describe('the «Zapis» cell', () => {
  it('reads the server decision, never re-derives it', () => {
    expect(importWriteView(row('1', 'A'))).toEqual({ kind: 'drove', km: 632.7, onTrip: false });
    expect(importWriteView(zeroOnTrip('2', 'B'))).toEqual({ kind: 'drove', km: 0, onTrip: true });
    expect(importWriteView(idle('3', 'C'))).toEqual({ kind: 'idle' });
    expect(importWriteView(noData('4', 'D'))).toEqual({ kind: 'noData' });
    expect(importWriteView(unchanged('5', 'E'))).toEqual({ kind: 'unchanged' });
  });

  it('a conflict says whether it will be written', () => {
    const c = conflict('c', 'A');
    expect(conflictNote(c, new Set())).toBe('kept');
    expect(conflictNote(c, new Set(['c']))).toBe('overwrite');
    expect(conflictNote(row('r', 'B'), new Set(['r']))).toBeNull();
  });
});

// ── After the write ─────────────────────────────────────────────────────────

describe('the week of the report', () => {
  it('jumps to the Monday of the report day', () => {
    expect(reportWeekMonday('2026-11-05')).toBe('2026-11-02'); // Thu
    expect(reportWeekMonday('2026-11-02')).toBe('2026-11-02'); // Mon
    expect(reportWeekMonday('2026-11-08')).toBe('2026-11-02'); // Sun
    expect(reportWeekParam('2026-11-05')).toBe('2026-W45');
  });

  it('across the year boundary (2026 has 53 ISO weeks)', () => {
    expect(reportWeekMonday('2027-01-01')).toBe('2026-12-28');
    expect(reportWeekParam('2027-01-01')).toBe('2026-W53');
    expect(reportWeekParam('2027-01-04')).toBe('2027-W01');
  });

  it('the weekday of the report line in the UI locale', () => {
    expect(reportWeekdayLong('2026-11-05', 'pl')).toBe('czwartek');
    expect(reportWeekdayLong('2026-11-05', 'en')).toBe('Thursday');
    expect(reportWeekdayLong('2026-11-08', 'pl')).toBe('niedziela');
  });
});

// ── i18n ────────────────────────────────────────────────────────────

describe('import.* messages', () => {
  const pl = (load('pl') as { weryfikator: { km: { import: unknown } } }).weryfikator.km.import;
  const en = (load('en') as { weryfikator: { km: { import: unknown } } }).weryfikator.km.import;

  it('PL and EN carry the same keys', () => {
    expect(leafKeys(en).sort()).toEqual(leafKeys(pl).sort());
  });

  it('has a reason text for every reason code of the shared schemas (incl. duplicate)', () => {
    const reasons = [
      ...GpsImportUnmatchedReasonSchema.options,
      ...GpsImportSkippedReasonSchema.options,
    ];
    expect(reasons).toContain('duplicate');
    for (const locale of ['pl', 'en'] as const) {
      const t = translator(locale);
      for (const reason of reasons) expect(t(`reason.${reason}`)).not.toMatch(/reason\./);
    }
  });

  it('renders the report line and the re-import warning', () => {
    const t = translator('pl');
    expect(t('reportDay', { weekday: 'czwartek', date: '05.11.2026' })).toBe('Raport za: czwartek, 05.11.2026');
    expect(t('reportMeta', { week: 'W45', rows: 196 })).toBe('tydzień W45 · 196 ciągników w pliku');
    expect(t('reportMeta', { week: 'W45', rows: 1 })).toBe('tydzień W45 · 1 ciągnik w pliku');
    expect(t('reimport', { who: 'Anna Nowak', when: '06.11.2026, 15:12' })).toMatch(
      /^Ten dzień był już importowany \(Anna Nowak, 06\.11\.2026, 15:12\)\./,
    );
    expect(t('reimportNoAuthor', { when: '06.11.2026, 15:12' })).toMatch(/\(06\.11\.2026, 15:12\)/);
    expect(translator('en')('reportMeta', { week: 'W45', rows: 2 })).toBe('week W45 · 2 tractors in the file');
  });
});
