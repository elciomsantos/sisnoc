/**
 * Seed do banco NOC (Fase 5): papeis, usuarios iniciais, fontes de
 * monitoramento e (opcional) dados de demonstracao.
 * Uso: DATABASE_URL=... SEED_DEMO=true ts-node prisma/seed.ts
 * Senhas: passe SEED_ADMIN_PASSWORD/SEED_OPERATOR_PASSWORD/SEED_VIEWER_PASSWORD
 * (sem elas, gera senha de DEV e avisa — recuse em producao).
 */
import { hash } from "@node-rs/argon2";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const ARGON2_PARAMS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

async function upsertUser(
  username: string,
  email: string,
  fullName: string,
  roleName: "admin" | "operator" | "viewer",
  password: string,
  warnDefault: boolean,
): Promise<void> {
  if (warnDefault) {
    console.warn(
      `[seed] ${username}: usando senha padrao de DEV — defina a env correspondente em producao.`,
    );
  }
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const passwordHash = await hash(password, ARGON2_PARAMS);
  await prisma.user.upsert({
    where: { username },
    update: { passwordHash, roleId: role.id, isActive: true },
    create: { username, email, fullName, passwordHash, roleId: role.id },
  });
  console.log(`[seed] usuario ${username} (${roleName}) pronto`);
}

async function main(): Promise<void> {
  for (const [name, description] of [
    ["admin", "Acesso total, incluindo usuarios, integracoes e auditoria"],
    ["operator", "Ver tudo; equipamentos, ack/resolve/close de incidentes, manutencao"],
    ["viewer", "Somente leitura"],
  ] as const) {
    await prisma.role.upsert({
      where: { name },
      update: { description },
      create: { name, description },
    });
  }
  console.log("[seed] roles prontas (admin, operator, viewer)");

  for (const [name, kind] of [
    ["zabbix", "push"],
    ["prometheus", "pull"],
    ["blackbox", "pull"],
    ["sigav", "webhook"],
    ["manual", "manual"],
    ["api", "push"],
  ] as const) {
    await prisma.monitoringSource.upsert({
      where: { name },
      update: { kind },
      create: { name, kind, isActive: true },
    });
  }
  console.log("[seed] monitoring_sources prontas");

  await upsertUser(
    "admin",
    "admin@noc.local",
    "Administrador",
    "admin",
    process.env.SEED_ADMIN_PASSWORD ?? "sisnoc-admin-dev",
    !process.env.SEED_ADMIN_PASSWORD,
  );
  await upsertUser(
    "operador1",
    "operador1@noc.local",
    "Operador 1",
    "operator",
    process.env.SEED_OPERATOR_PASSWORD ?? "sisnoc-operator-dev",
    !process.env.SEED_OPERATOR_PASSWORD,
  );
  await upsertUser(
    "visualizador1",
    "visualizador1@noc.local",
    "Visualizador 1",
    "viewer",
    process.env.SEED_VIEWER_PASSWORD ?? "sisnoc-viewer-dev",
    !process.env.SEED_VIEWER_PASSWORD,
  );

  if (process.env.SEED_DEMO === "true") {
    for (const [name, category] of [
      ["server", "infra"],
      ["camera", "security"],
      ["dvr", "security"],
      ["switch", "network"],
      ["link", "network"],
      ["db", "infra"],
      ["service", "app"],
    ] as const) {
      await prisma.equipmentType.upsert({
        where: { name },
        update: { category },
        create: { name, category },
      });
    }
    const dc = await prisma.location.upsert({
      where: { code: "DC1" },
      update: {},
      create: { name: "Datacenter 1", code: "DC1" },
    });
    const serverType = await prisma.equipmentType.findUniqueOrThrow({ where: { name: "server" } });
    const cameraType = await prisma.equipmentType.findUniqueOrThrow({ where: { name: "camera" } });

    async function upsertEquipment(input: {
      name: string;
      hostname?: string;
      ip?: string;
      typeId: string;
      externalRef?: string;
    }): Promise<void> {
      const existing = await prisma.equipment.findFirst({ where: { name: input.name } });
      const data = {
        hostname: input.hostname ?? null,
        typeId: input.typeId,
        locationId: dc.id,
        externalRef: input.externalRef ?? null,
        metadata: { demo: true },
      };
      const equipment = existing
        ? await prisma.equipment.update({ where: { id: existing.id }, data })
        : await prisma.equipment.create({ data: { name: input.name, ...data } });
      // ipAddress e Unsupported("INET"): gravavel somente via SQL (SPEC-02).
      if (input.ip) {
        await prisma.$executeRaw`UPDATE equipment SET ip_address = ${input.ip}::inet WHERE id = ${equipment.id}::uuid`;
      }
    }

    await upsertEquipment({
      name: "srv-digifort-cameras-01",
      hostname: "digifort-cam01.exemplo.local",
      ip: "192.0.2.11",
      typeId: serverType.id,
      externalRef: "zabbix:10084",
    });
    await upsertEquipment({
      name: "cam-portaria-01",
      ip: "192.0.2.101",
      typeId: cameraType.id,
      externalRef: "digifort:CAM-001",
    });
    console.log('[seed] demo: equipamentos "zabbix:10084" e "digifort:CAM-001" prontos');
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
