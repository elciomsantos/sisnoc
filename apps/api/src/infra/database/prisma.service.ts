import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit(): Promise<void> {
    // Scaffold: nao derruba o boot sem banco (health reporta o estado).
    // TODO(Fase 5): falhar o boot se DATABASE_URL obrigatorio estiver ausente em producao.
    await this.$connect().catch((error: unknown) => {
      this.logger.warn(
        `Prisma nao conectou (banco fora do ar?): ${error instanceof Error ? error.message : "erro desconhecido"}`,
      );
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
