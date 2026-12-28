// «Importuj raport GPS» contract: the
// `overwriteVehicleIds` text part, the error codes and the response shapes.

import { describe, expect, it } from 'vitest';

import { normalizeFleetNumber } from '../src/domain/fleet-number';
import {
  GPS_IMPORT_MAX_BYTES,
  GPS_IMPORT_MAX_OVERWRITES,
  GpsImportBodySchema,
  GpsImportErrorCodeSchema,
  GpsImportPreviewSchema,
  GpsImportResultSchema,
  GpsImportSkippedReasonSchema,
  GpsImportUnmatchedReasonSchema,
} from '../src/schemas/daily-km-import';
import * as barrel from '../src';

const A = '7f1c2a7e-3b9d-4c55-9d1e-2f4a8b6c0d11';
const B = '0b9a2f1e-5c4d-4e3f-8a2b-1c0d9e8f7a6b';

describe('normalizeFleetNumber', () => {
  it.each([
    ['MOB124', 'MOB124'],
    ['mob124', 'MOB124'],
    [' mob 124 ', 'MOB124'],
    ['WX 2848L', 'WX2848L'],
    ['wx 2848l', 'WX2848L'],
    ['WGM\t12 34', 'WGM1234'],
    ['   ', ''],
  ])('%j → %j', (input, key) => {
    expect(normalizeFleetNumber(input)).toBe(key);
  });

  it('folds only case and spaces — punctuation stays significant', () => {
    expect(normalizeFleetNumber('WGM-1234')).not.toBe(normalizeFleetNumber('WGM1234'));
  });

  it('is exported from the package barrel', () => {
    expect(barrel.normalizeFleetNumber).toBe(normalizeFleetNumber);
    expect(barrel.GpsImportPreviewSchema).toBe(GpsImportPreviewSchema);
  });
});

describe('GpsImportBodySchema — the overwriteVehicleIds text part', () => {
  it('absent / blank → []', () => {
    expect(GpsImportBodySchema.parse({})).toEqual({ overwriteVehicleIds: [] });
    expect(GpsImportBodySchema.parse({ overwriteVehicleIds: '' })).toEqual({ overwriteVehicleIds: [] });
    expect(GpsImportBodySchema.parse({ overwriteVehicleIds: '  ' })).toEqual({ overwriteVehicleIds: [] });
  });

  it('a JSON array string of uuids, duplicates collapsed', () => {
    const body = GpsImportBodySchema.parse({ overwriteVehicleIds: JSON.stringify([A, B, A]) });
    expect(body.overwriteVehicleIds).toEqual([A, B]);
  });

  it('an already-parsed array (JSON body) works too', () => {
    expect(GpsImportBodySchema.parse({ overwriteVehicleIds: [B] }).overwriteVehicleIds).toEqual([B]);
  });

  it.each([
    ['not JSON', 'nope'],
    ['a JSON object', '{"a":1}'],
    ['a non-uuid', JSON.stringify(['MOB124'])],
    ['a number', '5'],
  ])('rejects %s', (_label, value) => {
    expect(GpsImportBodySchema.safeParse({ overwriteVehicleIds: value }).success).toBe(false);
  });

  it('caps the list', () => {
    const many = Array.from({ length: GPS_IMPORT_MAX_OVERWRITES + 1 }, () => A);
    expect(GpsImportBodySchema.safeParse({ overwriteVehicleIds: many }).success).toBe(false);
  });

  it('is strict — a stray text part is a 400', () => {
    expect(GpsImportBodySchema.safeParse({ overwriteVehicleIds: '[]', date: '2026-11-05' }).success).toBe(false);
  });
});

describe('codes and limits', () => {
  it('five stable 422 codes', () => {
    expect(GpsImportErrorCodeSchema.options).toEqual([
      'GPS_IMPORT_NOT_XLSX',
      'GPS_IMPORT_NOT_REPORT',
      'GPS_IMPORT_MULTI_DAY',
      'GPS_IMPORT_NOT_PAST',
      'GPS_IMPORT_NO_DATA',
    ]);
  });

  it('reason codes of «nie znaleziono» / «pominięto»', () => {
    expect(GpsImportUnmatchedReasonSchema.options).toEqual(['notFound', 'ambiguous', 'deleted']);
    expect(GpsImportSkippedReasonSchema.options).toEqual(['inactive', 'duplicate']);
  });

  it('2 MB upload limit', () => {
    expect(GPS_IMPORT_MAX_BYTES).toBe(2 * 1024 * 1024);
  });
});

describe('response shapes', () => {
  const vehicle = { id: A, plateNumber: 'TST1001', sideNumber: '117', carrier: { id: B, name: 'Trans Test' } };

  it('a preview with every kind of row parses', () => {
    const preview = {
      date: '2026-11-05',
      fileRows: 4,
      alreadyImported: { at: '2026-11-06T14:12:00.000Z', by: { id: B, name: 'Anna Testowa' } },
      summary: { km: 1, zeroKm: 0, idle: 0, noData: 1, notFound: 1, skipped: 1, conflicts: 1 },
      rows: [
        {
          vehicle,
          number: 'MOB901',
          matchedByPlate: false,
          fileKm: 632.7,
          write: { state: 'drove', km: 632.7 },
          current: { state: 'drove', km: 580, source: 'manual' },
          unchanged: false,
          conflict: true,
          outsideTrip: false,
        },
        {
          vehicle: { ...vehicle, sideNumber: null, carrier: null },
          number: 'TST1001',
          matchedByPlate: true,
          fileKm: null,
          write: null,
          current: null,
          unchanged: false,
          conflict: false,
          outsideTrip: false,
        },
      ],
      unmatched: [{ number: 'MOB999', km: 10.5, reason: 'notFound' }],
      skipped: [{ vehicle, number: 'MOB902', km: null, reason: 'inactive' }],
    };
    expect(GpsImportPreviewSchema.parse(preview)).toEqual(preview);
  });

  it('alreadyImported may be null, and its author may be unknown', () => {
    const base = {
      date: '2026-11-05',
      fileRows: 0,
      summary: { km: 0, zeroKm: 0, idle: 0, noData: 0, notFound: 0, skipped: 0, conflicts: 0 },
      rows: [],
      unmatched: [],
      skipped: [],
    };
    expect(GpsImportPreviewSchema.safeParse({ ...base, alreadyImported: null }).success).toBe(true);
    expect(
      GpsImportPreviewSchema.safeParse({
        ...base,
        alreadyImported: { at: '2026-11-06T14:12:00.000Z', by: null },
      }).success,
    ).toBe(true);
  });

  it('the import result', () => {
    const r = { date: '2026-11-05', written: 187, skipped: 1, conflictsKept: 3 };
    expect(GpsImportResultSchema.parse(r)).toEqual(r);
    expect(GpsImportResultSchema.safeParse({ ...r, written: -1 }).success).toBe(false);
  });
});
