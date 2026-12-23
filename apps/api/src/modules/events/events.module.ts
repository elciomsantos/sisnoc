import { Module } from "@nestjs/common";
import { EventsController, MetricsController } from "./events.controller";
import { EventsService } from "./events.service";

@Module({
  controllers: [EventsController, MetricsController],
  providers: [EventsService],
  exports: [EventsService],
})
export class EventsModule {}
