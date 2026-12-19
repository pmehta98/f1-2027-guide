import { useCallback, useRef, useState } from 'react';
import Viewer from './components/Viewer.jsx';
import TitleBar from './components/TitleBar.jsx';
import Legend from './components/Legend.jsx';
import CameraBar from './components/CameraBar.jsx';
import { DEFAULT_PRESET } from './three/cameraPresets.js';

export default function App() {
  const studioRef = useRef(null);
  const [preset, setPreset] = useState(DEFAULT_PRESET);

  const handleReady = useCallback((studio) => {
    studioRef.current = studio;
  }, []);

  const handleSelect = useCallback((id) => studioRef.current?.flyTo(id), []);

  return (
    <main className="relative h-full w-full overflow-hidden bg-studio">
      <Viewer onReady={handleReady} onPresetChange={setPreset} />
      {/* soft studio vignette */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.55)_100%)]" />
      <TitleBar />
      <Legend />
      <CameraBar active={preset} onSelect={handleSelect} />
      <p className="pointer-events-none absolute bottom-7 left-7 hidden select-none text-[10.5px] tracking-wide text-zinc-600 md:block">
        Drag to orbit · Scroll to zoom · Right-drag to pan
      </p>
    </main>
  );
}
