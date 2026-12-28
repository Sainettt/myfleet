// Fleet identifiers compared "without case and spaces": the GPS report's «Nr rejestracyjny» column holds a GPS device
// number (`MOB124` = `GpsDevice.number`) or, for a few trucks, a registration
// plate (`WX2848L` = `Vehicle.plateNumber`). Neither is normalised on storage
// (a device number is only trimmed, a plate is free text ≤ 16), so both sides
// of a comparison go through this one function.
//
// Only case and white space are folded — not hyphens or other punctuation:
// `WGM 1234` = `wgm1234`, but `WGM-1234` stays a different key.
//
// Pure, no IO.

/**
 * The comparison key of a plate number or a GPS device number: every white
 * space character removed (incl. NBSP and other Unicode spaces), upper case.
 * `' wx 2848l '` → `'WX2848L'`, `'mob 124'` → `'MOB124'`. An all-blank input
 * gives `''` — callers treat an empty key as "no number".
 */
export function normalizeFleetNumber(value: string): string {
  return value.replace(/\s+/gu, '').toUpperCase();
}
