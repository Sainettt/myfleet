import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import {
  ViesCheckBodySchema,
  type ViesCheckBody,
  type ViesLookupResponse,
} from '@myfleet/shared';

import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { ViesService } from './vies.service';
import { NoLiveTopic } from '../../live/live-topic.decorator';

// 10 / min / user for `/integrations/vies/*`
// (the global throttler keys an authenticated request on the user).
const RL = { limit: process.env.NODE_ENV === 'test' ? 1_000 : 10, ttl: 60_000 };

/**
 * `POST /api/v1/integrations/vies/check`  body `{ country, vat }`
 *
 * A read-only lookup. It was `GET /vies/:country/:vat`; the VAT number now
 * travels in the body so it no longer lands in access/proxy logs (2026-09-14
 * logging audit, item 2). Hence `200` and no `@Audit` — nothing is mutated.
 *
 * Auth: admin/opiekun only — this is a carrier-onboarding tool (VAT lookup),
 * gated by the global PermissionsGuard via this class-level
 * `@RequirePermission('integrations.external')`. pracownik
 * does not hold it (narrow claims-only role).
 */
@Controller('integrations/vies')
@RequirePermission('integrations.external')
export class ViesController {
  constructor(private readonly vies: ViesService) {}

  @Post('check')
  @NoLiveTopic('read-only VIES lookup')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: RL })
  async lookup(
    @Body(new ZodValidationPipe(ViesCheckBodySchema)) body: ViesCheckBody,
  ): Promise<ViesLookupResponse> {
    return this.vies.lookup(body.country, body.vat);
  }
}
