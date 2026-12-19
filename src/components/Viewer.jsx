import { useEffect, useRef } from 'react';
import { createStudio } from '../three/createStudio.js';

/** Mounts the Three.js studio and exposes its API through `onReady`. */
export default function Viewer({ onReady, onPresetChange, onHover, onPartClick }) {
  const containerRef = useRef(null);
  const handlers = useRef({});
  handlers.current = { onPresetChange, onHover, onPartClick };

  useEffect(() => {
    const studio = createStudio(containerRef.current, {
      onPresetChange: (id) => handlers.current.onPresetChange?.(id),
      onHover: (info) => handlers.current.onHover?.(info),
      onPartClick: (info) => handlers.current.onPartClick?.(info),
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
