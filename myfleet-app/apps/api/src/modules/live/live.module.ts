import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';

import { LIVE_EVENT_BUS } from './live.constants';
import { LiveController } from './live.controller';
import { InMemoryLiveEventBus } from './live-event-bus';
import { LiveTopicInterceptor } from './live-topic.interceptor';

/**
 * Live updates over SSE — modelled on
 * `common/audit/audit.module.ts`.
 *
 *  - `LIVE_EVENT_BUS` — the in-process bus. Global, so the crons
 *    inject it without importing this module.
 *  - `LiveTopicInterceptor` — `APP_INTERCEPTOR`: publishes the `@LiveTopic`
 *    topics of every successful mutating request. Independent of
 *    its position relative to `AuditInterceptor` (it publishes on `finish`).
 *  - `GET /live/stream` — the stream itself.
 */
@Global()
@Module({
  controllers: [LiveController],
  providers: [
    { provide: LIVE_EVENT_BUS, useClass: InMemoryLiveEventBus },
    { provide: APP_INTERCEPTOR, useClass: LiveTopicInterceptor },
  ],
  exports: [LIVE_EVENT_BUS],
})
export class LiveModule {}
