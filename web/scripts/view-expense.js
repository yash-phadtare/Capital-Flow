/* Capital Flow — View Expenses */
(function () {
    'use strict';

    const state = {
        page: 0,
        search: '',
        scope: 'all',
        category: 'all',
        sortKey: 'date',
        sortDir: -1
    };

    document.addEventListener('ledger-ready', function () {
        if (!CF.requireAuth()) return;

        populateCategoryFilter();
        bindEvents();
        loadExpenses();
    });

    /* ---- Data access ---- */
    function getUserExpenses() {
        const expenses = CF.getExpenses();
        const userExpenses = expenses[CF.getUser()] || [];
        return userExpenses;
    }

    function saveUserExpenses(userExpenses) {
        const expenses = CF.getExpenses();
        expenses[CF.getUser()] = userExpenses;
        return CF.saveExpenses(expenses);
    }

    /* ---- Filtering & sorting ---- */
    function getVisible() {
        let list = getUserExpenses();

        if (state.category !== 'all') {
            list = list.filter(function (exp) { return exp.category === state.category; });
        }

        if (state.scope === 'upi') list = list.filter(exp => exp.method === 'UPI');
        if (state.scope === 'month') {
            const month = CF.today().slice(0, 7);
            list = list.filter(exp => exp.date.startsWith(month));
        }
        if (state.search) {
            const q = state.search.toLowerCase();
            list = list.filter(function (exp) {
                return String(exp.ref || '').toLowerCase().includes(q) ||
                    (exp.expense || '').toLowerCase().indexOf(q) !== -1 ||
                    (exp.category || '').toLowerCase().indexOf(q) !== -1;
            });
        }

        list = list.slice();
        list.sort(compareRows);
        return list;
    }

    function compareRows(a, b) {
        const key = state.sortKey;
        let result = 0;
        if (key === 'amount') {
            result = (a.amount || 0) - (b.amount || 0);
        } else if (key === 'date') {
            result = new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime();
        } else {
            result = String(a[key] || '').localeCompare(String(b[key] || ''), undefined, { sensitivity: 'base' });
        }
        return state.sortDir * result;
    }

    /* ---- Events ---- */
    const narrow = window.matchMedia('(max-width: 740px)');

    function firstPage() {
        state.page = 0;
        render();
    }

    function bindEvents() {
        narrow.addEventListener('change', firstPage);
        for (const [id, step] of [['prev-page', -1], ['next-page', 1]]) {
            document.getElementById(id).addEventListener('click', () => {
                state.page += step;
                render();
                const card = document.querySelector('.expense-table-card');
                if (card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start' });
            });
        }
        document.getElementById('search').addEventListener('input', function (e) {
            state.search = e.target.value.trim();
            toggleClearButton();
            firstPage();
        });

        document.getElementById('category-filter').addEventListener('change', function (e) {
            state.category = e.target.value;
            toggleClearButton();
            firstPage();
        });

        document.getElementById('scope').addEventListener('change', event => {
            state.scope = event.target.value;
            toggleClearButton();
            firstPage();
        });
        document.getElementById('clear-filters').addEventListener('click', function () {
            document.getElementById('search').value = '';
            document.getElementById('category-filter').value = 'all';
            document.getElementById('scope').value = state.scope = 'all';
            state.search = '';
            state.category = 'all';
            toggleClearButton();
            firstPage();
        });

        document.querySelector('.export-btn').addEventListener('click', exportCSV);

        document.getElementById('mobile-sort').addEventListener('change', function () {
            const [key, direction] = this.value.split(':');
            state.sortKey = key;
            state.sortDir = Number(direction);
            firstPage();
        });
        document.querySelectorAll('#expense-table th.sortable').forEach(function (th) {
            th.tabIndex = 0;
            th.addEventListener('keydown', function (event) {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    th.click();
                }
            });
            th.addEventListener('click', function () {
                const key = th.dataset.sort;
                if (state.sortKey === key) {
                    state.sortDir = -state.sortDir;
                } else {
                    state.sortKey = key;
                    state.sortDir = key === 'date' ? -1 : 1;
                }
                firstPage();
            });
        });

        document.querySelector('#expense-table tbody').addEventListener('click', function (e) {
            const btn = e.target.closest('.action-btn');
            if (!btn) return;
            const id = btn.dataset.id;
            if (btn.dataset.action === 'edit') openEditModal(id);
            if (btn.dataset.action === 'delete') deleteExpense(id);
        });
    }

    function toggleClearButton() {
        document.getElementById('clear-filters').hidden = !hasFilters();
    }

    /* ---- Rendering ---- */
    function render() {
        const visible = getVisible();
        const all = getUserExpenses();
        const size = narrow.matches ? 4 : 6;
        const pages = Math.max(1, Math.ceil(visible.length / size));
        state.page = Math.max(0, Math.min(state.page, pages - 1));
        const offset = state.page * size;
        document.querySelector('.pager').hidden = pages <= 1;
        document.getElementById('prev-page').disabled = state.page === 0;
        document.getElementById('next-page').disabled = state.page === pages - 1;
        document.getElementById('current-page').textContent = (state.page + 1) + ' / ' + pages;
        const tbody = document.querySelector('#expense-table tbody');
        const heading = document.querySelector('#filter-summary');

        if (visible.length === 0) {
            tbody.innerHTML = hasFilters()
                ? '<tr><td colspan="6"><div class="empty-state">' +
                '<i class="fas fa-magnifying-glass"></i><strong>No matching expenses</strong>' +
                '<p>Try adjusting your search or filters.</p></div></td></tr>'
                : '<tr><td colspan="6"><div class="empty-state">' +
                '<i class="fas fa-wallet"></i><strong>No expenses yet</strong>' +
                '<p>Track your first expense to see it here.</p>' +
                '<a class="btn btn-primary mt-2" href="add-expense.html"><i class="fas fa-plus"></i> Add expense</a>' +
                '</div></td></tr>';
        } else {
            tbody.innerHTML = visible.slice(offset, offset + size).map(rowMarkup).join('');
        }

        document.getElementById('expense-count').textContent = visible.length ?
            (offset + 1) + '\u2013' + Math.min(offset + size, visible.length) + ' of ' + visible.length : '0 expenses';
        const amount = CF.formatINR(sum(visible));
        document.querySelector('#total-amount').textContent = amount;
        document.getElementById('visible-total').textContent = amount;
        document.querySelector('.export-btn').disabled = !visible.length;
        if (heading) {
            heading.textContent = hasFilters()
                ? 'Showing ' + visible.length + ' of ' + all.length + ' expenses'
                : all.length + (all.length === 1 ? ' expense recorded' : ' expenses recorded');
        }
        markSortedColumn();
    }

    function hasFilters() {
        return Boolean(state.search || state.category !== 'all' || state.scope !== 'all');
    }

    function rowMarkup(exp) {
        return '<tr data-id="' + CF.escapeHtml(exp.id) + '">' +
            '<td class="expense-name">' + CF.escapeHtml(exp.expense) +
            (exp.method === 'UPI' ? '<br><small>UPI' + (exp.ref ? ' &middot; ' + CF.escapeHtml(exp.ref) : '') + '</small>' : '') + '</td>' +
            '<td>' + CF.categoryBadge(exp.category) + '</td>' +
            '<td class="amount-cell">' + CF.formatINR(exp.amount) + '</td>' +
            '<td class="date-cell">' + CF.formatDate(exp.date) +
            '<span class="short-time"> &middot; ' + CF.formatTime(exp.time) + '</span></td>' +
            '<td class="date-cell">' + CF.formatTime(exp.time) + '</td>' +
            '<td><div class="row-actions">' +
            '<button class="action-btn edit" data-action="edit" data-id="' + CF.escapeHtml(exp.id) +
            '" title="Edit expense" aria-label="Edit expense"><i class="fas fa-pen"></i></button>' +
            '<button class="action-btn delete" data-action="delete" data-id="' + CF.escapeHtml(exp.id) +
            '" title="Delete expense" aria-label="Delete expense"><i class="fas fa-trash"></i></button>' +
            '</div></td></tr>';
    }

    function markSortedColumn() {
        document.getElementById('mobile-sort').value = state.sortKey + ':' + state.sortDir;
        const headers = document.querySelectorAll('#expense-table th.sortable');
        headers.forEach(function (th) {
            th.setAttribute('aria-sort', th.dataset.sort !== state.sortKey ? 'none' :
                state.sortDir === 1 ? 'ascending' : 'descending');
            th.classList.remove('sorted');
            const icon = th.querySelector('.sort-icon');
            icon.className = 'fas sort-icon fa-sort';
        });
        headers.forEach(function (th) {
            if (th.dataset.sort === state.sortKey) {
                th.classList.add('sorted');
                const icon = th.querySelector('.sort-icon');
                icon.className = 'fas sort-icon ' + (state.sortDir === 1 ? 'fa-sort-up' : 'fa-sort-down');
            }
        });
    }

    function sum(list) {
        return list.reduce(function (acc, exp) { return acc + (Number(exp.amount) || 0); }, 0);
    }

    function loadExpenses() {
        render();
    }

    /* ---- Category filter options ---- */
    function populateCategoryFilter() {
        const select = document.getElementById('category-filter');
        const options = CF.CATEGORIES.slice();
        options.sort(function (a, b) { return a.name.localeCompare(b.name); });
        options.unshift({ name: 'All Categories' });
        options.forEach(function (cat) {
            const option = document.createElement('option');
            option.value = cat.name === 'All Categories' ? 'all' : cat.name;
            option.textContent = cat.name;
            select.appendChild(option);
        });
    }

    /* ---- Delete ---- */
    async function deleteExpense(id) {
        const confirmed = await CF.confirmDialog(
            'This will permanently remove this expense. You cannot undo this action.',
            { title: 'Delete expense', confirmText: 'Delete', danger: true, icon: 'fa-trash' }
        );
        if (!confirmed) return;

        const userExpenses = getUserExpenses();
        const index = userExpenses.findIndex(function (exp) { return exp.id === id; });
        if (index === -1) return;

        userExpenses.splice(index, 1);
        if (!await saveUserExpenses(userExpenses)) return;
        render();
        CF.toast('Expense deleted.', 'info');
    }

    /* ---- Edit ---- */
    function openEditModal(id) {
        const userExpenses = getUserExpenses();
        const exp = userExpenses.find(function (item) { return item.id === id; });
        if (!exp) return;

        const options = CF.CATEGORIES.map(function (cat) {
            return '<option value="' + CF.escapeHtml(cat.name) + '"' +
                (cat.name === exp.category ? ' selected' : '') + '>' + CF.escapeHtml(cat.name) + '</option>';
        }).join('');

        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.innerHTML =
            '<div class="modal-box" role="dialog" aria-modal="true" aria-label="Edit expense">' +
            '<div class="modal-header"><h3><i class="fas fa-pen"></i> Edit expense</h3>' +
            '<button class="modal-close js-close" aria-label="Close"><i class="fas fa-xmark"></i></button></div>' +
            '<form class="edit-form">' +
            '<div class="form-group"><label for="edit-expense">Expense name</label>' +
            '<input type="text" id="edit-expense" class="form-control" maxlength="120">' +
            '<small class="input-error" id="edit-expense-error"></small></div>' +
            '<div class="form-group"><label for="edit-category">Category</label>' +
            '<select id="edit-category" class="form-control">' + options + '</select></div>' +
            '<div class="form-grid">' +
            '<div class="form-group"><label for="edit-amount">Amount (₹)</label>' +
            '<div class="amount-input-wrap"><input type="number" id="edit-amount" class="form-control" min="0.01" step="0.01" inputmode="decimal">' +
            '</div><small class="input-error" id="edit-amount-error"></small></div>' +
            '<div class="form-group"><label for="edit-date">Date</label>' +
            '<input type="date" id="edit-date" class="form-control">' +
            '<small class="input-error" id="edit-date-error"></small></div>' +
            '<div class="form-group"><label for="edit-time">Time</label>' +
            '<input type="time" id="edit-time" class="form-control"><small class="input-error" id="edit-time-error"></small></div>' +
            '</div>' +
            '<div class="modal-footer">' +
            '<button type="button" class="btn btn-ghost js-close">Cancel</button>' +
            '<button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Save changes</button>' +
            '</div></form></div>';

        document.body.appendChild(overlay);

        document.getElementById('edit-expense').value = exp.expense || '';
        document.getElementById('edit-category').value = exp.category || '';
        document.getElementById('edit-amount').value = exp.amount;
        document.getElementById('edit-date').value = exp.date || '';
        document.getElementById('edit-time').value = exp.time || '';

        overlay.querySelectorAll('.js-close').forEach(function (btn) {
            btn.addEventListener('click', function () { overlay.remove(); });
        });
        overlay.addEventListener('click', function (e) {
            if (e.target === overlay) overlay.remove();
        });
        overlay.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') overlay.remove();
        });

        overlay.querySelector('.edit-form').addEventListener('submit', function (e) {
            e.preventDefault();
            saveEdit(id, overlay);
        });

        document.getElementById('edit-expense').focus();
    }

    async function saveEdit(id, overlay) {
        const expense = document.getElementById('edit-expense').value.trim();
        const category = document.getElementById('edit-category').value;
        const amount = parseFloat(document.getElementById('edit-amount').value);
        const date = document.getElementById('edit-date').value;
        const time = document.getElementById('edit-time').value;

        overlay.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));
        overlay.querySelectorAll('.input-error.show').forEach(el => el.classList.remove('show'));
        let valid = true;
        const set = function (ok, inputId, msg) {
            if (!ok) {
                document.getElementById(inputId).classList.add('is-invalid');
                document.getElementById(inputId + '-error').textContent = msg;
                document.getElementById(inputId + '-error').classList.add('show');
                valid = false;
            }
        };
        set(expense.length >= 2, 'edit-expense', 'Name must be at least 2 characters.');
        set(Number.isFinite(amount) && amount > 0, 'edit-amount', 'Enter a valid amount.');
        set(date !== '', 'edit-date', 'Pick a date.');
        set(time !== '', 'edit-time', 'Pick a time.');
        if (!valid) {
            overlay.querySelector('.is-invalid').focus();
            return;
        }

        const userExpenses = getUserExpenses();
        const exp = userExpenses.find(function (item) { return item.id === id; });
        if (!exp) return;
        exp.expense = expense;
        exp.category = category;
        exp.amount = Math.round(amount * 100) / 100;
        exp.date = date;
        exp.time = time;
        if (!await saveUserExpenses(userExpenses)) return;
        overlay.remove();
        render();
        CF.toast('Expense updated.', 'success');
    }

    /* ---- Export ---- */
    function exportCSV() {
        const visible = getVisible();
        if (visible.length === 0) {
            CF.toast('Nothing to export. Add an expense first.', 'info');
            return;
        }

        const header = ['Expense', 'Category', 'Amount (INR)', 'Date', 'Time', 'Method', 'UPI Ref'];
        const rows = visible.map(function (exp) {
            return [exp.expense, exp.category, Number(exp.amount || 0).toFixed(2),
            CF.formatDate(exp.date), CF.formatTime(exp.time), exp.method || '', exp.ref || ''];
        });

        const lines = [header].concat(rows).map(function (row) {
            return row.map(csvField).join(',');
        });
        const csv = '\uFEFF' + lines.join('\r\n');

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'capital-flow-expenses_' + new Date().toISOString().split('T')[0] + '.csv';
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        CF.toast('Report exported.', 'success');
    }

    // Mitigate CSV formula injection: cells starting with =, +, -, @ or control chars are neutralized.
    function csvField(value) {
        let text = String(value == null ? '' : value);
        if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
        return '"' + text.replace(/"/g, '""') + '"';
    }
})();