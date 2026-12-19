import data from '../data/parts.json';

const counts = data.parts.reduce((acc, p) => ({ ...acc, [p.category]: (acc[p.category] ?? 0) + 1 }), {});

export default function Legend() {
  return (
    <aside className="glass absolute right-5 top-5 w-60 select-none rounded-xl px-4 py-3.5 sm:right-7 sm:top-6">
      <h2 className="mb-2.5 text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500">FIA component category</h2>
      <ul className="space-y-1.5">
        {data.categories.map((c) => (
          <li key={c.id} className="flex items-center gap-2.5 text-[12px] text-zinc-300">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: c.color, boxShadow: `0 0 8px ${c.color}99` }}
            />
            <span className="flex-1 truncate">{c.label}</span>
            <span className="font-mono text-[10px] text-zinc-500">{c.fiaCode}</span>
            <span className="w-4 text-right font-mono text-[10px] text-zinc-600">{counts[c.id] ?? 0}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
