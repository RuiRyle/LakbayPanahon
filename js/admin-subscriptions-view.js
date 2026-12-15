import {teacherPlanRequest} from './teacher-plan-client.js';

const philippinesDate = new Intl.DateTimeFormat('en-PH', {dateStyle:'medium', timeZone:'Asia/Manila'});
const pesos = new Intl.NumberFormat('en-PH', {style:'currency', currency:'PHP'});
const statusLabels = {
    free:'Free', checkout:'Checkout started', pending:'Payment pending', initial_failed:'Payment failed',
    active:'Active', ending:'Renewal canceled', past_due:'Past due', expired:'Ended'
};

function add(parent, tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    parent.append(element);
    return element;
}

function subscriptionCard(parent, row, source) {
    const card = add(parent, 'article', '', 'admin-subscription-card');
    const header = add(card, 'header', '');
    const identity = add(header, 'div', '');
    add(identity, 'h3', row.name || row.email || 'Unavailable teacher account');
    if (row.email && row.name) add(identity, 'p', row.email);

    const periodActive = row.periodEnd > Date.now();
    const state = ['active','ending'].includes(row.state) && !periodActive ? 'expired' : row.state;
    const status = source === 'pilot' ? (periodActive ? 'Active' : 'Ended') : statusLabels[state] || 'Unavailable';
    const badge = add(header, 'span', status, 'admin-subscription-badge');
    badge.dataset.state = source === 'pilot' ? (periodActive ? 'active' : 'expired') : state;

    const details = add(card, 'dl', '', 'admin-subscription-summary');
    add(details, 'dt', 'Access type');
    add(details, 'dd', source === 'pilot' ? 'Complimentary Teacher Lakbay Plus' : row.provider);
    if (row.periodEnd) {
        add(details, 'dt', 'Recorded period end');
        add(details, 'dd', philippinesDate.format(row.periodEnd));
    }

    if (source === 'test' && row.history.length) {
        const latest = row.history[0];
        add(details, 'dt', 'Latest payment');
        add(details, 'dd', `${latest.status === 'paid' ? 'Succeeded' : 'Failed'} · ${pesos.format(latest.amount / 100)}`);
        const history = add(card, 'details', '', 'admin-subscription-history');
        add(history, 'summary', `Test payment history (${row.history.length})`);
        const entries = add(history, 'ul', '');
        for (const payment of row.history) {
            const entry = add(entries, 'li', '');
            add(entry, 'strong', payment.kind === 'renewal' ? 'Renewal' : 'Initial payment');
            add(entry, 'span', `${philippinesDate.format(payment.at)}${payment.scheduled ? ' (cycle date)' : ''}`);
            add(entry, 'span', pesos.format(payment.amount / 100));
            add(entry, 'span', payment.status === 'paid' ? 'Test payment succeeded' : 'Test payment failed');
        }
    }
    if (row.hasAccount) {
        const link = add(card, 'a', source === 'pilot' ? 'Manage pilot access' : 'View teacher account', 'teacher-class-link');
        link.href = `admin-accounts.html?role=teacher&account=${encodeURIComponent(row.id)}${source === 'pilot' ? '#adminTeacherPlan' : ''}`;
    }
}

export function mountSubscriptions(root) {
    const source = root.querySelector('select');
    const status = root.querySelector('[role="status"]');
    const results = root.querySelector('.admin-subscription-results');
    const previous = root.querySelector('#adminSubscriptionsPrevious');
    const next = root.querySelector('#adminSubscriptionsNext');
    let request = 0, cursors = [null], nextCursor = null;

    async function load(target) {
        const current = ++request;
        const category = source.value;
        results.replaceChildren();
        results.setAttribute('aria-busy', 'true');
        previous.disabled = next.disabled = true;
        status.textContent = 'Loading subscriptions…';
        try {
            const {rows, nextCursor:following, available} = await teacherPlanRequest({action:'listSubscriptions', source:category, cursor:target.at(-1)});
            if (current !== request) return;
            for (const row of rows) subscriptionCard(results, row, category);
            cursors = target;
            nextCursor = following;
            status.textContent = rows.length ? `Page ${cursors.length} · ${rows.length} ${rows.length === 1 ? 'record' : 'records'}`
                : !available ? 'Test checkout is unavailable in this workspace.'
                : category === 'test' ? 'No test subscriptions on this page.' : 'No complimentary grants on this page.';
        } catch (error) {
            if (current !== request) return;
            results.replaceChildren();
            nextCursor = null;
            status.textContent = error.code === 'functions/permission-denied' ? 'An active administrator account is required.'
                : 'Subscriptions could not load. Use Refresh subscriptions to try again.';
        } finally {
            if (current === request) {
                results.removeAttribute('aria-busy');
                previous.disabled = cursors.length <= 1;
                next.disabled = !nextCursor;
            }
        }
    }

    source.addEventListener('change', () => {cursors = [null]; void load(cursors);});
    previous.addEventListener('click', () => load(cursors.slice(0, -1)));
    next.addEventListener('click', () => load([...cursors, nextCursor]));
    return {
        refresh:() => load(cursors),
        reset() {
            ++request;
            cursors = [null];
            nextCursor = null;
            previous.disabled = next.disabled = true;
            status.textContent = '';
            results.replaceChildren();
            results.removeAttribute('aria-busy');
        }
    };
}
