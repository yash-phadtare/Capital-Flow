/* Capital Flow — Dashboard (index.html) */
(function () {
    'use strict';

    document.addEventListener('ledger-ready', function () {
        const user = CF.requireAuth();
        if (!user) return;

        const users = CF.getUsers();
        const profile = users.find(function (u) { return u.username === user; });
        const firstName = profile ? profile.name.split(' ')[0] : user;
        CF.setNavUser(firstName);

        const expenses = (CF.getExpenses()[user] || []).map(function (exp) {
            exp.amount = Number(exp.amount) || 0;
            return exp;
        });

        document.getElementById('overview-date').textContent =
            new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        document.querySelector('.first-links').hidden = expenses.length > 0;
        document.getElementById('activity').hidden = !expenses.length;
        document.getElementById('start').hidden = expenses.length !== 0;
        document.getElementById('monthly-chart').hidden = expenses.length === 0;
        const activity = document.getElementById('activity');
        const views = activity.querySelectorAll('[data-view]');
        for (const button of views) {
            button.addEventListener('click', () => {
                activity.dataset.active = button.dataset.view;
                views.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
            });
        }
        renderStats(expenses);
        renderDonut(expenses);
        document.getElementById('period').addEventListener('change', event => {
            const month = currentMonthPrefix();
            renderDonut(event.target.value === 'month'
                ? expenses.filter(exp => exp.date.startsWith(month)) : expenses);
        });
        const range = document.getElementById('range');
        range.disabled = !expenses.length;
        range.addEventListener('change', () => renderTrend(expenses, range.value));
        renderTrend(expenses, range.value);
        renderRecent(expenses);
        initBudget(expenses);
    });

    function currentMonthPrefix() {
        const now = new Date();
        return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    }

    function sumMonth(list, monthPrefix) {
        return list.reduce(function (acc, exp) {
            return acc + ((exp.date || '').slice(0, 7) === monthPrefix ? exp.amount : 0);
        }, 0);
    }

    function total(list) {
        return list.reduce(function (acc, exp) { return acc + exp.amount; }, 0);
    }

    function setStat(id, value, sub) {
        const el = document.getElementById(id);
        el.textContent = value;
        const subEl = el.nextElementSibling;
        if (subEl && subEl.classList.contains('stat-sub')) subEl.textContent = sub || '';
    }

    function renderStats(expenses) {
        setStat('stat-total', CF.formatINR(total(expenses)));
        setStat('stat-count', String(expenses.length));
        setStat('average', CF.formatINR(expenses.length ? total(expenses) / expenses.length : 0));
    }

    /* ---- Category donut + legend ---- */
    function byCategory(expenses) {
        const map = Object.create(null);
        expenses.forEach(function (exp) {
            const name = exp.category || 'Other';
            map[name] = (map[name] || 0) + exp.amount;
        });
        return Object.keys(map).map(function (name) {
            return { name: name, value: map[name] };
        }).sort(function (a, b) { return b.value - a.value; });
    }

    function renderDonut(expenses) {
        const totalSpend = total(expenses);
        const el = document.getElementById('category-donut');
        const listEl = document.getElementById('category-list');
        const totalEl = document.getElementById('donut-total');

        const exact = CF.formatINR(totalSpend);
        totalEl.title = exact;
        totalEl.setAttribute('aria-label', exact);
        totalEl.textContent = exact.length > 9
            ? new Intl.NumberFormat('en-IN', {
                style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 2
            }).format(totalSpend)
            : exact;

        if (!totalSpend) {
            el.style.background = '#e2e8f0';
            listEl.innerHTML = '<p class="muted" style="font-size:.85rem">No spending yet. Add an expense to see your breakdown.</p>';
            return;
        }

        const categories = byCategory(expenses);
        let acc = 0;
        const stops = categories.map(function (cat) {
            const start = (acc / totalSpend) * 100;
            acc += cat.value;
            const end = (acc / totalSpend) * 100;
            return CF.categoryColor(cat.name) + ' ' + start.toFixed(2) + '% ' + end.toFixed(2) + '%';
        });
        el.style.background = 'conic-gradient(' + stops.join(', ') + ')';

        listEl.innerHTML = categories.map(function (cat) {
            const color = CF.categoryColor(cat.name);
            return '<div class="category-row">' +
                '<span class="category-dot" style="background:' + color + '"></span>' +
                '<div class="category-row-info" title="' + CF.escapeHtml(cat.name) + '">' +
                '<span class="cat-name">' + CF.escapeHtml(cat.name) + '</span>' +
                '<span class="cat-amount">' + CF.formatINR(cat.value) + '</span></div></div>';
        }).join('');
    }

    // Use local dates so midnight and month boundaries match the expense form.
    function renderTrend(expenses, range) {
        const chart = document.getElementById('monthly-chart');
        const now = new Date();
        const year = now.getFullYear(), month = now.getMonth();
        const six = range === 'six';
        const days = range === 'week' ? 7 : new Date(year, month + 1, 0).getDate();
        const buckets = new Map();
        const pad = value => String(value).padStart(2, '0');
        for (let i = 0; i < (six ? 6 : days); i++) {
            const day = range === 'week' ? now.getDate() - 6 + i : 1 + i;
            const d = six ? new Date(year, month - 5 + i, 1) : new Date(year, month, day);
            const key = d.getFullYear() + '-' + pad(d.getMonth() + 1) + (six ? '' : '-' + pad(d.getDate()));
            const name = d.toLocaleDateString('en-IN', six ? { month: 'short' } : { day: 'numeric', month: 'short' });
            const showDay = (i % 7 === 0 && i < days - 3) || i === days - 1;
            const tick = range === 'month' ? (showDay ? day : '') : name;
            buckets.set(key, { name, tick, amount: 0, future: d > now });
        }
        let count = 0;
        for (const expense of expenses) {
            const bucket = buckets.get(expense.date.slice(0, six ? 7 : 10));
            if (!bucket) continue;
            bucket.amount += expense.amount;
            count++;
        }
        const list = [...buckets.values()];
        const peak = Math.max(...list.map(b => b.amount));
        const caption = count + (count === 1 ? ' transaction' : ' transactions');
        setStat('stat-month', CF.formatINR(total(list)), caption);
        chart.replaceChildren();
        const readout = document.createElement('output');
        const reset = () => { readout.textContent = peak ? '' : 'No expenses in this period'; };
        reset();
        chart.append(readout);
        const plot = document.createElement('div');
        plot.className = 'plot ' + range;
        chart.append(plot);
        list.forEach(bucket => {
            const column = document.createElement('button');
            column.type = 'button';
            const description = bucket.name + '  ' + CF.formatINR(bucket.amount);
            column.setAttribute('aria-label', description);
            column.className = bucket.amount ? (bucket.amount === peak ? 'peak' : 'spent') :
                (bucket.future ? 'future' : 'zero');
            column.style.setProperty('--height', (peak ? bucket.amount / peak * 100 : 0) + '%');
            const tick = document.createElement('span');
            tick.textContent = bucket.tick;
            column.append(tick);
            const show = () => { readout.textContent = description; };
            column.onfocus = column.onpointerenter = column.onclick = show;
            column.onblur = reset;
            column.onpointerleave = () => { if (document.activeElement !== column) reset(); };
            column.tabIndex = bucket.amount ? 0 : -1;
            plot.append(column);
        });
    }

    /* ---- Recent expenses ---- */
    function renderRecent(expenses) {
        const container = document.getElementById('recent-expenses');
        const sorted = expenses.slice().sort(function (a, b) {
            const t = function (exp) { return (exp.date || '') + ' ' + (exp.time || ''); };
            return t(b).localeCompare(t(a));
        }).slice(0, 5);

        container.innerHTML = sorted.map(exp => {
            const meta = CF.categoryMeta(exp.category);
            const method = exp.method === 'UPI' ? ' &middot; UPI' : '';
            return '<div class="purchase">' +
                '<i aria-hidden="true" class="fas ' + meta.icon + '" style="--accent:' + meta.color + '"></i>' +
                '<div><strong>' + CF.escapeHtml(exp.expense) + '</strong><small>' +
                CF.escapeHtml(exp.category) + method + '</small></div>' +
                '<div><strong>' + CF.formatINR(exp.amount) + '</strong><small>' +
                CF.formatDate(exp.date) + '</small></div></div>';
        }).join('');
    }

    /* ---- Monthly budget ---- */
    function initBudget(expenses) {
        const user = CF.getUser();
        const budgets = CF.getBudgets();
        const current = (budgets[user] || {}).monthly || 0;

        const input = document.getElementById('budget-input');
        const fill = document.getElementById('budget-bar');
        const status = document.getElementById('budget-status');
        const saveBtn = document.getElementById('save-budget');

        const editor = document.getElementById('budget-editor');
        const edit = document.getElementById('edit-budget');
        function showEditor(open) {
            editor.hidden = !open;
            edit.setAttribute('aria-expanded', String(open));
            edit.textContent = open ? 'Cancel' : (Number(input.value) ? 'Edit budget' : 'Set budget');
            if (open) input.focus();
        }
        edit.addEventListener('click', () => {
            input.value = budgets[user]?.monthly || '';
            showEditor(editor.hidden);
        });
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter') saveBtn.click();
            if (event.key === 'Escape') edit.click();
        });
        if (current) input.value = Number(current).toFixed(2);
        showEditor(false);
        updateBudgetStatus();

        input.addEventListener('input', function () {
            const value = parseFloat(input.value);
            input.classList.toggle('is-invalid', Number.isFinite(value) && value < 0);
        });

        saveBtn.addEventListener('click', async function () {
            const value = parseFloat(input.value);
            if (!Number.isFinite(value) || value < 0) {
                CF.toast('Enter a valid budget amount.', 'error');
                input.focus();
                return;
            }
            const next = { monthly: Math.round(value * 100) / 100 };
            if (!await CF.saveBudgets({ [user]: next })) return;
            budgets[user] = next;
            input.value = next.monthly;
            showEditor(false);
            edit.focus();
            updateBudgetStatus();
            CF.toast('Monthly budget updated.', 'success');
        });

        function updateBudgetStatus() {
            const monthly = parseFloat(input.value);
            const monthSpend = sumMonth(expenses, currentMonthPrefix());
            const usage = document.getElementById('usage');
            usage.parentElement.hidden = !(monthly > 0);

            if (!Number.isFinite(monthly) || monthly <= 0) {
                fill.style.width = '0%';
                fill.className = 'budget-progress-fill';
                status.textContent = 'Choose a monthly limit to see how much you have left.';
                status.classList.remove('over');
                document.getElementById('stat-budget').classList.remove('negative');
                setStat('stat-budget', 'Not set', '');
                return;
            }

            const ratio = monthSpend / monthly;
            usage.textContent = ratio.toLocaleString('en-IN', {style:'percent', maximumFractionDigits:1});
            fill.style.width = Math.min(100, ratio * 100).toFixed(1) + '%';
            fill.className = 'budget-progress-fill' +
                (ratio > 1 ? ' over' : ratio >= 0.8 ? ' warn' : '');

            const remaining = monthly - monthSpend;
            status.textContent = CF.formatINR(monthSpend) + ' spent of ' + CF.formatINR(monthly);
            status.classList.toggle('over', remaining < 0);
            document.getElementById('stat-budget').classList.toggle('negative', remaining < 0);
            setStat('stat-budget', CF.formatINR(remaining < 0 ? Math.abs(remaining) : remaining),
                remaining < 0 ? 'Over budget' : 'Left this month');
        }
    }
})();
