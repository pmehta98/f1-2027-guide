import data from '../data/parts.json';

const counts = data.parts.reduce((acc, p) => ({ ...acc, [p.category]: (acc[p.category] ?? 0) + 1 }), {});

export default function Legend({ isolate, onIsolate }) {
  return (
    <aside className="glass absolute right-5 top-5 w-[17.5rem] select-none rounded-xl px-3 py-3 sm:right-7 sm:top-6">
      <div className="mb-2 flex items-center justify-between px-1.5">
        <h2 className="text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500">FIA component category</h2>
        {isolate && (
          <button type="button" onClick={() => onIsolate(null)} className="text-[10px] text-zinc-400 hover:text-zinc-200">
            Clear
          </button>
        )}
      </div>
      <ul className="space-y-0.5">
        {data.categories.map((c) => {
          const active = isolate === c.id;
          const dimmed = isolate && !active;
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onIsolate(active ? null : c.id)}
                aria-pressed={active}
                title={active ? 'Show all parts' : `Isolate ${c.label} parts`}
                className={[
                  'flex w-full items-center gap-2.5 rounded-md px-1.5 py-1 text-left text-[12px] transition-colors',
                  active ? 'bg-white/10 text-white' : 'text-zinc-300 hover:bg-white/5',
                  dimmed ? 'opacity-40 hover:opacity-80' : '',
                ].join(' ')}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.color, boxShadow: `0 0 8px ${c.color}99` }} />
                <span className="flex-1 whitespace-nowrap">{c.label}</span>
                <span className="font-mono text-[10px] text-zinc-500">{c.fiaCode}</span>
                <span className="w-4 text-right font-mono text-[10px] text-zinc-600">{counts[c.id] ?? 0}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
