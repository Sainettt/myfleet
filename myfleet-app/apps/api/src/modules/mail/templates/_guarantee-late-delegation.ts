/**
 * Guarantee Watchdog mails (#17 carrier reminder, #18 opiekun digest) — the
 * line for a vehicle whose declared wyjazd is planned AFTER the deadline, so it
 * does not stop the counter. Same words as the
 * board / Porozumienie row (web `guarantee.lateDelegation.line`),
 * one helper for HTML and plain text (discipline).
 *
 * `label` is «DD.MM» — the planned Warsaw day of the wyjazd.
 */
export function lateDelegationLine(label: string): string {
  return `Zgłoszony wyjazd ${label} — po terminie`;
}
