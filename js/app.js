import { loadAppState, DEFAULT_PREFERENCES } from './storage.js';
import {
  addShortcut,
  updateShortcut,
  deleteShortcut,
  validateAndNormalizeUrl,
  validateIconUrl,
  initFaviconCache,
  getFaviconCandidates,
  getCachedFaviconUrl,
  setCachedFaviconUrl,
  evictCachedFaviconUrl,
  getFallbackAvatar
} from './shortcuts.js';
import { reorderShortcuts, initDragAndDrop } from './dragdrop.js';

const state = {
  shortcuts: [],
  preferences: { ...DEFAULT_PREFERENCES },
  pendingConfirmAction: null,
  openMenuCardId: null
};

let iconRenderCounter = 0;
let previewDebounceTimer = null;

const dom = {};

function cacheDom() {
  dom.emptyState = document.getElementById('empty-state');
  dom.shortcutsGrid = document.getElementById('shortcuts-grid');

  // Shortcut modal
  dom.shortcutModal = document.getElementById('shortcut-modal');
  dom.shortcutModalTitle = document.getElementById('shortcut-modal-title');
  dom.shortcutForm = document.getElementById('shortcut-form');
  dom.shortcutIdInput = document.getElementById('shortcut-id-input');
  dom.shortcutNameInput = document.getElementById('shortcut-name-input');
  dom.shortcutUrlInput = document.getElementById('shortcut-url-input');
  dom.shortcutIconInput = document.getElementById('shortcut-icon-input');
  dom.shortcutIconPreview = document.getElementById('shortcut-icon-preview');
  dom.shortcutFormError = document.getElementById('shortcut-form-error');

  // Confirm modal
  dom.confirmModal = document.getElementById('confirm-modal');
  dom.confirmModalTitle = document.getElementById('confirm-modal-title');
  dom.confirmModalMessage = document.getElementById('confirm-modal-message');
  dom.confirmModalSubmit = document.getElementById('confirm-modal-submit');

  dom.toastContainer = document.getElementById('toast-container');
}

function createSvgIcon(paths, viewBox = '0 0 24 24', circles = []) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  for (const d of paths) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }

  for (const c of circles) {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', String(c.cx));
    circle.setAttribute('cy', String(c.cy));
    circle.setAttribute('r', String(c.r));
    if (c.fill) {
      circle.setAttribute('fill', c.fill);
    }
    svg.appendChild(circle);
  }

  return svg;
}

function showToast(message, isError = false) {
  const toast = document.createElement('div');
  toast.className = isError ? 'toast error' : 'toast';

  const dot = document.createElement('span');
  dot.className = 'toast-accent';
  const text = document.createElement('span');
  text.textContent = message;

  toast.appendChild(dot);
  toast.appendChild(text);
  dom.toastContainer.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, 2600);
}

function closeOpenCardMenus() {
  state.openMenuCardId = null;
  dom.shortcutsGrid.querySelectorAll('.shortcut-card.menu-open').forEach((card) => {
    card.classList.remove('menu-open');
    const btn = card.querySelector('.card-menu-btn');
    const dropdown = card.querySelector('.card-menu-dropdown');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    if (dropdown) dropdown.classList.add('hidden');
  });
}

function toggleCardMenu(card, shortcutId) {
  const isAlreadyOpen = state.openMenuCardId === shortcutId;
  closeOpenCardMenus();

  if (isAlreadyOpen) {
    return;
  }

  state.openMenuCardId = shortcutId;
  card.classList.add('menu-open');
  const btn = card.querySelector('.card-menu-btn');
  const dropdown = card.querySelector('.card-menu-dropdown');
  if (btn) btn.setAttribute('aria-expanded', 'true');
  if (dropdown) dropdown.classList.remove('hidden');
}

function openModal(modalEl, focusEl = null) {
  closeOpenCardMenus();
  modalEl.classList.remove('hidden');
  if (focusEl) {
    window.requestAnimationFrame(() => focusEl.focus());
  }
}

function closeModal(modalEl) {
  modalEl.classList.add('hidden');
  if (modalEl === dom.confirmModal) {
    state.pendingConfirmAction = null;
  }
}

function closeAllModals() {
  [dom.shortcutModal, dom.confirmModal].forEach((m) => closeModal(m));
}

function renderAvatarElement(container, name) {
  container.textContent = '';
  const { letter, color } = getFallbackAvatar(name);
  const avatar = document.createElement('span');
  avatar.className = 'shortcut-fallback-avatar';
  avatar.style.backgroundColor = color;
  avatar.textContent = letter;
  container.appendChild(avatar);
}

