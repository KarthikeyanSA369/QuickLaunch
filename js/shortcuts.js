import { saveShortcuts, loadFaviconCache, saveFaviconCache } from './storage.js';

const AVATAR_PALETTE = [
  '#6366F1',
  '#8B5CF6',
  '#EC4899',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#14B8A6'
];

const FAVICON_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const FAVICON_CACHE_MAX_ENTRIES = 200;
const faviconCache = new Map();
let cachePersistTimer = null;

function isValidHostname(host) {
  if (!host) {
    return false;
  }
  const lower = host.toLowerCase();
  if (lower === 'localhost') {
    return true;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower) || /^\[[0-9a-f:]+\]$/.test(lower)) {
    return true;
  }
  if (!lower.includes('.') || lower.startsWith('.') || lower.endsWith('.') || lower.includes('..')) {
    return false;
  }
  return lower.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
}

function isPublicDomain(host) {
  const lower = (host || '').toLowerCase();
  if (!lower || lower === 'localhost' || lower.endsWith('.local')) {
    return false;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower) || /^\[[0-9a-f:]+\]$/.test(lower)) {
    return false;
  }
  return lower.includes('.');
}

function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sc_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function validateAndNormalizeUrl(rawUrl) {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    throw new Error('Please enter a website URL.');
  }

  if (/\s/.test(trimmed)) {
    throw new Error('Website URL cannot contain spaces.');
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Please enter a valid website URL (e.g., https://github.com).');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }

  if (!isValidHostname(parsed.hostname)) {
    throw new Error('Please enter a valid domain name (e.g., example.com).');
  }

  return parsed.href;
}

export function validateIconUrl(rawIconUrl) {
  const trimmed = (rawIconUrl || '').trim();
  if (!trimmed) {
    return '';
  }

  if (trimmed.startsWith('data:image/')) {
    return trimmed;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Custom icon must be a valid image URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Custom icon URL must start with http://, https://, or data:image/.');
  }

  return parsed.href;
}

export function normalizeUrlForComparison(url) {
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${parsed.port ? `:${parsed.port}` : ''}${pathname}${parsed.search}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

export function getFaviconCacheKey(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin.toLowerCase();
  } catch {
    return '';
  }
}

function scheduleCachePersist() {
  if (typeof window === 'undefined') {
    return;
  }
  if (cachePersistTimer) {
    window.clearTimeout(cachePersistTimer);
  }
  cachePersistTimer = window.setTimeout(() => {
    cachePersistTimer = null;
    const serialized = Object.fromEntries(faviconCache.entries());
    saveFaviconCache(serialized).catch(() => {});
  }, 250);
}

export async function initFaviconCache() {
  const stored = await loadFaviconCache();
  const now = Date.now();
  faviconCache.clear();

  for (const [key, entry] of Object.entries(stored)) {
    if (
      entry &&
      typeof entry.url === 'string' &&
      entry.url &&
      typeof entry.updatedAt === 'number' &&
      now - entry.updatedAt < FAVICON_CACHE_TTL_MS
    ) {
      faviconCache.set(key, entry);
    }
  }
}

export function getCachedFaviconUrl(url) {
  const key = getFaviconCacheKey(url);
  if (!key) {
    return '';
  }
  const entry = faviconCache.get(key);
  if (!entry) {
    return '';
  }
  if (Date.now() - entry.updatedAt >= FAVICON_CACHE_TTL_MS) {
    faviconCache.delete(key);
    scheduleCachePersist();
    return '';
  }
  return entry.url;
}

export function setCachedFaviconUrl(url, faviconUrl) {
  const key = getFaviconCacheKey(url);
  if (!key || !faviconUrl) {
    return;
  }

  if (faviconCache.has(key)) {
    faviconCache.delete(key);
  }
  faviconCache.set(key, {
    url: faviconUrl,
    updatedAt: Date.now()
  });

  while (faviconCache.size > FAVICON_CACHE_MAX_ENTRIES) {
    const oldestKey = faviconCache.keys().next().value;
    faviconCache.delete(oldestKey);
  }

  scheduleCachePersist();
}

export function evictCachedFaviconUrl(url) {
  const key = getFaviconCacheKey(url);
  if (key && faviconCache.delete(key)) {
    scheduleCachePersist();
  }
}

export function clearFaviconCache() {
  faviconCache.clear();
  if (cachePersistTimer && typeof window !== 'undefined') {
    window.clearTimeout(cachePersistTimer);
    cachePersistTimer = null;
  }
}

export function getFaviconCandidates(shortcut) {
  const candidates = [];
  const seen = new Set();

  function addCandidate(candidateUrl) {
    if (candidateUrl && !seen.has(candidateUrl)) {
      seen.add(candidateUrl);
      candidates.push(candidateUrl);
    }
  }

  const customIconUrl = typeof shortcut?.iconUrl === 'string' ? shortcut.iconUrl.trim() : '';
  if (customIconUrl) {
    addCandidate(customIconUrl);
  }

  const siteUrl = typeof shortcut?.url === 'string' ? shortcut.url.trim() : '';
  if (!siteUrl) {
    return candidates;
  }

  let parsed;
  try {
    parsed = new URL(siteUrl);
  } catch {
    return candidates;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return candidates;
  }

  if (!customIconUrl) {
    const cachedUrl = getCachedFaviconUrl(parsed.href);
    if (cachedUrl) {
      addCandidate(cachedUrl);
    }
  }

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (isOffline) {
    return candidates;
  }

  const origin = parsed.origin;
  addCandidate(`${origin}/favicon.ico`);
  addCandidate(`${origin}/favicon.png`);
  addCandidate(`${origin}/favicon.svg`);

  if (isPublicDomain(parsed.hostname)) {
    const encodedHost = encodeURIComponent(parsed.hostname);
    addCandidate(`https://www.google.com/s2/favicons?domain=${encodedHost}&sz=64`);
    addCandidate(`https://icons.duckduckgo.com/ip3/${encodedHost}.ico`);
  }

  return candidates;
}

export function resolveFaviconUrl(shortcut) {
  const candidates = getFaviconCandidates(shortcut);
  return candidates[0] || '';
}

export function getFallbackAvatar(name) {
  const trimmed = (name || '?').trim();
  const letter = trimmed ? trimmed.charAt(0).toUpperCase() : '?';
  let hash = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    hash = (hash * 31 + trimmed.charCodeAt(i)) >>> 0;
  }
  const color = AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
  return { letter, color };
}

