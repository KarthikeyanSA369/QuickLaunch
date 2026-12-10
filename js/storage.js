export const STORAGE_KEYS = {
  SHORTCUTS: 'quicklaunch_shortcuts',
  SHORTCUT_ORDER: 'quicklaunch_shortcut_order',
  PREFERENCES: 'quicklaunch_preferences',
  FAVICON_CACHE: 'quicklaunch_favicon_cache'
};

export const DEFAULT_PREFERENCES = {
  openTarget: '_blank'
};

function hasChromeStorage() {
  return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
}

function getFromStorage(keys) {
  if (hasChromeStorage()) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.get(keys, (result) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(result || {});
      });
    });
  }

  // Fallback only when opened outside Chrome extension context
  const result = {};
  for (const key of keys) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        result[key] = JSON.parse(raw);
      }
    } catch {
      // Ignore malformed fallback data
    }
  }
  return Promise.resolve(result);
}

function setInStorage(items) {
  if (hasChromeStorage()) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.set(items, () => {
        if (chrome.runtime && chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve();
      });
    });
  }

  for (const [key, value] of Object.entries(items)) {
    window.localStorage.setItem(key, JSON.stringify(value));
  }
  return Promise.resolve();
}

function applySavedOrder(shortcuts, orderIds) {
  if (!Array.isArray(shortcuts)) {
    return [];
  }

  const validShortcuts = shortcuts.filter(
    (item) => item && typeof item.id === 'string' && typeof item.url === 'string'
  );

  if (!Array.isArray(orderIds) || orderIds.length === 0) {
    return validShortcuts;
  }

  const orderIndex = new Map(orderIds.map((id, idx) => [id, idx]));
  return [...validShortcuts].sort((a, b) => {
    const idxA = orderIndex.has(a.id) ? orderIndex.get(a.id) : Number.MAX_SAFE_INTEGER;
    const idxB = orderIndex.has(b.id) ? orderIndex.get(b.id) : Number.MAX_SAFE_INTEGER;
    return idxA - idxB;
  });
}

export async function loadAppState() {
  const keys = [
    STORAGE_KEYS.SHORTCUTS,
    STORAGE_KEYS.SHORTCUT_ORDER,
    STORAGE_KEYS.PREFERENCES
  ];

  const data = await getFromStorage(keys);

  const rawShortcuts = Array.isArray(data[STORAGE_KEYS.SHORTCUTS])
    ? data[STORAGE_KEYS.SHORTCUTS]
    : [];

  // Preserve all existing shortcuts and any previously stored metadata (such as categoryId)
  const sanitizedShortcuts = rawShortcuts.filter(
    (s) => s && typeof s.id === 'string' && typeof s.name === 'string' && typeof s.url === 'string'
  );

  const orderedShortcuts = applySavedOrder(
    sanitizedShortcuts,
    data[STORAGE_KEYS.SHORTCUT_ORDER]
  );

  const savedPrefs =
    data[STORAGE_KEYS.PREFERENCES] && typeof data[STORAGE_KEYS.PREFERENCES] === 'object'
      ? data[STORAGE_KEYS.PREFERENCES]
      : {};

  const preferences = {
    ...DEFAULT_PREFERENCES,
    ...savedPrefs
  };

  return {
    shortcuts: orderedShortcuts,
    preferences
  };
}

export async function saveShortcuts(shortcuts) {
  const orderIds = shortcuts.map((s) => s.id);
  await setInStorage({
    [STORAGE_KEYS.SHORTCUTS]: shortcuts,
    [STORAGE_KEYS.SHORTCUT_ORDER]: orderIds
  });
}

export async function loadFaviconCache() {
  try {
    const data = await getFromStorage([STORAGE_KEYS.FAVICON_CACHE]);
    const cache = data[STORAGE_KEYS.FAVICON_CACHE];
    return cache && typeof cache === 'object' && !Array.isArray(cache) ? cache : {};
  } catch {
    return {};
  }
}

export async function saveFaviconCache(cache) {
  if (!cache || typeof cache !== 'object' || Array.isArray(cache)) {
    return;
  }
  await setInStorage({
    [STORAGE_KEYS.FAVICON_CACHE]: cache
  });
}
