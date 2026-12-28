// When the CARRIER sees «Czeka na uzupełnienie danych w
// myfleet» on one of his records (`<RecordUnavailableBadge>`).
//
// `departureBlocked` comes on his vehicle / trailer / driver DTOs for every
// record, inactive ones too (it is derived from the marks alone). An inactive
// record cannot go on a wyjazd anyway, and `/fleet/my` — the picker's source —
// never lists it, so it gets no badge. Staff never get it: they see «Do uzupełnienia» itself.

export interface RecordUnavailableLike {
  active: boolean;
  departureBlocked: boolean;
}

/** The record's carrier-facing badge shows — active and holding a mark. */
export function showsRecordUnavailable(record: RecordUnavailableLike): boolean {
  return record.active && record.departureBlocked;
}
