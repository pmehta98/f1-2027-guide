import { CAMERA_PRESETS } from '../three/cameraPresets.js';

export default function CameraBar({ active, onSelect }) {
  return (
    <nav
      className="glass absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full p-1"
      aria-label="Camera presets"
    >
      {CAMERA_PRESETS.map((p) => {
        const isActive = p.id === active;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelect(p.id)}
            aria-pressed={isActive}
            className={[
              'rounded-full px-3.5 py-1.5 text-[12px] font-medium tracking-wide transition-colors duration-200',
              'focus-visible:outline focus-visible:outline-1 focus-visible:outline-zinc-400',
              isActive ? 'bg-white/12 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]' : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200',
            ].join(' ')}
          >
            {p.label}
          </button>
        );
      })}
    </nav>
  );
}
