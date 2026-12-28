import { Controller, Get } from '@nestjs/common';

import type { AlertsResponse } from '@myfleet/shared';

import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { AlertsService } from './alerts.service';

/**
 * `GET /api/v1/alerts` — document-expiry alerts approaching or past their date:
 * every dated carrier / vehicle / trailer / driver document (the effective,
 * approved file) plus the fuel card and the driving
 * licence.
 *
 * Read-only, no `@Audit` (it's a derived read); the emails are the separate
 * `document-expiry-alert` cron. Gate:
 * class-level `@RequirePermission('panel.opiekun')` (global
 * `PermissionsGuard`) — held by admin (all) + opiekun (their carriers, scoped
 * in the service). Any other role → 403.
 */
@Controller('alerts')
@RequirePermission('panel.opiekun')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<AlertsResponse> {
    return this.alerts.list(user);
  }
}
