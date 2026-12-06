import { useLang } from "@/lib/i18n";

const ROWS = [["XS", 32, 26, 35, 44], ["S", 34, 28, 37, 44], ["M", 36, 30, 39, 45], ["L", 38, 32, 41, 45],
  ["XL", 40, 34, 43, 46], ["XXL", 42, 36, 45, 46], ["3XL", 44, 38, 47, 46]];

export function SizeGuideTable() {
  const { lang } = useLang();
  const hi = lang === "hi";
  return (
    <div className="space-y-4" data-testid="size-guide-table">
      <div className="overflow-x-auto rounded-xl border border-[var(--gold-line)]">
        <table className="w-full min-w-[420px] text-left text-sm">
          <thead className="bg-[var(--cream)]">
            <tr>{(hi ? ["साइज़", "बस्ट", "कमर", "हिप", "कुर्ता लंबाई"] : ["Size", "Bust", "Waist", "Hip", "Kurta length"]).map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {ROWS.map((r) => <tr key={r[0]} className="border-t border-[var(--gold-line)]">{r.map((c, i) => <td key={i} className="px-3 py-2.5">{i === 0 ? <b className="font-semibold">{c}</b> : `${c}"`}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-[var(--muted)]">
        {hi ? "माप इंच में हैं (बॉडी मेज़रमेंट)। दो साइज़ के बीच हैं? बड़ा साइज़ लीजिए या व्हाट्सऐप पर पूछिए।" : "All measurements are body measurements in inches. Between two sizes? Go one up, ya WhatsApp pe pooch lijiye."}
      </p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--muted)]">
        <li>{hi ? "बस्ट: छाती के सबसे चौड़े हिस्से पर नापें।" : "Bust: measure around the fullest part of your chest."}</li>
        <li>{hi ? "कमर: नाभि के ठीक ऊपर नापें।" : "Waist: measure around your natural waistline."}</li>
        <li>{hi ? "हिप: कूल्हों के सबसे चौड़े हिस्से पर नापें।" : "Hip: measure around the fullest part of your hips."}</li>
      </ul>
    </div>
  );
}
