import { saveShortcuts } from './storage.js';

export async function reorderShortcuts(shortcuts, draggedId, targetId) {
  if (!draggedId || !targetId || draggedId === targetId) {
    return { shortcuts, reordered: false };
  }

  const fromIndex = shortcuts.findIndex((item) => item.id === draggedId);
  const toIndex = shortcuts.findIndex((item) => item.id === targetId);

  if (fromIndex === -1 || toIndex === -1) {
    return { shortcuts, reordered: false };
  }

  const next = [...shortcuts];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);

  await saveShortcuts(next);
  return { shortcuts: next, reordered: true };
}

export function initDragAndDrop({ gridEl, onReorder }) {
  let draggedShortcutId = null;

  function clearDragHighlights() {
    gridEl.querySelectorAll('.shortcut-card.drag-over').forEach((el) => {
      el.classList.remove('drag-over');
    });
  }

  gridEl.addEventListener('dragstart', (event) => {
    const card = event.target.closest('.shortcut-card[data-shortcut-id]');
    if (!card) {
      return;
    }
    draggedShortcutId = card.dataset.shortcutId;
    card.classList.add('dragging');
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', draggedShortcutId);
    }
  });

  gridEl.addEventListener('dragend', (event) => {
    const card = event.target.closest('.shortcut-card[data-shortcut-id]');
    if (card) {
      card.classList.remove('dragging');
    }
    draggedShortcutId = null;
    clearDragHighlights();
  });

  gridEl.addEventListener('dragover', (event) => {
    const card = event.target.closest('.shortcut-card[data-shortcut-id]');
    if (!card || !draggedShortcutId) {
      return;
    }
    if (card.dataset.shortcutId === draggedShortcutId) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    gridEl.querySelectorAll('.shortcut-card.drag-over').forEach((el) => {
      if (el !== card) {
        el.classList.remove('drag-over');
      }
    });
    card.classList.add('drag-over');
  });

  gridEl.addEventListener('dragleave', (event) => {
    const card = event.target.closest('.shortcut-card[data-shortcut-id]');
    if (!card) {
      return;
    }
    if (!card.contains(event.relatedTarget)) {
      card.classList.remove('drag-over');
    }
  });

  gridEl.addEventListener('drop', async (event) => {
    const card = event.target.closest('.shortcut-card[data-shortcut-id]');
    if (!card) {
      return;
    }
    event.preventDefault();
    const sourceId = draggedShortcutId || (event.dataTransfer && event.dataTransfer.getData('text/plain'));
    const targetId = card.dataset.shortcutId;
    clearDragHighlights();

    if (sourceId && targetId && sourceId !== targetId) {
      await onReorder(sourceId, targetId);
    }
  });
}
