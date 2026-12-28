/**
 * Polish labels of the carrier / fleet documents for the document mails
 * (`document-rejected-carrier`; the stage-5 expiry digests read the same
 * table). ONE dictionary in the api — the wording is the web's
 * `opieka.documents.category.*` / `type.*`, so the
 * mail names a document exactly like the «Dokumenty» tab and the
 * verification queue do. The alerts module carries no labels (the web
 * localises `docType` itself), hence this table lives next to the templates.
 *
 * Fleet entities: a tractor by `formatVehicleLabel` («WX 11113 · 117», the
 * plate alone without a side number; the 2026-07-07
 * «never the side number» rule of the spec is superseded), a trailer by plate, a
 * driver by full name.
 */
import type {
  DocumentCategoryOf,
  DocumentKind,
} from '@myfleet/shared';

/** «Rodzaj» of a document, per (kind, category). */
export const DOCUMENT_TYPE_LABELS: {
  readonly [K in DocumentKind]: Readonly<Record<DocumentCategoryOf<K>, string>>;
} = {
  carrier: {
    insurance: 'Ubezpieczenie/OCP',
    license: 'Licencja',
    kreptd: 'KREPTD',
    cabotage_de_insurance: 'Ubezpieczenie kabotażowe DE',
    ceidg: 'CEIDG',
    krs: 'KRS',
    // The web's `category.foreign`.
    foreign: 'Rejestr zagraniczny',
    other: 'Inne',
  },
  vehicle: {
    gps: 'Umowa GPS',
    agreement: 'Porozumienie',
  },
  trailer: {
    cert_xl: 'Certyfikat XL',
  },
  driver: {
    adr: 'Świadectwo ADR kierowcy',
  },
};

/** The fleet kinds — the ones whose document belongs to an entity. */
export type FleetDocumentKind = Exclude<DocumentKind, 'carrier'>;

/** Field label of the entity row of a fleet document («Ciągnik» → vehicle label, …). */
export const DOCUMENT_ENTITY_LABELS: Readonly<Record<FleetDocumentKind, string>> = {
  vehicle: 'Ciągnik',
  trailer: 'Naczepa',
  driver: 'Kierowca',
};

/** The «Rodzaj» label of one document. */
export function documentTypeLabel<K extends DocumentKind>(
  kind: K,
  category: DocumentCategoryOf<K>,
): string {
  const labels: Readonly<Record<string, string>> = DOCUMENT_TYPE_LABELS[kind];
  // A stray category (impossible for typed callers) falls back to the raw key.
  return labels[category] ?? category;
}

/** ISO `YYYY-MM-DD` → `dd.MM.yyyy` (string surgery — no `Date`, no timezone). */
export function plDateFromIso(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return y && m && d ? `${d}.${m}.${y}` : iso;
}
