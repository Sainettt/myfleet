import { Module } from '@nestjs/common';

import { PendingMarksRepository } from './pending-marks.repository';
import { PendingMarksService } from './pending-marks.service';

/**
 * State-based clearing of the non-field «Do uzupełnienia» marks
 *  for the modules that cannot import the fleet modules —
 * `DocumentVerificationModule` (approval) and `GpsDevicesModule` (unmount).
 * Provider-only; depends only on the global `PrismaService`.
 */
@Module({
  providers: [PendingMarksService, PendingMarksRepository],
  exports: [PendingMarksService],
})
export class PendingMarksModule {}
