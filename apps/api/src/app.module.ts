import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import configuration from "./config/configuration";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./infra/database/prisma.module";
import { QueueModule } from "./infra/queue/queue.module";
import { RedisModule } from "./infra/redis/redis.module";
import { SecurityModule } from "./common/security/security.module";
import { AuditModule } from "./modules/audit/audit.module";
import { AuthModule } from "./modules/auth/auth.module";
import { EquipmentModule } from "./modules/equipment/equipment.module";
import { EventsModule } from "./modules/events/events.module";
import { IncidentsModule } from "./modules/incidents/incidents.module";
import { IntegrationsModule } from "./modules/integrations/integrations.module";
import { MaintenanceModule } from "./modules/maintenance/maintenance.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { PanelsModule } from "./modules/panels/panels.module";
import { UsersModule } from "./modules/users/users.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    PrismaModule,
    RedisModule,
    QueueModule,
    SecurityModule,
    HealthModule,
    AuthModule,
    UsersModule,
    EquipmentModule,
    EventsModule,
    IncidentsModule,
    PanelsModule,
    IntegrationsModule,
    NotificationsModule,
    MaintenanceModule,
    AuditModule,
  ],
})
export class AppModule {}
