// `/employee/gps`, the registry
// «Urządzenia GPS» of myfleet trackers (admin + opiekun; no carrier scope —
// the devices are myfleet property). Thin server shell: gates the route, then
// renders the client view (`GpsDevicesView.tsx`, same directory).
//
// Every employee-shell page gates itself server-side, here with
// the registry read right. Not under `(admin)`: the opiekun keeps the page.
// The edge twin is `PATH_PERMISSIONS['/employee/gps']` in `lib/roles.ts` (role
// catalog only); this check also stops a right revoked per user.
// Denied → the shell's «Brak dostępu» page.

import { requirePermission } from '@/lib/auth/server';

import GpsDevicesView from './GpsDevicesView';

export const dynamic = 'force-dynamic';

export default async function GpsDevicesPage() {
  await requirePermission('gps_devices.read', { onDenied: 'forbidden' });
  return <GpsDevicesView />;
}