function validateShortcutFields(shortcuts, { name, url, iconUrl }, excludeId = null) {
  const cleanName = (name || '').trim();
  if (!cleanName) {
    throw new Error('Please enter a website name.');
  }

  const normalizedUrl = validateAndNormalizeUrl(url);
  const cleanIconUrl = validateIconUrl(iconUrl);
  const comparisonKey = normalizeUrlForComparison(normalizedUrl);

  const duplicate = shortcuts.find(
    (item) => item.id !== excludeId && normalizeUrlForComparison(item.url) === comparisonKey
  );
  if (duplicate) {
    throw new Error(`A shortcut for "${duplicate.name}" with this URL already exists.`);
  }

  return {
    name: cleanName,
    url: normalizedUrl,
    iconUrl: cleanIconUrl
  };
}

export async function addShortcut(shortcuts, payload) {
  const validated = validateShortcutFields(shortcuts, payload);
  const now = Date.now();

  const newShortcut = {
    id: generateId(),
    ...validated,
    categoryId: payload.categoryId || 'general',
    createdAt: now,
    updatedAt: now
  };

  const updated = [...shortcuts, newShortcut];
  await saveShortcuts(updated);

  return {
    shortcuts: updated,
    created: newShortcut
  };
}

export async function updateShortcut(shortcuts, shortcutId, payload) {
  const existing = shortcuts.find((item) => item.id === shortcutId);
  if (!existing) {
    throw new Error('Shortcut not found.');
  }

  const validated = validateShortcutFields(shortcuts, payload, shortcutId);
  const updatedShortcut = {
    ...existing,
    ...validated,
    updatedAt: Date.now()
  };

  const updated = shortcuts.map((item) =>
    item.id === shortcutId ? updatedShortcut : item
  );
  await saveShortcuts(updated);

  return {
    shortcuts: updated,
    updated: updatedShortcut
  };
}

export async function deleteShortcut(shortcuts, shortcutId) {
  const exists = shortcuts.some((item) => item.id === shortcutId);
  if (!exists) {
    throw new Error('Shortcut not found.');
  }

  const updated = shortcuts.filter((item) => item.id !== shortcutId);
  await saveShortcuts(updated);

  return {
    shortcuts: updated
  };
}
