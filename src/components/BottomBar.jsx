import { CAMERA_PRESETS } from '../three/cameraPresets.js';

const OVERLAYS = [
  { id: 'ruleColours', label: 'Rule colours' },
  { id: 'xray', label: 'X-ray' },
  { id: 'dimensions', label: 'Dimensions' },
  { id: 'turntable', label: 'Turntable' },
];

const pill = (active) =>
  [
    'rounded-full px-3 py-1.5 text-[12px] font-medium tracking-wide transition-colors duration-200 whitespace-nowrap',
    'focus-visible:outline focus-visible:outline-1 focus-visible:outline-zinc-400',
    active ? 'bg-white/12 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]' : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200',
  ].join(' ');

export default function BottomBar({ preset, onPreset, overlays, onToggle }) {
  return (
    <div className="glass absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full p-1">
      <nav className="flex items-center gap-0.5" aria-label="Camera presets">
        {CAMERA_PRESETS.map((p) => (
          <button key={p.id} type="button" onClick={() => onPreset(p.id)} aria-pressed={p.id === preset} className={pill(p.id === preset)}>
            {p.label}
          </button>
        ))}
      </nav>
      <span className="mx-1 h-5 w-px bg-white/10" aria-hidden />
      <div className="flex items-center gap-0.5" role="group" aria-label="Overlays">
        {OVERLAYS.map((o) => {
          const on = overlays[o.id];
          return (
            <button key={o.id} type="button" onClick={() => onToggle(o.id)} aria-pressed={on} className={`${pill(on)} flex items-center gap-1.5`}>
              <span className={`h-1.5 w-1.5 rounded-full transition-colors ${on ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-zinc-600'}`} />
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
