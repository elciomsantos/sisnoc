import { IncidentTimeline } from "@/components/incident-timeline";

/** Scaffold Fase 6: detalhe + timeline + acoes ack/resolve/close (operator+). */
export default async function IncidentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <main>
      <h1 className="mb-4 text-2xl font-semibold">Incidente {id}</h1>
      <IncidentTimeline
        items={[
          {
            at: "—",
            action: "created",
            text: "Timeline real (incident_history) na Fase 6.",
          },
        ]}
      />
    </main>
  );
}
