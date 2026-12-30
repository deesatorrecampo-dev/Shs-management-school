import React, { useLayoutEffect, useRef } from 'react';

/** One line of text that shrinks from `max` px until it fits the width of its container. */
export const FitText: React.FC<{ max: number; className?: string; children: React.ReactNode }> = ({ max, className = '', children }) => {
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const b = box.current;
      const t = text.current;
      if (!b || !t || !b.clientWidth) return;
      t.style.fontSize = `${max}px`;
      if (t.offsetWidth > b.clientWidth) t.style.fontSize = `${Math.floor((max * b.clientWidth * 10) / t.offsetWidth) / 10}px`;
    };
    fit();
    void document.fonts?.ready.then(fit);
    const observer = new ResizeObserver(fit);
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [max, children]);
  return (
    <div ref={box} className={`w-full min-w-0 overflow-hidden ${className}`}>
      <span ref={text} className="inline-block whitespace-nowrap">{children}</span>
    </div>
  );
};
