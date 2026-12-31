/* Capital Flow — bills, category limits, backup */
document.addEventListener('ledger-ready', function () {
    'use strict';
    if (!CF.requireAuth()) return;
    const $ = function (id) { return document.getElementById(id); };
    const esc = CF.escapeHtml;
    ['bcat', 'lcat'].forEach(CF.fillCategories);

    function selectSection() {
        const links = Array.from(document.querySelectorAll('.sections a'));
        const active = links.find(link => link.hash === location.hash) || links[0];
        for (const link of links) {
            $('panel-' + link.hash.slice(1)).hidden = link !== active;
            if (link === active) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        }
    }
    window.addEventListener('hashchange', selectSection);
    selectSection();

    function render() {
        const month = CF.today().slice(0, 7), day = Number(CF.today().slice(8));
        const bills = CF.load('cf_bills') || [];
        $('bills').innerHTML = bills.map(function (b) {
            const paid = b.lastPaid === month;
            const late = !paid && day > b.day;
            const status = paid ? 'Paid this month' : late ? 'Overdue' : day === b.day ? 'Due today' : 'Upcoming';
            const id = esc(b.id);
            const action = paid ? '' : '<button class="btn btn-outline btn-sm" data-act="paid" data-id="' + id + '">Mark paid</button>';
            return '<article class="bill"><div class="bill-line"><strong>' + esc(b.name) +
                '</strong><strong>' + CF.formatINR(b.amount) + '</strong></div>' +
                '<div class="bill-line"><div class="bill-details"><span class="bill-state ' +
                (paid ? 'paid' : late ? 'late' : '') + '">' + status + '</span><small>Due on day ' +
                esc(b.day) + '</small></div><div class="bill-actions">' + action +
                '<button class="action-btn delete" data-act="del" data-id="' + id +
                '" aria-label="Delete ' + esc(b.name) + '" title="Delete bill"><i class="fas fa-trash"></i></button></div></div></article>';
        }).join('') || '<p class="bill-empty">Add a recurring bill below to track its due date.</p>';

        const limits = CF.load('cf_catlimits') || {};
        const spent = {};
        (CF.load('expenses') || []).forEach(function (e) {
            if (String(e.date).slice(0, 7) === month) spent[e.category] = (spent[e.category] || 0) + Number(e.amount);
        });
        $('limits').innerHTML = Object.keys(limits).map(function (c) {
            const used = spent[c] || 0, ratio = used / limits[c];
            const excess = used - limits[c];
            const note = CF.formatINR(Math.abs(excess)) + (excess > 0 ? ' over limit' : ' left');
            return '<div class="limit"><div class="bill-line"><strong>' + esc(c) + '</strong>' +
                '<span class="' + (excess > 0 ? 'negative' : '') + '">' + note + '</span></div>' +
                '<div class="budget-progress"><div class="budget-progress-fill' +
                (ratio > 1 ? ' over' : ratio >= 0.8 ? ' warn' : '') +
                '" style="width:' + Math.min(100, ratio * 100) + '%"></div></div>' +
                '<small>' + CF.formatINR(used) + ' spent of ' + CF.formatINR(limits[c]) + '</small></div>';
        }).join('');
    }

    $('bill-form').addEventListener('submit', async function (e) {
        e.preventDefault();
        const bills = CF.load('cf_bills') || [];
        bills.push({ id: CF.uid(), name: $('bname').value.trim(), amount: Number($('bamount').value),
            day: Number($('bday').value), category: $('bcat').value });
        if (!await CF.store('cf_bills', bills)) return;
        e.target.reset(); render();
    });

    $('bills').addEventListener('click', async function (e) {
        const el = e.target.closest('button');
        if (!el) return;
        const bills = CF.load('cf_bills') || [];
        const b = bills.find(function (x) { return x.id === el.dataset.id; });
        if (!b) return;
        const paying = el.dataset.act === 'paid';
        if (!await CF.confirmDialog(paying ? 'Record ' + b.name + ' as paid?' : 'Delete ' + b.name + '?')) return;
        if (paying) {
            b.lastPaid = CF.today().slice(0, 7);
            const expenses = CF.load('expenses');
            expenses.push({ id: CF.uid(), expense: b.name, category: b.category, amount: b.amount,
                date: CF.today(), time: new Date().toTimeString().slice(0, 5) });
            if (await Ledger.commit({ expenses, cf_bills: bills })) render();
            return;
        }
        bills.splice(bills.indexOf(b), 1);
        if (!await CF.store('cf_bills', bills)) return; render();
    });

    $('limit-form').addEventListener('submit', async function (e) {
        e.preventDefault();
        const limits = CF.load('cf_catlimits') || {};
        const value = Number($('lamount').value);
        if (value > 0) limits[$('lcat').value] = value; else delete limits[$('lcat').value];
        if (!await CF.store('cf_catlimits', limits)) return; render();
    });

    const KEYS = ['expenses', 'cf_bills', 'cf_catlimits', 'cf_budgets'];
    $('backup').addEventListener('click', function () {
        const data = {};
        KEYS.forEach(function (k) { data[k] = CF.load(k); });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
        a.download = 'capital-flow-backup_' + CF.today() + '.json';
        a.click();
    });

    $('restore').addEventListener('change', async function (e) {
        try {
            const data = JSON.parse(await e.target.files[0].text());
            if (!Array.isArray(data.expenses)) throw new Error('invalid');
            if (!await CF.confirmDialog('Replace your current data with this backup?')) return;
            await Ledger.commit({
                expenses: data.expenses,
                cf_bills: data.cf_bills ?? [],
                cf_catlimits: data.cf_catlimits ?? {},
                cf_budgets: data.cf_budgets ?? { monthly: 0 }
            }, true);
        } catch (err) {
            CF.toast('That is not a valid backup file.', 'error');
        }
    });
    render();
});
