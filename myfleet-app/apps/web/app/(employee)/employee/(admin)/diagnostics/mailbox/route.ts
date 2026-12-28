// Way back to the test mailbox (`/mail/`, served by Caddy next to this app, see
// infra/caddy/myfleet.caddy). Caddy sends a visitor without a valid access
// token here: the middleware renews the session or asks to sign in, and only an
// admin passes its `/employee/diagnostics` gate. The mailbox itself is guarded
// by the api, not by this redirect.

import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export function GET(): never {
  redirect('/mail/');
}
