import { Module } from '@nestjs/common';

import { KmCalcService } from './km-calc.service';

/**
 * Phase 3 — km-calc module.
 *
 * Thin Nest wrapper around the pure-TS engine in `@myfleet/shared`
 * (`domain/km-calc.ts`). Loads the `WeeklyLimit` rows of the ISO weeks a
 * period touches + the `AppConfig` fallbacks from Postgres and delegates the
 * math to `calcKmGwarant` (limits per ISO week since 2026-10-29).
 *
 * Exported so `ClaimsModule` can inject it directly — no controller of its
 * own (preview is exposed via `POST /claims/preview`).
 */
@Module({
  providers: [KmCalcService],
  exports: [KmCalcService],
})
export class KmCalcModule {}
