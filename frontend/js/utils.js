export const $ = (id) => document.getElementById(id);

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

export const coverUrl = (animeId) => `images/${animeId}.webp`;

export const DEFAULT_AVATAR = 'images/default.webp';

let toastTimer = null;

export function showToast(message, { error = false, duration = 2500 } = {}) {
    let toast = $('toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toast';
        toast.className = 'toast';
        toast.setAttribute('role', 'status');
        toast.setAttribute('aria-live', 'polite');
        document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.toggle('error', error);
    requestAnimationFrame(() => toast.classList.add('visible'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('visible'), duration);
}

// Watchlist is cached client-side to avoid refetching on every visit. A TTL keeps it
// from going stale indefinitely (e.g. after changes made on another device).
const WATCHLIST_TTL_MS = 30 * 60 * 1000;
const watchlistKey = (uid) => `watchlist_${uid}`;

export const watchlistCache = {
    get(uid) {
        try {
            const cached = JSON.parse(localStorage.getItem(watchlistKey(uid)));
            if (cached && Array.isArray(cached.data) && Date.now() - cached.cached_at < WATCHLIST_TTL_MS) {
                return cached.data;
            }
        } catch {
            // Corrupt or legacy-format entry; treat as a miss.
        }
        return null;
    },
    set(uid, data) {
        localStorage.setItem(watchlistKey(uid), JSON.stringify({ cached_at: Date.now(), data }));
    },
    clear(uid) {
        localStorage.removeItem(watchlistKey(uid));
    },
};
