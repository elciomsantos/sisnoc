"use client";

import { useQuery } from "@tanstack/react-query";
import type { PanelTvSnapshot } from "@noc/contracts";
import { apiGet } from "@/lib/api-client";

/**
 * Scaffold: query desabilitada ate a API real (Fase 6).
 * Na Fase 6: polling curto ou SSE (lib/ws.ts) invalidando esta query.
 */
export function usePanelTv() {
  return useQuery<PanelTvSnapshot>({
    queryKey: ["panels", "tv"],
    queryFn: () => apiGet<PanelTvSnapshot>("/panels/tv"),
    enabled: false,
  });
}
