// Phase 7.8 — `/planista/moje-pojazdy` «Moje pojazdy — przebieg». The strictly READ-ONLY multi-carrier weekly km tab for the planista
// — server-scoped to vehicles where they are the planner (potentially many
// carriers, so the carrier grouping kicks in for ≥2 carriers). This is
// the more-presentable sibling of the plain report at
// `/planista/km`. The `(planista)` route-group layout gates access + wraps in
// <RoleShell>; this page delegates to <KmBoardScreen mode="view"> with the
//  chrome, the in-motion filter OFF by default, and carrier grouping on
// (no «Grupuj» for the planista; «Sortuj» and the low-km
// modifier come with every internal board).

import { KmBoardScreen } from '@/components/km/KmBoardScreen';

export const dynamic = 'force-dynamic';

export default function PlanistaMyKmPage() {
  return (
    <KmBoardScreen
      mode="view"
      myKmScope="planista"
      inMotionDefault={false}
      groupDefault="carrier"
    />
  );
}
