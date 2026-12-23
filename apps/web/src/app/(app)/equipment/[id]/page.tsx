export default async function EquipmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <main>
      <h1 className="mb-4 text-2xl font-semibold">Equipamento {id}</h1>
      <p className="text-sm text-slate-400">
        Scaffold Fase 6: status consolidado (GET /equipment/:id/status) e
        historico de eventos entram aqui.
      </p>
    </main>
  );
}
