import type { PanelTvSnapshot } from "@noc/contracts";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000/api/v1";

/**
 * SSE do painel TV (decisao D5: SSE unico, sem WebSocket no MVP).
 * TODO(Fase 6): endpoint /stream/panels/tv no backend + reconexao/backoff.
 * Retorna a funcao de encerramento (close).
 */
export function subscribePanelTv(
  onSnapshot: (snapshot: PanelTvSnapshot) => void,
): () => void {
  const source = new EventSource(`${API_BASE_URL}/stream/panels/tv`, {
    withCredentials: true,
  });
  source.onmessage = (event) => {
    try {
      onSnapshot(JSON.parse(event.data) as PanelTvSnapshot);
    } catch {
      // Payload invalido: ignora (badge de stale cuida da percepcao).
    }
  };
  return () => source.close();
}