function renderShortcutIcon(container, { name, url, iconUrl }) {
  iconRenderCounter += 1;
  const renderToken = String(iconRenderCounter);
  container.dataset.iconRenderId = renderToken;

  renderAvatarElement(container, name);

  const normalizedUrl = url || '';
  const customIconUrl = (iconUrl || '').trim();
  const candidates = getFaviconCandidates({ url: normalizedUrl, iconUrl: customIconUrl });

  if (candidates.length === 0) {
    return;
  }

  const cachedUrl = !customIconUrl && normalizedUrl ? getCachedFaviconUrl(normalizedUrl) : '';

  function tryCandidate(index) {
    if (container.dataset.iconRenderId !== renderToken || index >= candidates.length) {
      return;
    }

    const candidateUrl = candidates[index];
    const img = document.createElement('img');
    img.className = 'shortcut-favicon';
    img.alt = '';
    img.referrerPolicy = 'no-referrer';

    function handleFailure() {
      if (container.dataset.iconRenderId !== renderToken) {
        return;
      }
      if (cachedUrl && candidateUrl === cachedUrl && normalizedUrl) {
        evictCachedFaviconUrl(normalizedUrl);
      }
      tryCandidate(index + 1);
    }

    img.addEventListener('load', () => {
      if (container.dataset.iconRenderId !== renderToken) {
        return;
      }
      if (img.naturalWidth === 0) {
        handleFailure();
        return;
      }
      if (normalizedUrl && candidateUrl !== customIconUrl) {
        setCachedFaviconUrl(normalizedUrl, candidateUrl);
      }
      container.textContent = '';
      container.appendChild(img);
    });

    img.addEventListener('error', handleFailure);
    img.src = candidateUrl;
  }

  tryCandidate(0);
}

function updateShortcutPreview() {
  const name = dom.shortcutNameInput.value.trim() || dom.shortcutUrlInput.value.trim() || '?';
  const rawUrl = dom.shortcutUrlInput.value.trim();
  const rawIconUrl = dom.shortcutIconInput.value.trim();

  let previewUrl = '';
  if (rawUrl) {
    try {
      previewUrl = validateAndNormalizeUrl(rawUrl);
    } catch {
      previewUrl = '';
    }
  }

  let validIconUrl = '';
  if (rawIconUrl) {
    try {
      validIconUrl = validateIconUrl(rawIconUrl);
    } catch {
      validIconUrl = '';
    }
  }

  if (!validIconUrl && !previewUrl) {
    iconRenderCounter += 1;
    dom.shortcutIconPreview.dataset.iconRenderId = String(iconRenderCounter);
    dom.shortcutIconPreview.textContent = '';
    const letter = document.createElement('span');
    letter.className = 'icon-preview-letter';
    letter.textContent = name.charAt(0).toUpperCase() || '?';
    dom.shortcutIconPreview.appendChild(letter);
    return;
  }

  renderShortcutIcon(dom.shortcutIconPreview, {
    name,
    url: previewUrl,
    iconUrl: validIconUrl
  });
}

function scheduleShortcutPreviewUpdate() {
  if (previewDebounceTimer) {
    window.clearTimeout(previewDebounceTimer);
  }
  previewDebounceTimer = window.setTimeout(() => {
    previewDebounceTimer = null;
    updateShortcutPreview();
  }, 250);
}

function openShortcutUrl(rawUrl) {
  let safeUrl;
  try {
    safeUrl = validateAndNormalizeUrl(rawUrl);
  } catch (error) {
    showToast(error.message || 'Invalid website URL.', true);
    return;
  }

  if (typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.create === 'function') {
    try {
      const maybePromise = chrome.tabs.create({ url: safeUrl });
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          showToast('Unable to open website in a new tab.', true);
        });
      }
    } catch {
      showToast('Unable to open website in a new tab.', true);
    }
    return;
  }

  window.open(safeUrl, '_blank', 'noopener,noreferrer');
}

function createMenuOption(label, iconPaths, onClick, isDanger = false) {
  const item = document.createElement('button');
  item.type = 'button';
  item.className = isDanger ? 'card-menu-item danger' : 'card-menu-item';
  item.setAttribute('role', 'menuitem');
  item.appendChild(createSvgIcon(iconPaths));

  const span = document.createElement('span');
  span.textContent = label;
  item.appendChild(span);

  item.addEventListener('click', (event) => {
    event.stopPropagation();
    closeOpenCardMenus();
    onClick();
  });

  return item;
}

