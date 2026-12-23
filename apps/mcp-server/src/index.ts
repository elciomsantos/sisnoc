import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { NocClient } from "./noc-client.js";
import { registerNocTools } from "./tools.js";

function envOr(name: string, fallback: string): string {
  const value = process.env[name]?.trim();
  return value ? value : fallback;
}

function createServer(): McpServer {
  const timeoutMs = Number.parseInt(envOr("NOC_API_TIMEOUT_MS", "15000"), 10);
  const client = new NocClient({
    baseUrl: envOr("NOC_API_BASE_URL", "http://localhost:3000"),
    token: process.env.NOC_API_TOKEN?.trim() || undefined,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 15000,
  });

  const server = new McpServer({ name: "noc-mcp-server", version: "0.1.0" });
  registerNocTools(server, client);
  return server;
}

// stdout e o canal do protocolo MCP/stdio: logs sempre em stderr.
console.error("noc-mcp-server: tools somente-leitura registradas (noc_*); aguardando em stdio");
void serveStdio(createServer);
