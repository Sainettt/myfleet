// How many of the carrier's documents alert — item 7 of the carrier «Start», on the SAME threshold as the countdown
// chip of the «Dokumenty» tab: over every catalog type that shows a countdown
// (`countdownEnabled`), the effective approved file of each owner with an
// alert severity (`alertingEffectiveFiles`). Split in two, because the chip
// threshold includes files that have ALREADY expired and «wygasa wkrótce» is
// wrong for them: `expired` (severity `expired`) and `expiring` (any other).
//
// Pure, framework-free, unit-tested (`carrierDocumentsExpiry.test.ts`).

import type { CarrierDocumentsOverviewDto } from '@myfleet/shared';

import { alertingEffectiveFiles, allDocumentTypes, buildDocumentGroups } from './carrierDocumentsModel';

export interface DocumentExpiryCounts {
  /** Effective files past their date. */
  expired: number;
  /** Effective files inside the alert window, not yet expired. */
  expiring: number;
}

export function countAlertingDocuments(data: CarrierDocumentsOverviewDto): DocumentExpiryCounts {
  const counts: DocumentExpiryCounts = { expired: 0, expiring: 0 };
  for (const type of allDocumentTypes(buildDocumentGroups(data))) {
    if (!type.countdownEnabled) continue;
    for (const file of alertingEffectiveFiles(type)) {
      if (file.expirySeverity === 'expired') counts.expired += 1;
      else counts.expiring += 1;
    }
  }
  return counts;
}
