const CARDS = [
  { label: "Equipamentos online", value: "—" },
  { label: "Equipamentos offline", value: "—" },
  { label: "Incidentes P1 ativos", value: "—" },
  { label: "Incidentes P2 ativos", value: "—" },
] as const;

/** Scaffold Fase 6: KPIs reais de GET /api/v1/panels/tv + /metrics/overview. */
export default function DashboardPage() {
  return (
    <main>
      <h1 className="mb-4 text-2xl font-semibold">Visao geral</h1>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {CARDS.map((card) => (
          <div
            key={card.label}
            className="rounded-lg border border-slate-700 bg-slate-900 p-4"
          >
            <p className="text-sm text-slate-400">{card.label}</p>
            <p className="mt-1 text-3xl font-bold">{card.value}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-slate-400">
        Scaffold — conectando a API real na Fase 6 (status, links e incidentes
        recentes aparecem aqui e na rota /tv).
      </p>
    </main>
  );
}
