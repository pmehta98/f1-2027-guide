import { TYRE_COMPOUNDS } from '../three/createStudio.js';

export default function CompoundSwitcher({ compound, onCompound }) {
  return (
    <div className="glass absolute bottom-6 right-5 flex items-center gap-1 rounded-full p-1 sm:right-7" role="radiogroup" aria-label="Tyre compound">
      <span className="pl-2.5 pr-1 text-[10px] uppercase tracking-[0.16em] text-zinc-500">Tyres</span>
      {Object.entries(TYRE_COMPOUNDS).map(([id, c]) => {
        const active = compound === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onCompound(id)}
            className={[
              'flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] font-medium transition-colors',
              'focus-visible:outline focus-visible:outline-1 focus-visible:outline-zinc-400',
              active ? 'bg-white/12 text-white' : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200',
            ].join(' ')}
          >
            <span className="h-2.5 w-2.5 rounded-full ring-2 ring-black/40" style={{ backgroundColor: c.color }} />
            {c.label}
          </button>
        );
      })}
    </div>
  );
}
