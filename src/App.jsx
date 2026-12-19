import { useCallback, useEffect, useState } from 'react';
import Viewer from './components/Viewer.jsx';
import TitleBar from './components/TitleBar.jsx';
import Legend from './components/Legend.jsx';
import StructureBar from './components/StructureBar.jsx';
import BottomBar from './components/BottomBar.jsx';
import CompoundSwitcher from './components/CompoundSwitcher.jsx';
import PartCard from './components/PartCard.jsx';
import { DEFAULT_PRESET } from './three/cameraPresets.js';
import { DEFAULT_DISPLAY } from './three/createStudio.js';
import data from './data/parts.json';

const PARTS = Object.fromEntries(data.parts.map((p) => [p.id, p]));

export default function App() {
  const [studio, setStudio] = useState(null);
  const [preset, setPreset] = useState(DEFAULT_PRESET);
  const [structure, setStructure] = useState(DEFAULT_DISPLAY.structure);
  const [explode, setExplode] = useState(DEFAULT_DISPLAY.explode);
  const [overlays, setOverlays] = useState({ ruleColours: false, xray: false, dimensions: false, turntable: false });
  const [compound, setCompound] = useState(DEFAULT_DISPLAY.compound);
  const [isolate, setIsolate] = useState(null);
  const [hover, setHover] = useState(null); // { partId, x, y }
  const [pinned, setPinned] = useState(null); // { partId, x, y }

  // push UI state into the 3D scene
  useEffect(() => {
    studio?.setDisplay({ structure, explode, ...overlays, compound, isolate, pinned: pinned?.partId ?? null });
  }, [studio, structure, explode, overlays, compound, isolate, pinned]);

  const handleHover = useCallback((info) => setHover(info.partId ? info : null), []);
  const handlePartClick = useCallback((info) => setPinned(info.partId ? info : null), []);
  const toggleOverlay = useCallback((id) => setOverlays((o) => ({ ...o, [id]: !o[id] })), []);

  // drop the card for a part that becomes hidden, ghosted (isolate) or see-through (X-ray)
  useEffect(() => {
    const interactive = (id) => {
      const p = PARTS[id];
      if (!p) return false;
      if (p.layer === 'bodywork' && (structure === 'nobody' || overlays.xray)) return false;
      return !isolate || p.category === isolate;
    };
    setPinned((p) => (p && !interactive(p.partId) ? null : p));
    setHover((h) => (h && !interactive(h.partId) ? null : h));
  }, [structure, isolate, overlays.xray]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setPinned(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const card = pinned ? { ...pinned, pinned: true } : hover ? { ...hover, pinned: false } : null;

  return (
    <main className="relative h-full w-full overflow-hidden bg-studio">
      <Viewer onReady={setStudio} onPresetChange={setPreset} onHover={handleHover} onPartClick={handlePartClick} />
      {/* soft studio vignette */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.55)_100%)]" />
      <TitleBar />
      <StructureBar structure={structure} onStructure={setStructure} explode={explode} onExplode={setExplode} />
      <Legend isolate={isolate} onIsolate={setIsolate} />
      <BottomBar preset={preset} onPreset={(id) => studio?.flyTo(id)} overlays={overlays} onToggle={toggleOverlay} />
      <CompoundSwitcher compound={compound} onCompound={setCompound} />
      <div className="pointer-events-none absolute bottom-6 left-7 hidden max-w-[17rem] select-none xl:block">
        <p className="text-[11px] tracking-wide text-zinc-400">Drag to orbit · Scroll to zoom · Right-drag to pan</p>
        <p className="mt-1 text-[10px] leading-snug text-zinc-600">
          Unofficial visual guide · Based on 2027 FIA Section C Technical Regulations
        </p>
      </div>
      {card && <PartCard key={card.pinned ? `pin-${card.partId}` : 'hover'} {...card} onClose={() => setPinned(null)} />}
    </main>
  );
}
