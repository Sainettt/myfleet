// The stage-7 texts: every key in both
// bundles with the wording, the keys stage 7 added on its own, their placeholders, and the keys that went (the fleet's
// `opiekun@example.com` link, the «Data decyzji» row).
//
// The claim money as a chain:
// the ✚ / ✎ keys verbatim in both bundles, the ✕ keys gone (the hero of the
// claim page, «złożona / rozpatrzona» of the old step 4, the amount of the
// reklamacja block, the card's «kalkulacja» / «kwota zatwierdzona»).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

type Messages = { [key: string]: string | Messages };

const load = (locale: string) =>
  JSON.parse(
    readFileSync(fileURLToPath(new URL(`../../messages/${locale}.json`, import.meta.url)), 'utf8'),
  ) as Messages;

const lookup = (messages: Messages, path: string): unknown =>
  path.split('.').reduce<unknown>(
    (node, key) => (node && typeof node === 'object' ? (node as Messages)[key] : undefined),
    messages,
  );

const pl = load('pl');
const en = load('en');

/** [key, PL, EN] verbatim. */
const SPEC: [string, string, string][] = [
  ['carrier.company.title', 'Moja firma', 'My company'],
  [
    'carrier.company.subtitle',
    'Dane Twojej firmy zapisane w myfleet. Zmianę zgłoś opiekunowi.',
    'Your company data as recorded by myfleet. Ask your account manager to change it.',
  ],
  ['carrier.company.sections.company', 'Firma', 'Company'],
  ['carrier.company.sections.contact', 'Kontakt', 'Contact'],
  ['carrier.company.sections.finance', 'Finanse', 'Finance'],
  ['carrier.company.sections.fleet', 'Flota', 'Fleet'],
  [
    'carrier.company.pendingNotice',
    'Część danych czeka na uzupełnienie w myfleet. Do tego czasu nie zgłosisz wyjazdu ani wniosku.',
    "Some data is waiting to be completed by myfleet. Until then you can't report trips or file claims.",
  ],
  ['carrier.company.registryForeign', 'Rejestr zagraniczny — {country}', 'Foreign register — {country}'],
  ['carrier.claims.exportCsv', 'Pobierz CSV', 'Download CSV'],
  ['carrier.claims.exportError', 'Nie udało się pobrać pliku. Spróbuj ponownie.', "Couldn't download the file. Try again."],
  ['carrier.claims.history.title', 'Historia wniosku', 'Claim history'],
  ['carrier.claims.history.submitted', 'Złożony', 'Submitted'],
  ['carrier.claims.history.verification', 'Weryfikacja', 'Verification'],
  ['carrier.claims.history.inProgress', 'w toku', 'in progress'],
  ['carrier.claims.history.authorisation', 'Autoryzacja', 'Authorisation'],
  ['carrier.claims.history.decision', 'Decyzja', 'Decision'],
  ['carrier.claims.history.accepted', 'Zaakceptowany', 'Accepted'],
  ['carrier.claims.history.rejected', 'Odrzucony', 'Rejected'],
  ['carrier.claims.history.pending', '— oczekuje', '— pending'],
];

/** Added by stage 7 beyond — [key, PL, EN]. */
const ADDED: [string, string, string][] = [
  ['carrier.opiekun.contact', 'Skontaktuj się z opiekunem', 'Contact your account manager'],
  ['carrier.claims.csv.number', 'Numer', 'Number'],
  ['carrier.claims.csv.vehicle', 'Ciągnik', 'Tractor'],
  ['carrier.claims.csv.periodFrom', 'Okres od', 'Period from'],
  ['carrier.claims.csv.periodTo', 'Okres do', 'Period to'],
  ['carrier.claims.csv.mileage', 'Przebieg km', 'Mileage km'],
  ['carrier.claims.csv.guarantee', 'Gwarancja km', 'Guarantee km'],
  ['carrier.claims.csv.status', 'Status', 'Status'],
  ['carrier.claims.csv.amountRequested', 'Kwota wnioskowana EUR', 'Requested amount EUR'],
  ['carrier.claims.csv.amountApproved', 'Kwota zatwierdzona EUR', 'Approved amount EUR'],
  ['carrier.claims.csv.submittedAt', 'Data złożenia', 'Submitted on'],
  ['carrier.claims.csv.decidedAt', 'Data decyzji', 'Decision date'],
];

/** Gone with stage 7 — nothing reads them any more. */
const REMOVED = [
  'carrier.fleet.contactOpiekun',
  'carrier.fleet.contactOpiekunSubject',
  'carrier.fleet.vehicles.contactOpiekun',
  'carrier.fleet.vehicles.contactOpiekunSubject',
  'carrier.fleet.drivers.contactOpiekun',
  'carrier.fleet.drivers.contactOpiekunSubject',
  'carrier.fleet.trailers.contactOpiekun',
  'carrier.fleet.trailers.contactOpiekunSubject',
  'carrier.claims.detail.decidedAt',
];

