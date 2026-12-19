import { useEffect, useRef } from 'react';
import { createStudio } from '../three/createStudio.js';

/** Mounts the Three.js studio. Exposes the studio API through `onReady`. */
export default function Viewer({ onReady, onPresetChange }) {
  const containerRef = useRef(null);
  const presetCb = useRef(onPresetChange);
  presetCb.current = onPresetChange;

  useEffect(() => {
    const studio = createStudio(containerRef.current, {
      onPresetChange: (id) => presetCb.current?.(id),
    });
    onReady?.(studio);
    if (import.meta.env.DEV) window.__studio = studio;
    return () => {
      onReady?.(null);
      studio.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={containerRef} className="absolute inset-0" aria-label="3D view of a 2027 Formula 1 car" role="img" />;
}
