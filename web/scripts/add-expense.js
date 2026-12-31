/* Capital Flow — Add Expense */
(function () {
    'use strict';

    document.addEventListener('ledger-ready', function () {
        if (!CF.requireAuth()) return;

        const form = document.getElementById('expense-form');
        const compact = matchMedia('(max-width: 780px)');
        const sizePreview = () => { document.querySelector('.preview').open = !compact.matches; };
        sizePreview();
        compact.addEventListener('change', sizePreview);
        const field = id => document.getElementById(id);
        field('date').value = CF.today();
        field('time').value = new Date().toTimeString().slice(0, 5);
        const toggle = () => { field('upi-fields').hidden = !field('upi').checked; };
        field('upi').addEventListener('change', toggle);
        const fromUPI = new URLSearchParams(location.search).get('source') === 'upi';
        field('upi').checked = fromUPI;
        toggle();
        if (fromUPI) field('receipt').focus({ preventScroll: true });
        field('receipt').addEventListener('input', function () {
            const text = this.value.trim();
            const status = field('receipt-status');
            if (excludedReceipt(text)) {
                status.textContent = 'Only completed outgoing payments can be recorded. Clear or replace this receipt.';
                return;
            }
            const amount = text.match(/(?:\u20B9|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)/i);
            const name = text.match(/(?:paid(?:\s+(?:\u20B9|Rs\.?|INR)\s*[\d,.]+)?\s+to|sent to|payee|^to)\s*:?\s*([^\r\n]+)/im);
            const ref = text.match(/(?:UPI\s*(?:transaction|txn|ref(?:erence)?)|UTR|RRN)\s*(?:number|no\.?|id)?[\s:#-]*([a-z0-9-]{6,30})\b/i);
            field('amount').value = amount ? amount[1].replace(/,/g, '') : '';
            field('expense').value = name ? name[1].split(/\s+(?:on|via|UPI|\u20B9|INR|Rs\.)/i)[0].trim().slice(0,120) : '';
            field('ref').value = ref ? ref[1] : '';
            status.textContent = 'Review the details below and set the transaction date and time. They default to now.';
        });
        form.addEventListener('submit', handleSubmit);
        function preview() {
            field('preview-amount').textContent = CF.formatINR(field('amount').value);
            field('preview-name').textContent = field('expense').value.trim() || 'New expense';
            field('preview-category').textContent = field('category').value || 'Unselected';
            field('preview-date').textContent = field('date').value ? CF.formatDate(field('date').value) : 'Choose date';
            field('preview-time').textContent = field('time').value ? CF.formatTime(field('time').value) : 'Choose time';
            field('preview-source').textContent = field('upi').checked ? 'UPI' : 'Manual entry';
        }
        form.addEventListener('input', preview);
        form.addEventListener('change', preview);
        preview();
        formatAmountInput();
    });

    function excludedReceipt(text) {
        return /\b(failed|pending|cancelled|canceled|reversed|refunded?|refund|received|credited|unsuccessful|declined|processing)\b/i.test(text);
    }

    function formatAmountInput() {
        const amount = document.getElementById('amount');
        amount.addEventListener('blur', function () {
            const value = parseFloat(amount.value);
            if (Number.isFinite(value)) amount.value = value.toFixed(2);
        });
    }

    function setFieldError(id, message) {
        const input = document.getElementById(id);
        input.classList.add('is-invalid');
        const error = document.getElementById(id + '-error');
        if (error) {
            error.textContent = message;
            error.classList.add('show');
        }
        if (!document.querySelector('.is-invalid:focus')) input.focus();
    }

    function clearErrors(form) {
        form.querySelectorAll('.is-invalid').forEach(function (el) { el.classList.remove('is-invalid'); });
        form.querySelectorAll('.input-error.show').forEach(function (el) { el.classList.remove('show'); });
    }

    function validate(form) {
        const expense = document.getElementById('expense').value.trim();
        const category = document.getElementById('category').value;
        const amount = parseFloat(document.getElementById('amount').value);
        const date = document.getElementById('date').value;
        const time = document.getElementById('time').value;

        let valid = true;
        const set = function (ok, id, message) {
            if (!ok) { setFieldError(id, message); valid = false; }
            return ok;
        };

        if (set(expense.length >= 2, 'expense', 'Give this expense a short name (min 2 characters).')) {}
        if (set(category !== '', 'category', 'Please choose a category.')) {}
        if (set(Number.isFinite(amount) && amount > 0, 'amount', 'Amount must be a positive number.')) {}
        if (set(date !== '', 'date', 'Please pick a date.')) {}
        if (set(time !== '', 'time', 'Please pick a time.')) {}

        return valid;
    }

    async function handleSubmit(e) {
        e.preventDefault();
        const form = e.target;
        clearErrors(form);
        if (!validate(form)) return;

        const expense = document.getElementById('expense').value.trim();
        const category = document.getElementById('category').value;
        const amount = Math.round(parseFloat(document.getElementById('amount').value) * 100) / 100;
        const date = document.getElementById('date').value;
        const time = document.getElementById('time').value;

        const username = CF.getUser();
        const expenses = CF.getExpenses();
        if (!expenses[username]) expenses[username] = [];
        const upi = document.getElementById('upi').checked;
        const ref = upi ? document.getElementById('ref').value.trim().toUpperCase() : '';
        if (upi && excludedReceipt(document.getElementById('receipt').value)) {
            return CF.toast('Clear or replace the receipt before saving.', 'error');
        }
        if (ref && !/^[A-Z0-9][A-Z0-9-]{0,29}$/.test(ref)) {
            return setFieldError('ref', 'Use letters, numbers or hyphens.');
        }
        if (ref && expenses[username].some(item => String(item.ref || '').trim().toUpperCase() === ref)) {
            return setFieldError('ref', 'This UPI transaction is already recorded.');
        }
        expenses[username].push({
            ...(upi ? { method: 'UPI', ref } : {}),
            id: CF.uid(),
            expense: expense,
            category: category,
            amount: amount,
            date: date,
            time: time
        });
        if (!await CF.saveExpenses(expenses)) return;

        const btn = form.querySelector('button[type="submit"]');
        btn.disabled = true;

        CF.toast('Expense saved successfully!', 'success');
        setTimeout(function () { window.location.href = 'view-expense.html'; }, 900);
    }
})();