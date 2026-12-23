export interface NocClientConfig {
  /** Base URL da API NOC, ex.: https://noc.exemplo.local (sem barra final). */
  baseUrl: string;
  /** Token de servico somente-leitura (papel viewer/tv). Nunca logar. */
  token?: string;
  timeoutMs: number;
}

type QueryValue = string | number | undefined;

export class NocApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NocApiError";
  }
}

/**
 * Cliente HTTP somente-leitura (GET) para a API do NOC.
 * Nao acessa o banco diretamente: toda leitura passa pela API /api/v1
 * (SPEC-03), que aplica autenticacao/autorizacao e auditoria.
 */
export class NocClient {
  private readonly baseUrl: string;

  constructor(private readonly config: NocClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
  }

  async get(
    path: string,
    query?: Record<string, QueryValue>,
    options: { authRequired?: boolean } = {},
  ): Promise<unknown> {
    if (options.authRequired !== false && !this.config.token) {
      throw new NocApiError(
        "NOC_API_TOKEN nao configurado: defina um token de servico somente-leitura (papel viewer) no ambiente do servidor MCP.",
      );
    }

    const url = new URL(this.baseUrl + path);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    let response: Response;
    try {
      response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          ...(this.config.token && options.authRequired !== false
            ? { Authorization: `Bearer ${this.config.token}` }
            : {}),
        },
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new NocApiError(
          `Timeout apos ${this.config.timeoutMs} ms ao chamar a API NOC (${url.origin}).`,
        );
      }
      throw new NocApiError(
        `API NOC inacessivel em ${url.origin}. Verifique se o backend esta no ar (health: noc_health_status).`,
      );
    } finally {
      clearTimeout(timer);
    }

    const rawBody = await response.text().catch(() => "");
    let parsed: unknown = rawBody;
    try {
      parsed = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      // Corpo nao-JSON: mantem como texto (truncado abaixo em caso de erro).
    }

    if (!response.ok) {
      const detail =
        parsed !== null &&
        typeof parsed === "object" &&
        "error" in parsed &&
        parsed.error !== null &&
        typeof parsed.error === "object" &&
        "message" in parsed.error &&
        typeof parsed.error.message === "string"
          ? parsed.error.message
          : String(rawBody).slice(0, 300);
      throw new NocApiError(`API NOC retornou HTTP ${response.status}: ${detail}`);
    }

    return parsed;
  }
}
