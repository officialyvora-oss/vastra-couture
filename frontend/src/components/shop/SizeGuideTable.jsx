export function SizeGuideTable({ guide }) {
  if (!guide) return null;
  return (
    <div className="space-y-4" data-testid="size-guide-table">
      {guide.columns?.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[var(--gold-line)]">
          <table className="w-full min-w-[360px] text-left text-sm">
            <thead className="bg-[var(--cream)]"><tr>{guide.columns.map((h, i) => <th key={i} className="px-3 py-2.5 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {guide.rows.map((r, ri) => (
                <tr key={ri} className="border-t border-[var(--gold-line)]">
                  {guide.columns.map((_, ci) => <td key={ci} className="px-3 py-2.5">{ci === 0 ? <b className="font-semibold">{r[ci]}</b> : r[ci]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {guide.note && <p className="whitespace-pre-line text-sm text-[var(--muted)]">{guide.note}</p>}
    </div>
  );
}
