export interface TimelineItem {
  at: string;
  action: string;
  text: string;
}

/** Linha do tempo de incident_history (SPEC-07) — scaffold visual. */
export function IncidentTimeline({ items }: { items: TimelineItem[] }) {
  return (
    <ol className="flex flex-col gap-3">
      {items.map((item, index) => (
        <li
          key={`${item.at}-${index}`}
          className="rounded border border-slate-700 bg-slate-900 p-3"
        >
          <p className="text-xs text-slate-400">
            {item.at} · {item.action}
          </p>
          <p className="mt-1 text-sm">{item.text}</p>
        </li>
      ))}
    </ol>
  );
}
