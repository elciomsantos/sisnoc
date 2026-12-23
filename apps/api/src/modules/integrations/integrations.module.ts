import { Module } from "@nestjs/common";
import {
  IntegrationsController,
  SigavWebhookController,
} from "./integrations.controller";
import { SigavService } from "./sigav/sigav.service";
import { ZabbixService } from "./zabbix/zabbix.service";

@Module({
  controllers: [IntegrationsController, SigavWebhookController],
  providers: [SigavService, ZabbixService],
  exports: [SigavService, ZabbixService],
})
export class IntegrationsModule {}
