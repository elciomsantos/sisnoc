const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000/api/v1";

/**
 * Cliente tipado minimo (SPEC-07 §7.1). TODO(Fase 6): refresh automatico
 * em 401 (cookie httpOnly), correlacao X-Request-Id e erros no padrao
 * { error: { code, message, details } } da SPEC-03.
 */
export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`API NOC HTTP ${response.status} em ${path}`);
  }
  return (await response.json()) as T;
}
