/* Capital Flow — Login */
(function () {
    'use strict';

    document.addEventListener('ledger-ready', function () {
        if (!CF.requireGuest()) return;

        const reason = new URLSearchParams(window.location.search).get('reason');
        if (reason === 'expired') {
            CF.toast('Your session expired. Please log in again.', 'warning');
        }

        const form = document.querySelector('.login-form');
        form.addEventListener('submit', handleSubmit);
        setupPasswordToggle();
    });

    function setupPasswordToggle() {
        const btn = document.querySelector('.toggle-pass');
        const input = document.getElementById('password');
        if (!btn || !input) return;
        btn.addEventListener('click', function () {
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            btn.querySelector('i').className = 'fas fa-fw ' + (show ? 'fa-eye-slash' : 'fa-eye');
            btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
            btn.setAttribute('aria-pressed', String(show));
        });
    }

    function handleSubmit(event) {
        event.preventDefault();
        Ledger.authenticate('login', {
            username: document.getElementById('username').value.trim(),
            password: document.getElementById('password').value
        }, event.target);
    }
})();
