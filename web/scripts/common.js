/**
 * Capital Flow — Shared utilities & application core
 * Handles storage access, authentication/session, toasts,
 * sanitization and the global navigation behaviour.
 */
(function () {
    'use strict';

    const CATEGORIES = [
        { name: 'Food & Dining', icon: 'fa-utensils', color: '#f59e0b' },
        { name: 'Transportation', icon: 'fa-car', color: '#3b82f6' },
        { name: 'Housing', icon: 'fa-home', color: '#8b5cf6' },
        { name: 'Utilities', icon: 'fa-bolt', color: '#06b6d4' },
        { name: 'Healthcare', icon: 'fa-heart-pulse', color: '#ef4444' },
        { name: 'Entertainment', icon: 'fa-gamepad', color: '#ec4899' },
        { name: 'Shopping', icon: 'fa-bag-shopping', color: '#f97316' },
        { name: 'Education', icon: 'fa-graduation-cap', color: '#22c55e' },
        { name: 'Personal Care', icon: 'fa-spa', color: '#a855f7' },
        { name: 'Travel', icon: 'fa-plane', color: '#0ea5e9' },
        { name: 'Gifts & Donations', icon: 'fa-gift', color: '#eab308' },
        { name: 'Investments', icon: 'fa-arrow-trend-up', color: '#14b8a6' },
        { name: 'Other', icon: 'fa-ellipsis', color: '#64748b' }
    ];

    function safeParse(json, fallback) {
        if (json == null) return fallback;
        try {
            const value = JSON.parse(json);
            return typeof value === 'undefined' ? fallback : value;
        } catch (err) {
            return fallback;
        }
    }

    const getUser = Ledger.username;
    const getUsers = () => [Ledger.load('user')];
    const sessionIsValid = () => Boolean(getUser());
    const logout = Ledger.logout;
    const getExpenses = () => ({ [getUser()]: Ledger.load('expenses') });
    const saveExpenses = data => Ledger.commit({ expenses: data[getUser()] });
    const getBudgets = () => ({ [getUser()]: Ledger.load('cf_budgets') });
    const saveBudgets = data => Ledger.commit({ cf_budgets: data[getUser()] });

    /* ---- HTML escaping (XSS protection) ---- */
    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, function (ch) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
        });
    }

    /* ---- Formatting helpers ---- */
    function formatINR(amount) {
        const num = Number(amount) || 0;
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(num);
    }

    function formatDate(dateString) {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return '—';
        return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    function formatTime(timeString) {
        if (!timeString) return '—';
        const parts = String(timeString).split(':').map(Number);
        if (parts.length < 2 || isNaN(parts[0])) return timeString;
        const hours = parts[0];
        const minutes = parts[1];
        const period = hours >= 12 ? 'PM' : 'AM';
        const displayHours = hours % 12 || 12;
        return displayHours + ':' + String(minutes).padStart(2, '0') + ' ' + period;
    }

    /* ---- Category helpers ---- */
    function categoryMeta(name) {
        return CATEGORIES.find(function (c) { return c.name === name; }) || CATEGORIES[CATEGORIES.length - 1];
    }

    function categoryColor(name) {
        return categoryMeta(name).color;
    }

    function categoryBadge(name) {
        const color = categoryColor(name);
        const bg = hexToRgba(color, 0.12);
        return '<span class="category-badge" style="color:' + color + ';background:' + bg + ';">' +
            '<i class="fas fa-fw ' + categoryMeta(name).icon + '"></i>' + escapeHtml(name) + '</span>';
    }

    function hexToRgba(hex, alpha) {
        const value = hex.replace('#', '');
        const full = value.length === 3 ? value.split('').map(function (c) { return c + c; }).join('') : value;
        const num = parseInt(full, 16);
        const r = (num >> 16) & 255;
        const g = (num >> 8) & 255;
        const b = num & 255;
        return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
    }

    function requireAuth() {
        if (!sessionIsValid()) {
            window.location.href = 'login.html?reason=expired';
            return null;
        }
        return getUser();
    }

    /**
     * Gate for auth pages: an active session skips straight to the dashboard.
     */
    function requireGuest() {
        if (sessionIsValid()) {
            window.location.href = 'index.html';
            return false;
        }
        return true;
    }

    /* ---- Toasts ---- */
    const TOAST_ICONS = {
        success: 'fa-circle-check',
        error: 'fa-circle-exclamation',
        warning: 'fa-triangle-exclamation',
        info: 'fa-circle-info'
    };

    function toast(message, type) {
        type = TOAST_ICONS[type] ? type : 'success';
        let container = document.querySelector('.toast-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'toast-container';
            document.body.appendChild(container);
        }

        const el = document.createElement('div');
        el.className = 'toast toast-' + type;
        el.setAttribute('role', 'status');
        el.innerHTML = '<i class="fas ' + TOAST_ICONS[type] + '"></i>' +
            '<div class="toast-message">' + escapeHtml(message) + '</div>';

        container.appendChild(el);
        setTimeout(function () {
            el.classList.add('toast-leave');
            setTimeout(function () { el.remove(); }, 260);
        }, 3500);
    }

    /* ---- Modal dialogs ---- */
    function confirmDialog(message, options) {
        options = options || {};
        return new Promise(function (resolve) {
            const overlay = document.createElement('div');
            overlay.className = 'modal-overlay';
            overlay.innerHTML =
                '<div class="modal-box" role="dialog" aria-modal="true" aria-label="' + escapeHtml(options.title || 'Confirm') + '">' +
                '<div class="modal-header"><h3><i class="fas ' + (options.icon || 'fa-circle-question') + '"></i> ' +
                escapeHtml(options.title || 'Confirm action') + '</h3></div>' +
                '<div class="modal-body">' + escapeHtml(message) + '</div>' +
                '<div class="modal-footer">' +
                '<button class="btn btn-ghost js-cancel">Cancel</button>' +
                '<button class="btn ' + (options.danger ? 'btn-danger' : 'btn-primary') + ' js-confirm">' +
                escapeHtml(options.confirmText || 'Confirm') + '</button>' +
                '</div></div>';

            function close() { overlay.remove(); }

            overlay.querySelector('.js-cancel').addEventListener('click', function () { close(); resolve(false); });
            overlay.querySelector('.js-confirm').addEventListener('click', function () { close(); resolve(true); });
            overlay.addEventListener('click', function (e) {
                if (e.target === overlay) { close(); resolve(false); }
            });

            overlay.addEventListener('keydown', function (e) {
                if (e.key === 'Escape') { close(); resolve(false); }
            });

            document.body.appendChild(overlay);
            overlay.querySelector('.js-cancel').focus();
        });
    }

    /* ---- Header / navigation wiring ---- */
    function setNavUser(name) {
        const el = document.querySelector('.nav-user-name');
        if (el) {
            el.textContent = name;
            document.querySelector('.avatar').textContent = name.slice(0, 1).toUpperCase();
        }
        const userBadge = document.querySelector('.nav-user');
        if (userBadge && name) userBadge.hidden = false;
        if (userBadge && !name) userBadge.hidden = true;
    }

    function initNavigation() {
        document.querySelectorAll('[data-action="logout"]').forEach(function (link) {
            link.addEventListener('click', function (e) {
                e.preventDefault();
                logout();
            });
        });

    }

    function initFooterYear() {
        document.querySelectorAll('.current-year').forEach(function (el) {
            el.textContent = String(new Date().getFullYear());
        });
    }

    /* ---- Misc ---- */
    function uid() {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            return window.crypto.randomUUID();
        }
        return Date.now().toString(36) + '_' + Math.random().toString(36).slice(2);
    }

    function plausibleNumber(value) {
        const num = Number(value);
        return Number.isFinite(num);
    }

    /* ---- Expose ---- */
    window.CF = {
        CATEGORIES: CATEGORIES,
        safeParse: safeParse,
        getUsers: getUsers,
        getExpenses: getExpenses,
        saveExpenses: saveExpenses,
        getBudgets: getBudgets,
        saveBudgets: saveBudgets,
        escapeHtml: escapeHtml,
        formatINR: formatINR,
        formatDate: formatDate,
        formatTime: formatTime,
        categoryMeta: categoryMeta,
        categoryColor: categoryColor,
        categoryBadge: categoryBadge,
        getUser: getUser,
        sessionIsValid: sessionIsValid,
        logout: logout,
        requireAuth: requireAuth,
        requireGuest: requireGuest,
        toast: toast,
        confirmDialog: confirmDialog,
        setNavUser: setNavUser,
        initNavigation: initNavigation,
        initFooterYear: initFooterYear,
        uid: uid,
        plausibleNumber: plausibleNumber
    };

    // Wire up global behaviours on every page
    document.addEventListener('ledger-ready', function () {
        CF.initNavigation();
        CF.initFooterYear();
        if (CF.sessionIsValid()) {
            const profile = CF.getUsers().find(function (u) { return u.username === CF.getUser(); });
            const displayName = profile ? profile.name.split(' ')[0] : CF.getUser();
            CF.setNavUser(displayName);
        }
    });
})();
/* ---- Shared expense and bill helpers ---- */
(function () {
    const pad = function (n) { return String(n).padStart(2, '0'); };
    CF.today = function () {
        const d = new Date();
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    };
    CF.load = Ledger.load;
    CF.store = (key, value) => Ledger.commit({ [key]: value });
    CF.fillCategories = function (id) {
        document.getElementById(id).innerHTML = CF.CATEGORIES.map(function (c) {
            return '<option>' + CF.escapeHtml(c.name) + '</option>';
        }).join('');
    };
})();
