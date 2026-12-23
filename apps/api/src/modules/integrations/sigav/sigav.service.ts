import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

/**
 * STUB do scaffold.
 * TODO(Fase 7, SPEC-04/decisao D6): cliente outbound Bearer + X-Request-Id,
 * webhook HMAC + janela anti-replay, retry exponencial (2/4/8/16/32s, max 5)
 * via BullMQ, DLQ apos esgotar, logs truncados sem segredos em integration_logs.
 * NUNCA acessar o banco do SIGAV diretamente.
 */
@Injectable()
export class SigavService {
  constructor(private readonly config: ConfigService) {}

  handleWebhook(): never {
    void this.config.get<string>("sigavWebhookSecret");
    throw new ServiceUnavailableException(
      "Webhook SIGAV nao implementado no scaffold — Fase 7 (requer contrato homologado).",
    );
  }

  syncLocations(): never {
    throw new ServiceUnavailableException(
      "Sincronizacao SIGAV nao implementada no scaffold — Fase 7.",
    );
  }
}
