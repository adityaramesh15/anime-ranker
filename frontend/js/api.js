const CLOUD_RUN_URL = 'https://anime-ranker-backend-10037187822.us-central1.run.app/api';

export const API_BASE = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost'
    ? 'http://127.0.0.1:8080/api'
    : CLOUD_RUN_URL;

async function request(path, options = {}) {
    let response;
    try {
        response = await fetch(`${API_BASE}${path}`, options);
    } catch {
        throw new Error('Network error. Please check your connection and try again.');
    }
    let payload = null;
    try {
        payload = await response.json();
    } catch {
        // Non-JSON body (e.g. proxy error page); fall through to status handling.
    }
    if (!response.ok) {
        throw new Error(payload?.error || `Request failed (${response.status})`);
    }
    return payload;
}

export function apiGet(path, params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(query ? `${path}?${query}` : path);
}

export function apiPost(path, body) {
    return request(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
}
