import { Injectable, ServiceUnavailableException } from "@nestjs/common";

/** Filas BullMQ previstas (SPEC-08): retry/DLQ de integracoes e notificacoes. */
export const QUEUE_NAMES = {
  sigavOutbound: "sigav-outbound",
  notifications: "notifications",
  digifortPoll: "digifort-poll",
} as const;
export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

/**
 * STUB do scaffold.
 * TODO(Fase 5/7): BullMQ sobre RedisService — jobs com retry/backoff,
 * DLQ `dlq:*` e alerta ao operador apos esgotar tentativas (decisao D6).
 */
@Injectable()
export class QueueService {
  enqueue(_queue: QueueName, _job: string, _payload: unknown): never {
    throw new ServiceUnavailableException(
      "Filas BullMQ ainda nao ligadas (scaffold Fase 5/7).",
    );
  }
}