function buildShortcutCard(shortcut) {
  const card = document.createElement('article');
  card.className = 'shortcut-card';
  card.setAttribute('role', 'listitem');
  card.setAttribute('tabindex', '0');
  card.setAttribute('draggable', 'true');
  card.dataset.shortcutId = shortcut.id;
  card.title = `${shortcut.name} (${shortcut.url})`;

  const menuBtn = document.createElement('button');
  menuBtn.type = 'button';
  menuBtn.className = 'card-menu-btn';
  menuBtn.title = `Options for ${shortcut.name}`;
  menuBtn.setAttribute('aria-label', `Options for ${shortcut.name}`);
  menuBtn.setAttribute('aria-haspopup', 'menu');
  menuBtn.setAttribute('aria-expanded', 'false');
  menuBtn.appendChild(
    createSvgIcon([], '0 0 24 24', [
      { cx: 12, cy: 5, r: 1.5, fill: 'currentColor' },
      { cx: 12, cy: 12, r: 1.5, fill: 'currentColor' },
      { cx: 12, cy: 19, r: 1.5, fill: 'currentColor' }
    ])
  );
  menuBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleCardMenu(card, shortcut.id);
  });

  const dropdown = document.createElement('div');
  dropdown.className = 'card-menu-dropdown hidden';
  dropdown.setAttribute('role', 'menu');

  dropdown.appendChild(
    createMenuOption(
      'Open in new tab',
      ['M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', 'M15 3h6v6', 'M10 14L21 3'],
      () => openShortcutUrl(shortcut.url)
    )
  );
  dropdown.appendChild(
    createMenuOption(
      'Edit shortcut',
      ['M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7', 'M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z'],
      () => openShortcutModal(shortcut)
    )
  );
  dropdown.appendChild(
    createMenuOption(
      'Delete shortcut',
      ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
      () => promptDeleteShortcut(shortcut),
      true
    )
  );

  const iconWrap = document.createElement('div');
  iconWrap.className = 'shortcut-icon-wrap';
  renderShortcutIcon(iconWrap, shortcut);

  const nameEl = document.createElement('div');
  nameEl.className = 'shortcut-name';
  nameEl.textContent = shortcut.name;

  card.appendChild(menuBtn);
  card.appendChild(dropdown);
  card.appendChild(iconWrap);
  card.appendChild(nameEl);

  card.addEventListener('click', (event) => {
    if (event.target.closest('.card-menu-btn') || event.target.closest('.card-menu-dropdown')) {
      return;
    }
    if (state.openMenuCardId) {
      closeOpenCardMenus();
      return;
    }
    openShortcutUrl(shortcut.url);
  });

  card.addEventListener('auxclick', (event) => {
    if (event.button === 1 && !event.target.closest('.card-menu-btn') && !event.target.closest('.card-menu-dropdown')) {
      event.preventDefault();
      if (state.openMenuCardId) {
        closeOpenCardMenus();
        return;
      }
      openShortcutUrl(shortcut.url);
    }
  });

  card.addEventListener('keydown', (event) => {
    if (event.target !== card || event.repeat) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openShortcutUrl(shortcut.url);
    }
  });

  return card;
}

function buildAddShortcutTile() {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.id = 'add-shortcut-tile';
  tile.className = 'add-shortcut-tile';
  tile.setAttribute('aria-label', 'Add Shortcut');

  const circle = document.createElement('span');
  circle.className = 'add-tile-circle';
  circle.appendChild(createSvgIcon(['M12 5v14', 'M5 12h14']));

  const label = document.createElement('span');
  label.className = 'add-tile-label';
  label.textContent = 'Add Shortcut';

  tile.appendChild(circle);
  tile.appendChild(label);
  tile.addEventListener('click', () => openShortcutModal());
  return tile;
}

function renderShortcuts() {
  state.openMenuCardId = null;
  dom.emptyState.classList.toggle('hidden', state.shortcuts.length > 0);
  dom.shortcutsGrid.textContent = '';

  const fragment = document.createDocumentFragment();
  for (const shortcut of state.shortcuts) {
    fragment.appendChild(buildShortcutCard(shortcut));
  }
  fragment.appendChild(buildAddShortcutTile());

  dom.shortcutsGrid.appendChild(fragment);
}

