// Phase 7.8 — `/dyspozytor/moje-pojazdy` «Moje pojazdy — przebieg». The strictly READ-ONLY multi-carrier weekly km tab for the
// dyspozytor — server-scoped to the vehicles of all his teams (potentially many
// carriers, so the carrier grouping kicks in for ≥2 carriers). Teams T3:
// he may be in several teams, so the subtitle says «Twojego zespołu» / «Twoich
// zespołów» by the count of `me.teams` (in <KmBoardScreen>). This is
// the more-presentable sibling of the plain report at
// `/dyspozytor/km`. The `(dyspozytor)` route-group layout gates access + wraps
// in <RoleShell>; this page delegates to <KmBoardScreen mode="view"> with the
//  chrome, the in-motion filter OFF by default, and carrier grouping on
// (no «Grupuj» for the dyspozytor; «Sortuj» and the low-km
// modifier come with every internal board).

import { KmBoardScreen } from '@/components/km/KmBoardScreen';

export const dynamic = 'force-dynamic';

export default function DyspozytorMyKmPage() {
  return (
    <KmBoardScreen
      mode="view"
      myKmScope="dyspozytor"
      inMotionDefault={false}
      groupDefault="carrier"
    />
  );
}
