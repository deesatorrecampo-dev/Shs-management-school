import { useState } from 'react';

/** Checkbox selection over the rows on screen; hidden rows are never acted on. */
export function useSelection(visibleIds: string[]) {
  const [picked, setPicked] = useState<string[]>([]);
  const selected = visibleIds.filter((id) => picked.includes(id));
  return {
    selected,
    has: (id: string) => picked.includes(id),
    toggle: (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])),
    all: visibleIds.length > 0 && selected.length === visibleIds.length,
    toggleAll: () => setPicked(selected.length === visibleIds.length ? [] : visibleIds),
    clear: () => setPicked([]),
  };
}
