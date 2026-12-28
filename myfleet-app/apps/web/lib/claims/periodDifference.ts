// Where the period declared by the carrier and the dates recorded by the
// weryfikator fall on different DAYS. The carrier's Data od / do are their own
// statement and the weryfikator can be wrong too, so a difference is shown to
// the pracownik and never blocks or changes anything. Times are left out:
// minutes always differ, and the edit mode compares them field by field.

import type { ClaimDto } from '@myfleet/shared';

export interface PeriodDifference {
  /** Message key under `employee.claims.modal.linkedDelegation.periodDiffers`. */
  edge: 'start' | 'end';
  /** The carrier's date (ISO). */
  declared: string;
  /** The weryfikator's departure / return (ISO, wall-clock labelled UTC). */
  recorded: string;
  /** Whole calendar days between them, always > 0. */
  days: number;
}

type PeriodSource = Pick<
  ClaimDto,
  | 'dateStart'
  | 'dateEnd'
  | 'origDateStart'
  | 'origDateEnd'
  | 'delegationActualDepartureAt'
  | 'delegationActualReturnAt'
>;

/** Both sides keep the calendar day in the UTC date part. */
function dayNumber(iso: string): number {
  return Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000;
}

export function periodDifferences(claim: PeriodSource): PeriodDifference[] {
  const edges = [
    ['start', claim.origDateStart ?? claim.dateStart, claim.delegationActualDepartureAt],
    ['end', claim.origDateEnd ?? claim.dateEnd, claim.delegationActualReturnAt],
  ] as const;
  return edges.flatMap(([edge, declared, recorded]) => {
    if (!recorded) return [];
    const days = Math.abs(dayNumber(declared) - dayNumber(recorded));
    return days > 0 ? [{ edge, declared, recorded, days }] : [];
  });
}
