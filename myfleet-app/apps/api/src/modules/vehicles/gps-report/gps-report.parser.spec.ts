// The GPS «Raport eksploatacji pojazdów» parser
//  on SYNTHETIC reports built like the real export (the sample
// file has company data and is not committed — see testing/xlsx-fixture.ts).

import { UnprocessableEntityException } from '@nestjs/common';

import { assertReportImportable, parseGpsReport, parseKm } from './gps-report.parser';
import {
  buildXlsx,
  buildZip,
  FIXTURE_DAY,
  fixturePeriod,
  gpsReportXlsx,
  workbookRelsXml,
  workbookXml,
} from './testing/xlsx-fixture';
import { ZipReader } from './zip-reader';

/** `extensions` of the 422 thrown by `fn`. */
function problem(fn: () => unknown): Record<string, unknown> {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(UnprocessableEntityException);
    return ((err as UnprocessableEntityException).getResponse() as { extensions: Record<string, unknown> })
      .extensions;
  }
  throw new Error('expected a 422');
}

const ROWS = [
  { number: 'MOB901', km: 632.7 },
  { number: 'MOB902', km: 0 },
  { number: 'MOB903', km: '---' },
  { number: 'TST 1001', km: 556 },
];

describe('parseGpsReport — a well-formed one-day report', () => {
  it('reads the day from «Za okres» and the two columns by header text', () => {
    const report = parseGpsReport(gpsReportXlsx({ rows: ROWS }));
    expect(report.date).toBe(FIXTURE_DAY);
    expect(report.rows).toEqual([
      { rowNumber: 10, number: 'MOB901', km: 632.7 },
      { rowNumber: 11, number: 'MOB902', km: 0 },
      { rowNumber: 12, number: 'MOB903', km: null },
      { rowNumber: 13, number: 'TST 1001', km: 556 },
    ]);
  });

  it('skips the 1…6 column-numbering row and stops at «Suma» (rows after it are ignored)', () => {
    const report = parseGpsReport(
      gpsReportXlsx({ rows: ROWS.slice(0, 1), afterSum: [{ number: 'MOB999', km: 1 }] }),
    );
    expect(report.rows.map((r) => r.number)).toEqual(['MOB901']);
  });

  it('no «Suma» row — the data simply ends', () => {
    expect(parseGpsReport(gpsReportXlsx({ rows: ROWS, omitSum: true })).rows).toHaveLength(4);
  });

  it('km as shared-string text and texts as inline strings are read the same', () => {
    const asText = parseGpsReport(gpsReportXlsx({ rows: ROWS, kmAsText: true }));
    const inline = parseGpsReport(gpsReportXlsx({ rows: ROWS, inlineStrings: true }));
    expect(asText.rows.map((r) => r.km)).toEqual([632.7, 0, null, 556]);
    expect(inline.rows.map((r) => r.km)).toEqual([632.7, 0, null, 556]);
  });

  it('a row without a number is skipped; an empty km cell is «no data»', () => {
    const report = parseGpsReport(
      gpsReportXlsx({
        rows: [
          { number: '', km: 10 },
          { number: 'MOB901', km: null },
        ],
      }),
    );
    expect(report.rows).toEqual([{ rowNumber: 11, number: 'MOB901', km: null }]);
  });

  it('header matching ignores case and extra spaces; a dotted period date works', () => {
    const report = parseGpsReport(
      gpsReportXlsx({
        rows: ROWS,
        numberHeader: '  NR   Rejestracyjny ',
        kmHeader: 'WG GPS (km)',
        period: 'Za okres: 05.11.2026 00:00 – 05.11.2026 23:59',
      }),
    );
    expect(report.date).toBe(FIXTURE_DAY);
    expect(report.rows).toHaveLength(4);
  });

  it('XML entities in texts are decoded (one pass)', () => {
    const report = parseGpsReport(gpsReportXlsx({ rows: [{ number: 'MOB&901', km: 1 }] }));
    expect(report.rows[0]?.number).toBe('MOB&901');
  });

  it('reads the FIRST sheet of the workbook through its relationship (absolute target too)', () => {
    const source = gpsReportXlsx({ rows: ROWS });
    // The workbook lists the report first (rId9, absolute target) and an empty sheet second.
    const file = buildZip([
      {
        name: 'xl/workbook.xml',
        data: workbookXml([
          { name: 'Raport', relId: 'rId9' },
          { name: 'Inny', relId: 'rId4' },
        ]),
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        data: workbookRelsXml([
          { id: 'rId3', type: 'sharedStrings', target: 'sharedStrings.xml' },
          { id: 'rId4', type: 'worksheet', target: 'worksheets/sheet1.xml' },
          { id: 'rId9', type: 'worksheet', target: '/xl/worksheets/real.xml' },
        ]),
      },
      { name: 'xl/sharedStrings.xml', data: partOf(source, 'xl/sharedStrings.xml') },
      { name: 'xl/worksheets/sheet1.xml', data: '<worksheet/>' },
      { name: 'xl/worksheets/real.xml', data: partOf(source, 'xl/worksheets/sheet1.xml') },
    ]);
    expect(parseGpsReport(file).rows).toHaveLength(4);
  });

  it('a workbook whose first sheet has no relationship → GPS_IMPORT_NOT_XLSX', () => {
    const file = buildXlsx({
      sheetXml: '<worksheet/>',
      workbookXml: workbookXml([{ name: 'Raport', relId: 'rId77' }]),
    });
    expect(problem(() => parseGpsReport(file)).reason).toBe('workbook: no first worksheet');
  });
});