describe('stage-7 texts', () => {
  it.each(SPEC)('%s — PL and EN verbatim', (key, plText, enText) => {
    expect(lookup(pl, key)).toBe(plText);
    expect(lookup(en, key)).toBe(enText);
  });

  it('«Reklamacja» of the history is the status word of each bundle', () => {
    expect(lookup(pl, 'carrier.claims.history.reklamacja')).toBe('Reklamacja');
    expect(lookup(en, 'carrier.claims.history.reklamacja')).toBe(
      lookup(en, 'carrier.claims.status.REKLAMACJA'),
    );
  });

  it.each(ADDED)('%s — added by stage 7', (key, plText, enText) => {
    expect(lookup(pl, key)).toBe(plText);
    expect(lookup(en, key)).toBe(enText);
  });

  it.each(REMOVED)('%s — gone from both bundles', (key) => {
    expect(lookup(pl, key)).toBeUndefined();
    expect(lookup(en, key)).toBeUndefined();
  });

  it('the CSV keys are exactly the fifteen columns plus the three outcome words', () => {
    for (const m of [pl, en]) {
      expect(Object.keys(lookup(m, 'carrier.claims.csv') as Messages)).toEqual([
        'number',
        'vehicle',
        'periodFrom',
        'periodTo',
        'mileage',
        'guarantee',
        'status',
        'amountRequested',
        'amountAfterVerification',
        'amountApproved',
        'reklamacjaAmount',
        'reklamacjaResult',
        'reklamacjaResultPending',
        'reklamacjaResultUpheld',
        'reklamacjaResultRejected',
        'total',
        'submittedAt',
        'decidedAt',
      ]);
    }
  });

  it('no bundle carries the shared `opiekun@example.com` box any more', () => {
    for (const locale of ['pl', 'en']) {
      const raw = readFileSync(
        fileURLToPath(new URL(`../../messages/${locale}.json`, import.meta.url)),
        'utf8',
      );
      expect(raw).not.toContain('opiekun@example.com');
    }
  });
});

/** ✚ / ✎ keys, [key, PL, EN] verbatim. */
const CHAIN: [string, string, string][] = [
  ['carrier.claims.amounts.title', 'Kwoty wniosku', 'Claim amounts'],
  ['carrier.claims.amounts.requested', 'Wnioskowano', 'Requested'],
  ['carrier.claims.amounts.afterVerification', 'Po weryfikacji', 'After verification'],
  ['carrier.claims.amounts.approved', 'Zatwierdzono', 'Approved'],
  ['carrier.claims.amounts.reklamacja', 'Kwota reklamacji', 'Reclamation amount'],
  ['carrier.claims.amounts.approvedInReklamacja', 'Zatwierdzono w reklamacji', 'Approved in reclamation'],
  ['carrier.claims.amounts.total', 'Razem zatwierdzono', 'Total approved'],
  ['carrier.claims.history.reklamacjaDecision', 'Decyzja w reklamacji', 'Reclamation decision'],
  ['carrier.claims.history.reklamacjaUpheld', 'Reklamacja uznana', 'Reclamation upheld'],
  ['carrier.claims.history.reklamacjaRejected', 'Reklamacja odrzucona', 'Reclamation rejected'],
  ['carrier.claims.csv.amountAfterVerification', 'Kwota po weryfikacji EUR', 'Amount after verification EUR'],
  ['carrier.claims.csv.reklamacjaAmount', 'Reklamacja EUR', 'Reclamation EUR'],
  ['carrier.claims.csv.reklamacjaResult', 'Reklamacja — wynik', 'Reclamation — outcome'],
  ['carrier.claims.csv.reklamacjaResultPending', 'w toku', 'in progress'],
  ['carrier.claims.csv.reklamacjaResultUpheld', 'uznana', 'upheld'],
  ['carrier.claims.csv.reklamacjaResultRejected', 'odrzucona', 'rejected'],
  ['carrier.claims.csv.total', 'Razem zatwierdzono EUR', 'Total approved EUR'],
  ['carrier.claims.detail.reklamacjaOutcome.bannerUznana', 'Reklamacja uznana.', 'Reclamation upheld.'],
  // Unchanged text, new meaning (the decision only).
  ['carrier.claims.csv.amountApproved', 'Kwota zatwierdzona EUR', 'Approved amount EUR'],
];

/** ✕ — nothing reads them any more. */
const CHAIN_REMOVED = [
  'carrier.claims.detail.reklamacjaOutcome.amount',
  'carrier.claims.detail.heroInVerification',
  'carrier.claims.detail.heroApproved',
  'carrier.claims.detail.heroRejected',
  'carrier.claims.detail.hero',
  'carrier.claims.detail.moneyLabelAwaitingAuthorisation',
  'carrier.claims.detail.requestedSmall',
  'carrier.claims.detail.totalBreakdown',
  'carrier.claims.detail.moneyLabelApproved',
  'carrier.claims.detail.moneyLabelCalc',
  'carrier.claims.history.reklamacjaSubmitted',
  'carrier.claims.history.reklamacjaSubmittedNoDate',
  'carrier.claims.history.reklamacjaDecided',
  'carrier.claims.history.reklamacjaDecidedNoDate',
];

describe('the money chain texts', () => {
  it.each(CHAIN)('%s — PL and EN verbatim', (key, plText, enText) => {
    expect(lookup(pl, key)).toBe(plText);
    expect(lookup(en, key)).toBe(enText);
  });

  it.each(CHAIN_REMOVED)('%s — gone from both bundles', (key) => {
    expect(lookup(pl, key)).toBeUndefined();
    expect(lookup(en, key)).toBeUndefined();
  });

  it('one set of amount labels for the strip and the card, in chain order', () => {
    for (const m of [pl, en]) {
      expect(Object.keys(lookup(m, 'carrier.claims.amounts') as Messages)).toEqual([
        'title',
        'requested',
        'afterVerification',
        'approved',
        'reklamacja',
        'approvedInReklamacja',
        'total',
      ]);
    }
  });

  it('no amount in the reklamacja block: no placeholder in its texts', () => {
    for (const m of [pl, en]) {
      const block = lookup(m, 'carrier.claims.detail.reklamacjaOutcome') as Messages;
      for (const [key, text] of Object.entries(block)) {
        expect(String(text), key).not.toMatch(/\{amount\}/);
      }
    }
  });
});
