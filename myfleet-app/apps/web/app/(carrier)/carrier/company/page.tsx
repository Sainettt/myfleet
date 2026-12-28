'use client';

// «Moja firma» (`/carrier/company`) — the carrier's own company as myfleet keeps it, read-only: Firma ·
// Kontakt · Finanse · Twój opiekun · Flota, «Do uzupełnienia» on the fields
// waiting for myfleet. The reading column `max-w-5xl` on the common left edge.
//
// Branches on the session first (<SessionGate> mounts pages only with a user):
//   - a carrier with an own company (`canReadMyCarrier`) → the subtitle and
//     <MyCompanyView> (`GET /carriers/me`, shared with the rest of the portal);
//   - anyone else in the carrier shell — admin previewing it (no «Moja firma»
//     tab for him) → only the «Podgląd panelu przewoźnika» empty
//     state; <MyCompanyView> is not mounted, so no carrier read fires.

import { useTranslations } from 'next-intl';

import { CarrierPage } from '@/components/carrier/CarrierPage';
import { CarrierPreviewNotice } from '@/components/carrier/CarrierPreviewNotice';
import { MyCompanyView } from '@/components/carrier/MyCompanyView';
import { canReadMyCarrier } from '@/lib/auth/myCarrier';
import { useAuth } from '@/lib/hooks/useAuth';

export default function CarrierCompanyPage() {
  const t = useTranslations('carrier.company');
  const { user } = useAuth();

  if (!user) return null;

  const own = canReadMyCarrier(user);

  return (
    <CarrierPage>
      <div className="max-w-5xl">
        <h1 className="text-2xl font-extrabold tracking-tight text-text">{t('title')}</h1>
        {own ? (
          <>
            <p className="mt-1 text-sm text-text-sub">{t('subtitle')}</p>
            <MyCompanyView />
          </>
        ) : (
          <CarrierPreviewNotice />
        )}
      </div>
    </CarrierPage>
  );
}