describe('parseGpsReport — refusals (422)', () => {
  it('not a zip → GPS_IMPORT_NOT_XLSX', () => {
    expect(problem(() => parseGpsReport(Buffer.from('Nr rejestracyjny;wg GPS [km]\nMOB1;5'))).code).toBe(
      'GPS_IMPORT_NOT_XLSX',
    );
    expect(problem(() => parseGpsReport(Buffer.alloc(0))).code).toBe('GPS_IMPORT_NOT_XLSX');
  });

  it('a zip that is not a workbook → GPS_IMPORT_NOT_XLSX', () => {
    const zip = buildZip([{ name: 'word/document.xml', data: '<document/>' }]);
    expect(problem(() => parseGpsReport(zip))).toMatchObject({
      code: 'GPS_IMPORT_NOT_XLSX',
      reason: 'xl/workbook.xml is missing',
    });
  });

  it('a DOCTYPE / entity declaration in any part → GPS_IMPORT_NOT_XLSX (no expansion)', () => {
    const lol = '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol">]><worksheet><sheetData/></worksheet>';
    const file = buildXlsx({ sheetXml: lol });
    expect(problem(() => parseGpsReport(file)).reason).toMatch(/DTD/);
  });

  it('malformed XML → GPS_IMPORT_NOT_XLSX', () => {
    const file = buildXlsx({ sheetXml: '<worksheet><sheetData><row></sheetData>' });
    expect(problem(() => parseGpsReport(file)).reason).toMatch(/malformed XML/);
  });

  it('a zip-bomb sheet → GPS_IMPORT_NOT_XLSX before anything is parsed', () => {
    const file = buildZip([
      { name: 'xl/workbook.xml', data: workbookXml([{ name: 'R', relId: 'rId4' }]) },
      {
        name: 'xl/_rels/workbook.xml.rels',
        data: workbookRelsXml([{ id: 'rId4', type: 'worksheet', target: 'worksheets/sheet1.xml' }]),
      },
      // 64 MB of spaces deflate to ~64 KB; declared honestly → over the 8 MB part limit.
      { name: 'xl/worksheets/sheet1.xml', data: Buffer.alloc(64 * 1024 * 1024, 0x20) },
    ]);
    expect(file.length).toBeLessThan(2 * 1024 * 1024);
    expect(problem(() => parseGpsReport(file)).reason).toMatch(/over the limit/);
  });

  it('no «Nr rejestracyjny» / «wg GPS» header row → GPS_IMPORT_NOT_REPORT', () => {
    const file = gpsReportXlsx({ rows: ROWS, kmHeader: 'Przebieg' });
    expect(problem(() => parseGpsReport(file))).toMatchObject({ code: 'GPS_IMPORT_NOT_REPORT' });
  });

  it('no «Za okres» line → GPS_IMPORT_NOT_REPORT', () => {
    expect(problem(() => parseGpsReport(gpsReportXlsx({ rows: ROWS, period: null }))).code).toBe(
      'GPS_IMPORT_NOT_REPORT',
    );
  });

  it('an unreadable period / a non-existent date → GPS_IMPORT_NOT_REPORT', () => {
    for (const period of ['Za okres wczoraj', 'Za okres 2026-02-30 00:00:00 - 2026-02-30 23:59:00']) {
      expect(problem(() => parseGpsReport(gpsReportXlsx({ rows: ROWS, period }))).code).toBe(
        'GPS_IMPORT_NOT_REPORT',
      );
    }
  });

  it('more than one day → GPS_IMPORT_MULTI_DAY with from / to', () => {
    const file = gpsReportXlsx({ rows: ROWS, period: fixturePeriod('2026-11-02', '2026-11-08') });
    expect(problem(() => parseGpsReport(file))).toEqual({
      code: 'GPS_IMPORT_MULTI_DAY',
      from: '2026-11-02',
      to: '2026-11-08',
    });
  });
});

