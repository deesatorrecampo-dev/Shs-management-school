import React, { useState } from 'react';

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

/** "Select all" checkbox with a delete button for whatever is ticked. */
export const SelectionBar: React.FC<{
  pick: ReturnType<typeof useSelection>;
  total: number;
  confirmText: (count: number) => string;
  onDelete: (ids: string[]) => void;
}> = ({ pick, total, confirmText, onDelete }) => total === 0 ? null : (
  <div className="flex flex-wrap items-center justify-between gap-2">
    <label className="flex items-center gap-2 text-xs font-bold text-[#0f2748]">
      <input type="checkbox" className="h-4 w-4 accent-[#14308f]" checked={pick.all} onChange={pick.toggleAll} />
      Select all ({total})
    </label>
    <button type="button" disabled={!pick.selected.length}
      onClick={() => {
        if (!window.confirm(confirmText(pick.selected.length))) return;
        onDelete(pick.selected);
        pick.clear();
      }}
      className="rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-40">
      Delete selected ({pick.selected.length})
    </button>
  </div>
);
