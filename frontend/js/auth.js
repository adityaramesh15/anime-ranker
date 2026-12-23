import { auth, provider } from './firebase-config.js';
import { signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { apiGet, apiPost } from './api.js';
import { $, DEFAULT_AVATAR, watchlistCache } from './utils.js';

const PROFILE_TTL_MS = 10 * 60 * 1000;
const profileKey = (uid) => `user_profile_${uid}`;

// Signed-in user for the current page. Populated before onLogin callbacks fire.
export const session = { uid: null, displayName: null, photoURL: null };

// Falls back to the default avatar if a (e.g. expired) Google photo URL fails to load.
export function setAvatar(img, src) {
    img.onerror = () => {
        img.onerror = null;
        img.src = DEFAULT_AVATAR;
    };
    img.src = src;
}

export function avatarUrl(user) {
    const src = user?.photoURL;
    return src ? src.replace(/^http:\/\//, 'https://') : DEFAULT_AVATAR;
}

async function fetchProfile(uid) {
    try {
        const cached = JSON.parse(sessionStorage.getItem(profileKey(uid)));
        if (cached && Date.now() - cached.cached_at < PROFILE_TTL_MS) return cached.data;
    } catch {
        // Ignore corrupt cache entries.
    }
    const data = await apiGet('/user', { uid });
    sessionStorage.setItem(profileKey(uid), JSON.stringify({ cached_at: Date.now(), data }));
    return data;
}

function setAuthWarning(message) {
    const warning = $('auth-warning');
    if (!warning) return;
    if (message) warning.textContent = message;
    warning.hidden = !message;
}

export function initAuth(onLogin, onLogout) {
    $('login-btn')?.addEventListener('click', () => {
        signInWithPopup(auth, provider).catch((error) => console.error("Login failed:", error));
    });

    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            Object.assign(session, { uid: null, displayName: null, photoURL: null });
            $('login-btn')?.removeAttribute('hidden');
            $('profile-link')?.setAttribute('hidden', '');
            setAuthWarning('Please log in to continue.');
            onLogout?.();
            return;
        }

        try {
            const data = await fetchProfile(user.uid);
            const displayName = data.exists ? data.user.display_name : null;
            if (displayName) {
                completeLogin(user, displayName, onLogin);
            } else {
                showDisplayNameModal(user, (name) => completeLogin(user, name, onLogin));
            }
        } catch (error) {
            console.error("Failed to check user status:", error);
            setAuthWarning("Couldn't reach the server. Please refresh to try again.");
        }
    });
}

function completeLogin(user, displayName, onLogin) {
    Object.assign(session, { uid: user.uid, displayName, photoURL: avatarUrl(user) });

    $('login-btn')?.setAttribute('hidden', '');
    const profileLink = $('profile-link');
    const profilePic = $('profile-pic');
    if (profileLink && profilePic) {
        setAvatar(profilePic, session.photoURL);
        profileLink.hidden = false;
    }
    setAuthWarning(null);

    onLogin?.(user);
}

export async function logoutUser() {
    const uid = session.uid;
    try {
        await signOut(auth);
        if (uid) {
            sessionStorage.removeItem(profileKey(uid));
            watchlistCache.clear(uid);
        }
        window.location.href = 'index.html';
    } catch (error) {
        console.error("Sign out error", error);
    }
}

/**
 * Prompt for a display name. When `dismissible` is true (editing an existing name)
 * a Cancel button is shown; first-time setup must be completed.
 */
export function showDisplayNameModal(user, onSaved, { dismissible = false, initialValue = '' } = {}) {
    $('display-name-modal')?.remove();

    const submitLabel = dismissible ? 'Save' : 'Save & Continue';
    const backdrop = document.createElement('div');
    backdrop.id = 'display-name-modal';
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
        <form class="modal" role="dialog" aria-modal="true" aria-labelledby="display-name-title" novalidate>
            <h2 id="display-name-title">${dismissible ? 'Edit Display Name' : 'Welcome to Anime Ranker!'}</h2>
            <p>${dismissible ? 'Other users can find you by this name in Compare.' : 'Please choose a unique display name.'}</p>
            <input type="text" class="text-input" name="display_name" placeholder="Display Name" maxlength="30" autocomplete="nickname" required>
            <p class="form-error" role="alert" hidden></p>
            <div class="modal-actions">
                ${dismissible ? '<button type="button" class="secondary-btn" data-action="cancel">Cancel</button>' : ''}
                <button type="submit" class="primary-btn">${submitLabel}</button>
            </div>
        </form>
    `;
    document.body.appendChild(backdrop);

    const form = backdrop.querySelector('form');
    const input = form.elements.display_name;
    const errorMsg = form.querySelector('.form-error');
    const submitBtn = form.querySelector('button[type="submit"]');
    input.value = initialValue;
    input.focus();

    const close = () => {
        backdrop.remove();
        document.removeEventListener('keydown', onKeydown);
    };
    const onKeydown = (event) => {
        if (event.key === 'Escape') close();
    };
    if (dismissible) {
        form.querySelector('[data-action="cancel"]').addEventListener('click', close);
        backdrop.addEventListener('click', (event) => {
            if (event.target === backdrop) close();
        });
        document.addEventListener('keydown', onKeydown);
    }

    const showError = (message) => {
        errorMsg.textContent = message;
        errorMsg.hidden = false;
    };

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const name = input.value.trim();
        if (!name) {
            showError("Display name cannot be empty.");
            return;
        }

        submitBtn.textContent = "Saving...";
        submitBtn.disabled = true;
        try {
            await apiPost('/user/display_name', { uid: user.uid, display_name: name });
            sessionStorage.removeItem(profileKey(user.uid));
            session.displayName = name;
            close();
            onSaved?.(name);
        } catch (error) {
            showError(error.message || "Couldn't save. Please try again.");
            submitBtn.textContent = submitLabel;
            submitBtn.disabled = false;
        }
    });
}
