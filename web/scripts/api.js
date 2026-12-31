/* Account-scoped cache. Only publish a change after the server commits it. */
const Ledger = (() => {
    let state;
    let saving = false;

    async function request(action, body) {
        const response = await fetch('/api/' + action, body ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRFToken': state.csrf },
            body: JSON.stringify(body)
        } : { cache: 'no-store' });
        if (response.status === 403) throw Error('Session changed. Reload this page.');
        const result = await response.json();
        if (!response.ok) throw Error(result.error || 'Request failed.');
        return result;
    }

    const load = key => structuredClone(state[key]);
    const username = () => state.user?.username;

    function delta(key, rows) {
        const old = new Map(state[key].map(row => [row.id, row]));
        const put = [];
        for (const row of rows) {
            if (JSON.stringify(row) !== JSON.stringify(old.get(row.id))) put.push(row);
            old.delete(row.id);
        }
        return { put, remove: Array.from(old.keys()) };
    }

    async function commit(values, replace = false) {
        if (saving) {
            CF.toast('Wait for the previous save to finish.', 'warning');
            return false;
        }
        saving = true;
        try {
            const changes = structuredClone(values);
            for (const key of ['expenses', 'cf_bills']) {
                if (key in changes) {
                    changes[key] = replace ? { put: changes[key], replace: true } : delta(key, changes[key]);
                }
            }
            const { revision } = await request('save', { username: username(), revision: state.revision, changes });
            if (replace) location.reload();
            else Object.assign(state, structuredClone(values), { revision });
            return true;
        } catch (err) {
            CF.toast(err.message, 'error');
            return false;
        } finally {
            saving = false;
        }
    }

    async function authenticate(action, data, form) {
        const button = form.querySelector('button[type=submit]');
        button.disabled = true;
        try {
            await request(action, data);
            location.replace('index.html');
        } catch (err) {
            CF.toast(err.message, 'error');
            button.disabled = false;
        }
    }

    async function logout() {
        try {
            await request('logout', {});
            location.replace('login.html');
        } catch (err) {
            CF.toast(err.message, 'error');
        }
    }

    document.body.inert = true;
    window.addEventListener('pageshow', event => {
        if (event.persisted) location.reload();
    });
    document.addEventListener('DOMContentLoaded', async () => {
        try {
            state = await request('state');
        } catch {
            document.body.inert = false;
            document.querySelectorAll('form').forEach(form => form.inert = true);
            CF.toast('Cannot connect to Capital Flow. Start the server and open http://127.0.0.1:8000/', 'error');
            return;
        }
        document.body.inert = false;
        document.dispatchEvent(new Event('ledger-ready'));
    });
    return { load, username, commit, authenticate, logout };
})();
