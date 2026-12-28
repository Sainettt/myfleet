// `/employee/opieka/kontrola`, the
// «Kontrola» tab of the opieka surface. Thin server shell: gates the route,
// then renders the client view (`KontrolaView.tsx`, same directory).
//
// Every employee-shell page gates itself server-side, here with
// the «Moja opieka» permission (the tab belongs to that surface; admin holds
// it too and sees every carrier). The edge twin is
// `PATH_PERMISSIONS['/employee/opieka']` in `lib/roles.ts` (role catalog only —
// it covers this sub-path); this check also stops a right revoked per user. Denied → the shell's «Brak dostępu» page.

import { requirePermission } from '@/lib/auth/server';

import KontrolaView from './KontrolaView';

export const dynamic = 'force-dynamic';

export default async function OpiekaKontrolaPage() {
  await requirePermission('panel.opiekun', { onDenied: 'forbidden' });
  return <KontrolaView />;
}
