const MODES = [
  { id: 'assembled', label: 'Assembled' },
  { id: 'nobody', label: 'No bodywork' },
  { id: 'exploded', label: 'Exploded' },
];

export default function StructureBar({ structure, onStructure, explode, onExplode }) {
  const pct = Math.round(explode * 100);
  return (
    <div className="absolute left-1/2 top-5 flex -translate-x-1/2 items-center gap-2 sm:top-6">
      <div className="glass flex items-center gap-1 rounded-full p-1" role="radiogroup" aria-label="Structure">
        {MODES.map((m) => {
          const active = structure === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onStructure(m.id)}
              className={[
                'rounded-full px-3.5 py-1.5 text-[12px] font-medium tracking-wide transition-colors duration-200',
                'focus-visible:outline focus-visible:outline-1 focus-visible:outline-zinc-400',
                active ? 'bg-white/12 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]' : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200',
              ].join(' ')}
            >
              {m.label}
            </button>
          );
        })}
      </div>
      <div
        className={[
          'glass flex items-center gap-3 overflow-hidden rounded-full px-4 transition-all duration-300',
          structure === 'exploded' ? 'h-[38px] w-56 opacity-100' : 'pointer-events-none h-[38px] w-0 px-0 opacity-0',
        ].join(' ')}
        aria-hidden={structure !== 'exploded'}
      >
        <label htmlFor="explode" className="shrink-0 text-[11px] text-zinc-400">
          Explode
        </label>
        <input
          id="explode"
          type="range"
          min="0"
          max="100"
          value={pct}
          onChange={(e) => onExplode(Number(e.target.value) / 100)}
          className="studio-range min-w-0 flex-1"
          style={{ '--fill': `${pct}%` }}
          tabIndex={structure === 'exploded' ? 0 : -1}
        />
        <span className="w-8 shrink-0 text-right font-mono text-[11px] text-zinc-300">{pct}%</span>
      </div>
    </div>
  );
}
