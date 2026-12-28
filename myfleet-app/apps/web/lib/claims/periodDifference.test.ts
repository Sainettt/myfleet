// The declared-vs-recorded dates warning, rendered through the REAL bundles.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTranslator, type AbstractIntlMessages } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { formatWallClockDate } from '@/lib/format/numbers';
import { periodDifferences } from './periodDifference';

const claim = (over: Partial<Parameters<typeof periodDifferences>[0]> = {}) => ({
  dateStart: '2026-11-16T00:00:00.000Z',
  dateEnd: '2026-12-08T00:00:00.000Z',
  origDateStart: null,
  origDateEnd: null,
  delegationActualDepartureAt: '2026-11-16T06:10:00.000Z',
  delegationActualReturnAt: '2026-12-08T23:30:00.000Z',
  ...over,
});

function lines(locale: 'pl' | 'en', over: Parameters<typeof claim>[0]): string[] {
  const file = fileURLToPath(new URL(`../../messages/${locale}.json`, import.meta.url));
  const t = createTranslator({
    locale,
    messages: JSON.parse(readFileSync(file, 'utf8')) as AbstractIntlMessages,
    namespace: 'employee.claims.modal.linkedDelegation.periodDiffers',
    onError: (err) => {
      throw err;
    },
  });
  return periodDifferences(claim(over)).map((d) =>
    t(d.edge, {
      declared: formatWallClockDate(d.declared),
      recorded: formatWallClockDate(d.recorded),
      days: d.days,
    }),
  );
}

describe('periodDifferences', () => {
  it('same days, different hours (even 23:30) ⇒ nothing', () => {
    expect(periodDifferences(claim())).toEqual([]);
  });

  it('no linked outing or no recorded dates ⇒ nothing', () => {
    expect(
      periodDifferences(claim({ delegationActualDepartureAt: null, delegationActualReturnAt: null })),
    ).toEqual([]);
  });

  it('return a week earlier than declared', () => {
    const over = { delegationActualReturnAt: '2026-12-01T15:00:00.000Z' };
    expect(lines('pl', over)).toEqual([
      'Przewoźnik podał koniec okresu 08.12.2026, a weryfikator zapisał zjazd 01.12.2026 (7 dni różnicy).',
    ]);
    expect(lines('en', over)).toEqual([
      'The carrier gave 08.12.2026 as the end of the period, but the verifier recorded the return on 01.12.2026 (7 days apart).',
    ]);
  });

  it('compares what the carrier DECLARED, not the corrected period', () => {
    const over = {
      origDateStart: '2026-11-15T00:00:00.000Z',
      origDateEnd: '2026-12-10T00:00:00.000Z',
    };
    expect(lines('pl', over)).toEqual([
      'Przewoźnik podał początek okresu 15.11.2026, a weryfikator zapisał wyjazd 16.11.2026 (1 dzień różnicy).',
      'Przewoźnik podał koniec okresu 10.12.2026, a weryfikator zapisał zjazd 08.12.2026 (2 dni różnicy).',
    ]);
  });
});
