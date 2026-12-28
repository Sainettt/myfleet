'use client';

// Phase 6.4 — <FleetTrailerDetailModal>. Read-only trailer detail modal for the
// planista + dyspozytor fleet tabs. A thin
// wrapper over the generic <EntityDetailModal> — the shell is NOT re-implemented.
//
// Renders from the ENRICHED `TrailerListItem` the panel already holds — NO
// second fetch. Read-only: no `onEdit` ⇒ footer is «Zamknij» only.
// Trailers carry no rates — nothing to exclude beyond the universal rule.
//
// Field-label i18n reuses `trailers.fields.*`; section titles come from
// `fleet.trailer.sections.*`. Dimension/capacity units live in the labels
// («(m)», «(t)»), so the values are bare numbers (same convention).
// The slim item carries `trailerTypeName` flat (no `shortCode`), so the type
// is shown as-is. The «Wymiary» section is omitted when every dimension/
// capacity value is empty. «Certyfikat XL» reads
// «Brak» / «Jest, ważny» / «Jest, nieważny» (<CertXlValue>).

import { Container, Package, PanelTop, Ruler } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { TrailerListItem } from '@myfleet/shared';

import { Badge } from '@/components/ui/Badge';
import { PendingDataBadge } from '@/components/fleet/PendingDataBadge';
import { CertXlValue } from '@/components/trailers/CertXlValue';
import { SecuringCountValue } from '@/components/trailers/SecuringShortfall';
import {
  EntityDetailModal,
  type EntityDetailSection,
} from '@/components/ui/EntityDetailModal';
import {
  boolValue,
  emptyValue,
  monoValue,
  textValue,
} from '@/components/ui/entity-detail-values';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trailer: TrailerListItem | null;
}

export function FleetTrailerDetailModal({
  open,
  onOpenChange,
  trailer,
}: Props) {
  const tFields = useTranslations('trailers.fields');
  const tMats = useTranslations('trailers.carrierMats');
  const tSections = useTranslations('fleet.trailer.sections');
  const tCommon = useTranslations('common');

  if (!trailer) return null;

  // The type is an import placeholder while marked.
  const typePending = trailer.pendingFields.includes('trailerTypeId');

  const yes = tCommon('yes');
  const no = tCommon('no');
  const bool = (v: boolean | null | undefined) => boolValue(v, yes, no);

  // A NON-field mark («Do uzupełnienia» without a
  // field of its own) sits AFTER the row's real value; static here.
  const markedAfter = (key: string, value: ReactNode): ReactNode =>
    trailer.pendingFields.includes(key) ? (
      <span className="flex flex-wrap items-center gap-2">
        {value}
        <PendingDataBadge />
      </span>
    ) : (
      value
    );

  /** Bare numeric value (units live in the field label); em-dash when null. */
  const numValue = (v: number | null | undefined): ReactNode =>
    v != null ? <span className="tabular-nums">{v}</span> : emptyValue();

  const badges: ReactNode = trailer.active ? (
    <Badge variant="success">{tCommon('active')}</Badge>
  ) : (
    <Badge variant="muted">{tCommon('inactive')}</Badge>
  );

  const sections: EntityDetailSection[] = [
    {
      title: tSections('identification'),
      icon: Container,
      rows: [
        { label: tFields('plateNumber'), value: monoValue(trailer.plateNumber) },
        {
          label: tFields('trailerType'),
          // A marked type is the import placeholder: the badge instead.
          value: typePending ? <PendingDataBadge /> : textValue(trailer.trailerTypeName),
        },
      ],
    },
  ];

  // «Wymiary» — omit when every dimension/capacity value is empty.
  const hasDimensions =
    trailer.innerLength != null ||
    trailer.innerWidth != null ||
    trailer.innerHeight != null ||
    trailer.capacity != null ||
    trailer.sideClearance != null;
  if (hasDimensions) {
    sections.push({
      title: tSections('dimensions'),
      icon: Ruler,
      rows: [
        { label: tFields('innerLength'), value: numValue(trailer.innerLength) },
        { label: tFields('innerWidth'), value: numValue(trailer.innerWidth) },
        { label: tFields('innerHeight'), value: numValue(trailer.innerHeight) },
        { label: tFields('capacity'), value: numValue(trailer.capacity) },
        // Metres since stage 13 — bare number, like the dims above.
        {
          label: tFields('sideClearance'),
          value: trailer.pendingFields.includes('sideClearance') ? (
            <PendingDataBadge />
          ) : (
            numValue(trailer.sideClearance)
          ),
        },
      ],
    });
  }

  sections.push({
    title: tSections('roof'),
    icon: PanelTop,
    rows: [
      { label: tFields('liftingRoof'), value: bool(trailer.liftingRoof) },
      { label: tFields('slidingRoof'), value: bool(trailer.slidingRoof) },
      { label: tFields('edscha'), value: bool(trailer.edscha) },
    ],
  });

  sections.push({
    title: tSections('equipment'),
    icon: Package,
    span: 'full',
    rows: [
      // «Tak (N szt.)» + the red «brakuje N do 3» — the
      // same component as the staff / carrier TrailerDetailModal.
      {
        label: tFields('belts'),
        value: <SecuringCountValue flag={trailer.belts} count={trailer.beltsCount} />,
      },
      {
        label: tFields('mats'),
        // The carrier's field, read-only here:
        // «Nie uzupełniono» for `null`, the caption under every state.
        // A count below 3 shows the red shortfall.
        value: (
          <span className="flex flex-col gap-0.5">
            {trailer.mats == null ? (
              <span className="text-text-sub">{tMats('notFilled')}</span>
            ) : (
              <SecuringCountValue flag={trailer.mats} count={trailer.matsCount} />
            )}
            <span className="text-xs text-text-sub">{tMats('staffCaption')}</span>
          </span>
        ),
      },
      {
        label: tFields('beams'),
        value: <SecuringCountValue flag={trailer.beams} count={trailer.beamsCount} />,
      },
      { label: tFields('palletBox'), value: bool(trailer.palletBox) },
      { label: tFields('multilock'), value: bool(trailer.multilock) },
      // Brak / Jest, ważny / Jest, nieważny (red badge).
      {
        label: tFields('certXl'),
        value: markedAfter(
          'certXlFile',
          <CertXlValue certXl={trailer.certXl} certXlValid={trailer.certXlValid} />,
        ),
      },
      {
        label: tFields('notes'),
        value: textValue(trailer.notes),
        fullWidth: true,
      },
    ],
  });

  return (
    <EntityDetailModal
      open={open}
      onOpenChange={onOpenChange}
      title={<span className="font-mono">{trailer.plateNumber}</span>}
      subtitle={typePending ? undefined : trailer.trailerTypeName || undefined}
      badges={badges}
      sections={sections}
    />
  );
}
