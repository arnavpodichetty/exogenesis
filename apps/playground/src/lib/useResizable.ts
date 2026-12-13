import { useCallback, useState } from 'react';

/** A drag handle that resizes a side panel. `side` is which edge the panel sits on. */
export function useResizable(initial: number, min: number, max: number, side: 'left' | 'right') {
  const [size, setSize] = useState(initial);
  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startSize = size;
      const move = (ev: PointerEvent) => {
        const delta = ev.clientX - startX;
        const next = side === 'left' ? startSize + delta : startSize - delta;
        setSize(Math.min(max, Math.max(min, next)));
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        document.body.classList.remove('resizing');
      };
      document.body.classList.add('resizing');
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    [size, min, max, side],
  );
  return { size, onPointerDown };
}
