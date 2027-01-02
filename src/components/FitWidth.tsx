import React, { useEffect, useRef, useState } from 'react';

/** Shrinks a fixed-width form so all of it fits the screen. Printing stays full size. */
export const FitWidth: React.FC<{ width: number; children: React.ReactNode }> = ({ width, children }) => {
  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setZoom(Math.min(1, e.contentRect.width / width) || 1));
    watch.observe(el);
    return () => watch.disconnect();
  }, [width]);
  return (
    <div ref={box} className="w-full min-w-0">
      <style>{'@media print{.fit-box{zoom:1!important;width:auto!important;--fit:1!important}}'}</style>
      <div className="fit-box" style={zoom < 1 ? ({ width, zoom, '--fit': zoom } as React.CSSProperties) : undefined}>{children}</div>
    </div>
  );
};
