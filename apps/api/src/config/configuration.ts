export default (): Record<string, unknown> => ({
  port: Number.parseInt(process.env.PORT ?? "3000", 10),
  env: process.env.NODE_ENV ?? "development",
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:3001",
  databaseUrl: process.env.DATABASE_URL ?? "",
  redisUrl: process.env.REDIS_URL ?? "",
  // Fase 5 (SPEC-08): JWT RS256, chaves em /run/secrets — nunca defaults em producao.
  jwtPrivateKeyPath: process.env.NOC_JWT_PRIVATE_KEY_PATH ?? "",
  jwtPublicKeyPath: process.env.NOC_JWT_PUBLIC_KEY_PATH ?? "",
  jwtAccessTtlSeconds: Number.parseInt(process.env.NOC_JWT_ACCESS_TTL ?? "900", 10),
  jwtRefreshTtlSeconds: Number.parseInt(process.env.NOC_JWT_REFRESH_TTL ?? "604800", 10),
  // Fase 7 (SPEC-04): integracao SIGAV.
  sigavBaseUrl: process.env.SIGAV_BASE_URL ?? "",
  sigavApiToken: process.env.SIGAV_API_TOKEN ?? "",
  sigavWebhookSecret: process.env.SIGAV_WEBHOOK_SECRET ?? "",
  zabbixApiUrl: process.env.ZBX_API_URL ?? "",
  zabbixApiUser: process.env.ZBX_API_USER ?? "",
  zabbixApiPassword: process.env.ZBX_API_PASSWORD ?? "",
});
