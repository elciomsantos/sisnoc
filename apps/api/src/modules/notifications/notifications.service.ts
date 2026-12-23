import { Injectable } from "@nestjs/common";
import { QueueService, QUEUE_NAMES } from "../../infra/queue/queue.service";

/**
 * STUB do scaffold (SPEC-08 §8.4).
 * TODO(Fase 7, decisao D8): canais webhook generico + e-mail SMTP no MVP,
 * regras por severidade/papel, retry BullMQ (3 tentativas 5s/30s/2m),
 * registro em notifications. Sem controller publico por desenho.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly queue: QueueService) {}

  notify(incidentId: string): never {
    void incidentId;
    return this.queue.enqueue(QUEUE_NAMES.notifications, "notify", {});
  }
}