function openShortcutModal(shortcut = null) {
  dom.shortcutFormError.classList.add('hidden');
  dom.shortcutFormError.textContent = '';

  if (shortcut) {
    dom.shortcutModalTitle.textContent = 'Edit Shortcut';
    dom.shortcutIdInput.value = shortcut.id;
    dom.shortcutNameInput.value = shortcut.name;
    dom.shortcutUrlInput.value = shortcut.url;
    dom.shortcutIconInput.value = shortcut.iconUrl || '';
  } else {
    dom.shortcutModalTitle.textContent = 'Add Shortcut';
    dom.shortcutIdInput.value = '';
    dom.shortcutNameInput.value = '';
    dom.shortcutUrlInput.value = '';
    dom.shortcutIconInput.value = '';
  }

  if (previewDebounceTimer) {
    window.clearTimeout(previewDebounceTimer);
    previewDebounceTimer = null;
  }
  updateShortcutPreview();
  openModal(dom.shortcutModal, dom.shortcutNameInput);
}

function promptDeleteShortcut(shortcut) {
  dom.confirmModalTitle.textContent = 'Delete Shortcut';
  dom.confirmModalMessage.textContent = `Are you sure you want to delete "${shortcut.name}"?`;
  dom.confirmModalSubmit.textContent = 'Delete';

  state.pendingConfirmAction = async () => {
    const result = await deleteShortcut(state.shortcuts, shortcut.id);
    state.shortcuts = result.shortcuts;
    renderShortcuts();
    showToast(`Deleted "${shortcut.name}"`);
  };

  openModal(dom.confirmModal, dom.confirmModalSubmit);
}

function bindEvents() {
  document.addEventListener('click', (event) => {
    if (
      state.openMenuCardId &&
      !event.target.closest('.card-menu-dropdown') &&
      !event.target.closest('.card-menu-btn')
    ) {
      closeOpenCardMenus();
    }
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const modal = document.getElementById(btn.dataset.closeModal);
      if (modal) {
        closeModal(modal);
      }
    });
  });

  [dom.shortcutModal, dom.confirmModal].forEach((overlay) => {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        closeModal(overlay);
      }
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeOpenCardMenus();
      closeAllModals();
    }
  });

  [dom.shortcutNameInput, dom.shortcutUrlInput, dom.shortcutIconInput].forEach((input) => {
    input.addEventListener('input', scheduleShortcutPreviewUpdate);
  });

  dom.shortcutForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    dom.shortcutFormError.classList.add('hidden');

    const editingId = dom.shortcutIdInput.value.trim();
    const payload = {
      name: dom.shortcutNameInput.value,
      url: dom.shortcutUrlInput.value,
      iconUrl: dom.shortcutIconInput.value
    };

    try {
      if (editingId) {
        const result = await updateShortcut(state.shortcuts, editingId, payload);
        state.shortcuts = result.shortcuts;
        showToast(`Updated "${result.updated.name}"`);
      } else {
        const result = await addShortcut(state.shortcuts, payload);
        state.shortcuts = result.shortcuts;
        showToast(`Added "${result.created.name}"`);
      }

      closeModal(dom.shortcutModal);
      renderShortcuts();
    } catch (error) {
      dom.shortcutFormError.textContent = error.message;
      dom.shortcutFormError.classList.remove('hidden');
    }
  });

  dom.confirmModalSubmit.addEventListener('click', async () => {
    if (typeof state.pendingConfirmAction !== 'function') {
      closeModal(dom.confirmModal);
      return;
    }

    const action = state.pendingConfirmAction;
    try {
      await action();
    } catch (error) {
      showToast(error.message || 'Action failed', true);
    } finally {
      closeModal(dom.confirmModal);
    }
  });

  initDragAndDrop({
    gridEl: dom.shortcutsGrid,
    onReorder: async (draggedId, targetId) => {
      const result = await reorderShortcuts(state.shortcuts, draggedId, targetId);
      if (result.reordered) {
        state.shortcuts = result.shortcuts;
        renderShortcuts();
      }
    }
  });
}

async function init() {
  cacheDom();
  bindEvents();

  try {
    const [loaded] = await Promise.all([
      loadAppState(),
      initFaviconCache().catch(() => {})
    ]);
    state.shortcuts = loaded.shortcuts;
    state.preferences = loaded.preferences;
    renderShortcuts();
  } catch {
    renderShortcuts();
    showToast('Failed to load saved shortcuts', true);
  }
}

document.addEventListener('DOMContentLoaded', init);
