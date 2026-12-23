/**
 * Painel TV (SPEC-07 §7.2/SPEC-06): fullscreen 1080p, sem navegacao,
 * acesso somente-leitura papel `tv` via cookie (decisao D4) e atualizacao
 * por SSE (decisao D5) — scaffold; dados reais na Fase 6/8.
 */
export default function TvPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-black p-8 text-center">
      <h1 className="text-4xl font-bold">NOC — Estado geral</h1>
      <p className="text-xl text-slate-300">
        Incidentes P1/P2, links e equipamentos aparecem aqui em tempo real.
      </p>
      <p className="text-sm text-slate-500">
        Scaffold Fase 6 · atualizacao automatica via SSE · badge de dados
        desatualizados quando o snapshot passar de 60s.
      </p>
    </main>
  );
}
