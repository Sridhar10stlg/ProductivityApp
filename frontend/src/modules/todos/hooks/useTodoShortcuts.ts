import { useEffect, useRef } from 'react';

export const SHORTCUTS: { keys: string; does: string }[] = [
  { keys: 'n', does: 'Add a task (jump to the "Add a task" box)' },
  { keys: '/', does: 'Search (jump to the search box)' },
  { keys: 'j', does: 'Open the next task in the list' },
  { keys: 'k', does: 'Open the previous task in the list' },
  { keys: 'Esc', does: 'Close the task panel' },
  { keys: '?', does: 'Show this list' },
];

interface Options {
  orderedIds: number[]; // task ids in the order they appear on screen
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  onHelp: () => void;
  disabled?: boolean; // for example while the list is in select mode
}

const isTyping = (el: EventTarget | null) => {
  const node = el as HTMLElement | null;
  if (!node || !node.tagName) return false;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName) || node.isContentEditable;
};

// Single-key shortcuts for the To-Do page. They never fire while typing in a field, with a modifier key held,
// or while a dialog or menu is open, so they cannot get in the way of normal use.
export function useTodoShortcuts(opts: Options) {
  const latest = useRef(opts);
  latest.current = opts;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { orderedIds, selectedId, onSelect, onHelp, disabled } = latest.current;
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (isTyping(e.target)) return;
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;

      if (e.key === '?') { e.preventDefault(); onHelp(); return; }
      if (disabled) return;

      if (e.key === 'n') {
        const box = document.querySelector<HTMLInputElement>('input[aria-label="Add a task"]');
        if (box) { e.preventDefault(); box.focus(); }
      } else if (e.key === '/') {
        const box = document.querySelector<HTMLInputElement>('input[aria-label="Search tasks"]');
        if (box) { e.preventDefault(); box.focus(); }
      } else if (e.key === 'Escape') {
        if (selectedId !== null) onSelect(null);
      } else if (e.key === 'j' || e.key === 'k') {
        if (orderedIds.length === 0) return;
        e.preventDefault();
        const at = selectedId === null ? -1 : orderedIds.indexOf(selectedId);
        const next = e.key === 'j' ? Math.min(orderedIds.length - 1, at + 1) : Math.max(0, at === -1 ? 0 : at - 1);
        onSelect(orderedIds[next]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
