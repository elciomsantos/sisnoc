import type { Paginated, PaginationQuery } from "@noc/contracts";

/** Pagina vazia no formato da SPEC-03 (padrao 50, max 200) — scaffold Fase 5. */
export function emptyPage<T>(query: PaginationQuery): Paginated<T> {
  return {
    items: [],
    page: query.page ?? 1,
    pageSize: Math.min(query.pageSize ?? 50, 200),
    total: 0,
  };
}
