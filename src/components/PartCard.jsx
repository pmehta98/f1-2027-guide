import { useLayoutEffect, useRef, useState } from 'react';
import data from '../data/parts.json';

const PARTS = Object.fromEntries(data.parts.map((p) => [p.id, p]));
const CATEGORIES = Object.fromEntries(data.categories.map((c) => [c.id, c]));
const FREEDOM_LEVELS = ['None', 'Minimal', 'Moderate', 'Substantial', 'High'];
const GAP = 18;
const MARGIN = 12;

function FreedomGauge({ score, color }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-500">Team design freedom</span>
        <span className="text-[11px] font-medium text-zinc-200">{FREEDOM_LEVELS[score]}</span>
      </div>
      <div className="flex gap-1" role="meter" aria-valuemin={0} aria-valuemax={4} aria-valuenow={score} aria-label="Team design freedom">
        {FREEDOM_LEVELS.map((lvl, i) => {
          const on = score > 0 && i <= score;
          const isZero = score === 0 && i === 0;
          return (
            <span
              key={lvl}
              className="h-1.5 flex-1 rounded-full"
              style={{
                backgroundColor: on ? color : isZero ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.08)',
                boxShadow: on ? `0 0 6px ${color}66` : undefined,
              }}
            />
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[9.5px] text-zinc-600">
        <span>None</span>
        <span>High</span>
      </div>
    </div>
  );
}

export default function PartCard({ partId, x, y, pinned, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: x + GAP, top: y + GAP });
  const part = PARTS[partId];
  const cat = part && CATEGORIES[part.category];

  // keep the card on screen: flip to the other side of the cursor when it would overflow
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = x + GAP;
    let top = y + GAP;
    if (left + width > vw - MARGIN) left = x - GAP - width;
    if (top + height > vh - MARGIN) top = Math.max(MARGIN, vh - MARGIN - height);
    left = Math.max(MARGIN, left);
    setPos({ left, top });
  }, [x, y, partId]);

  if (!part) return null;

  return (
    <div
      ref={ref}
      className={[
        'glass fixed z-20 w-[22rem] rounded-xl p-4 text-zinc-300 shadow-2xl',
        pinned ? 'pointer-events-auto' : 'pointer-events-none',
      ].join(' ')}
      style={{ left: pos.left, top: pos.top, background: 'rgba(12, 14, 18, 0.82)' }}
      role={pinned ? 'dialog' : 'tooltip'}
      aria-label={part.name}
    >
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cat.color, boxShadow: `0 0 8px ${cat.color}` }} />
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: cat.color }}>
          {cat.label}
        </span>
        <span className="rounded bg-white/6 px-1.5 py-px font-mono text-[10px] text-zinc-400">{cat.fiaCode}</span>
        <span className="flex-1" />
        {pinned ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-m-1 rounded-md p-1 text-zinc-500 transition-colors hover:bg-white/10 hover:text-zinc-200"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
              <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        ) : (
          <span className="text-[10px] text-zinc-500">Click to pin</span>
        )}
      </div>

      <h3 className="mt-2 text-[17px] font-semibold leading-tight text-white">{part.name}</h3>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-zinc-300">{part.summary}</p>

      {part.newFor2027 && (
        <div className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/8 px-3 py-2">
          <span className="inline-block rounded bg-amber-400 px-1.5 py-px text-[9.5px] font-bold uppercase tracking-[0.12em] text-black">
            New for 2027
          </span>
          <p className="mt-1.5 text-[12px] leading-snug text-amber-100/90">{part.newFor2027}</p>
        </div>
      )}

      <div className="mt-3 border-t border-white/8 pt-3">
        <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-500">Who makes it</span>
        <p className="mt-1 text-[12px] leading-snug text-zinc-300">{part.whoMakesIt}</p>
      </div>

      <div className="mt-3">
        <FreedomGauge score={part.freedomScore} color={cat.color} />
      </div>

      <div className="mt-3 border-t border-white/8 pt-3">
        <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-500">FIA regulations</span>
        <ul className="mt-1.5 space-y-1.5">
          {part.rules.map((r) => (
            <li key={r} className="flex gap-2 text-[11.5px] leading-snug text-zinc-400">
              <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ backgroundColor: cat.color }} />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
