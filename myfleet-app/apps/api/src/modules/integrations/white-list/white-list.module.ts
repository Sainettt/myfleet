import { Module } from '@nestjs/common';

import { WhiteListController } from './white-list.controller';
import { WhiteListService } from './white-list.service';

/**
 * Biała Lista MF white-list module.
 * Wired into AppModule.
 */
@Module({
  controllers: [WhiteListController],
  providers: [WhiteListService],
  exports: [WhiteListService],
})
export class WhiteListModule {}