describe('assertReportImportable', () => {
  const report = { date: '2026-11-05', rows: [{ rowNumber: 10, number: 'MOB901', km: 1 }] };

  it('a past day with data passes', () => {
    expect(() => assertReportImportable(report, '2026-11-06')).not.toThrow();
  });

  it.each(['2026-11-05', '2026-11-04'])(
    'the report day is not strictly past (today %s) → GPS_IMPORT_NOT_PAST with the date',
    (today) => {
      expect(problem(() => assertReportImportable(report, today))).toEqual({
        code: 'GPS_IMPORT_NOT_PAST',
        date: '2026-11-05',
      });
    },
  );

  it('no km anywhere (no rows, or only «---») → GPS_IMPORT_NO_DATA', () => {
    expect(problem(() => assertReportImportable({ ...report, rows: [] }, '2026-11-06'))).toEqual({
      code: 'GPS_IMPORT_NO_DATA',
    });
    const dashes = { ...report, rows: [{ rowNumber: 10, number: 'MOB1', km: null }] };
    expect(problem(() => assertReportImportable(dashes, '2026-11-06')).code).toBe('GPS_IMPORT_NO_DATA');
  });

  it('a non-past day wins over «no data» (the day is checked first)', () => {
    expect(problem(() => assertReportImportable({ ...report, rows: [] }, '2026-11-05')).code).toBe(
      'GPS_IMPORT_NOT_PAST',
    );
  });
});

describe('parseKm', () => {
  it.each([
    ['632.7', 632.7],
    ['0.0', 0],
    ['0', 0],
    ['556', 556],
    ['632,7', 632.7],
    ['1 240,5', 1240.5],
    ['632.70000000000005', 632.7],
    ['632.75', 632.8],
    ['999999.9', 999_999.9],
  ])('%j → %j', (cell, km) => {
    expect(parseKm(cell)).toBe(km);
  });

  it.each(['---', '-', '—', '', '  ', 'abc', '-5', '1000000', '12km', 'NaN'])('%j → null (no data)', (cell) => {
    expect(parseKm(cell)).toBeNull();
  });
});

// ── helpers ──────────────────────────────────────────────

/** One part of a fixture, unpacked. */
function partOf(xlsx: Buffer, name: string): string {
  const zip = ZipReader.open(xlsx, { maxEntries: 64, maxEntryBytes: 1 << 24, maxTotalBytes: 1 << 25 });
  return zip.read(name)?.toString('utf8') ?? '';
}
