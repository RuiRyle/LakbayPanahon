import {db} from './firebase-config.js';
import {collection, doc, onSnapshot, query, runTransaction, serverTimestamp, where}
    from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {appConfirm} from './app-dialog.js';

const kinds = {maintenance: 'Maintenance', update: 'System update'};
const postedDate = new Intl.DateTimeFormat('en-PH', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila'
});

function add(parent, tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    if (tag === 'button') node.type = 'button';
    parent.append(node);
    return node;
}

function createComposer(uid, current, published) {
    const dialog = add(document.body, 'dialog', 'system-composer');
    dialog.setAttribute('aria-labelledby', 'systemComposerTitle');
    dialog.innerHTML = `
        <form>
            <header>
                <p>LakbayPanahon · System notices</p>
                <h2 id="systemComposerTitle">New announcement</h2>
                <p>Visible to all teachers, students and admins in Notifications.</p>
            </header>
            <fieldset>
                <label>Announcement type
                    <select name="kind"><option value="maintenance">Maintenance</option><option value="update">System update</option></select>
                </label>
                <label>Title
                    <input name="subject" required maxlength="100" placeholder="Scheduled maintenance">
                </label>
                <label>Message
                    <textarea name="message" rows="5" required maxlength="1500" placeholder="Include the date, time zone, expected duration and affected features."></textarea>
                </label>
                <small></small>
            </fieldset>
            <article class="system-preview" hidden>
                <span class="system-kind"></span><h3></h3><p class="system-body"></p>
            </article>
            <p class="system-form-status" role="status"></p>
            <footer><button type="button">Cancel</button><button type="submit">Preview</button></footer>
        </form>`;
    const form = dialog.querySelector('form');
    const {kind, subject, message} = form.elements;
    const fields = form.querySelector('fieldset');
    const preview = form.querySelector('article');
    const status = form.querySelector('[role=status]');
    const [back, submit] = form.querySelectorAll('button');
    let saving = false;
    function updateFields() {
        message.placeholder = kind.value === 'maintenance'
            ? 'Include the date, time zone, expected duration and affected features.'
            : 'Explain what changed and any steps people need to take.';
        form.querySelector('small').textContent = message.value.length + ' / 1,500';
        for (const input of [subject, message]) {
            input.setCustomValidity(input.value && !input.value.trim() ? 'Enter text here.' : '');
        }
    }
    function setPreview(show) {
        fields.hidden = show;
        preview.hidden = !show;
        status.textContent = '';
        dialog.querySelector('h2').textContent = show ? 'Review announcement' : 'New announcement';
        back.textContent = show ? 'Edit' : 'Cancel';
        submit.textContent = show ? 'Publish to everyone' : 'Preview';
        if (show) {
            preview.querySelector('span').textContent = kinds[kind.value];
            preview.querySelector('h3').textContent = subject.value.trim();
            preview.querySelector('p').textContent = message.value.trim();
            back.focus();
        } else subject.focus();
    }
    form.addEventListener('input', updateFields);
    back.addEventListener('click', () => {
        if (preview.hidden) dialog.close();
        else setPreview(false);
    });
    dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (saving || !current()) return;
        if (preview.hidden) {
            setPreview(true);
            return;
        }
        saving = back.disabled = submit.disabled = true;
        status.textContent = 'Publishing…';
        const ref = doc(collection(db, 'systemAnnouncements'));
        try {
            await runTransaction(db, async transaction => {
                if (!current()) throw Error('Account changed');
                transaction.set(ref, {
                    kind: kind.value, title: subject.value.trim(), body: message.value.trim(),
                    status: 'published', publishedBy: uid, publishedAt: serverTimestamp()
                });
            });
            if (current()) {
                dialog.close();
                published();
            }
        } catch {
            status.textContent = 'Could not confirm publication. Check Notifications before trying again.';
        } finally {
            saving = back.disabled = submit.disabled = false;
        }
    });
    return {
        open() {
            form.reset();
            updateFields();
            dialog.showModal();
            setPreview(false);
        },
        dispose() { dialog.close(); dialog.remove(); }
    };
}

export function mountSystemAnnouncements({system, footer, uid, role, current, signal, onUnread, closePanel, openPanel}) {
    const admin = role === 'admin';
    const heading = add(system, 'h3', 'notification-source', 'LakbayPanahon');
    const status = add(system, 'p', 'system-notice-status', 'Checking system notices…');
    status.setAttribute('role', 'status');
    const feed = add(system, 'div', 'system-feed');
    const storageKey = 'lakbay:system-notices:' + uid;
    const seen = new Set();
    let notices = [];
    let unsubscribe, composer, dashboardAction;
    function readSeen() {
        try {
            const stored = JSON.parse(localStorage.getItem(storageKey));
            if (Array.isArray(stored)) for (const id of stored) seen.add(id);
        } catch { /* Keep read markers in memory when storage is unavailable. */ }
    }
    function updateUnread() {
        for (const item of feed.children) item.dataset.unread = String(!seen.has(item.dataset.id));
        onUnread(notices.filter(item => !seen.has(item.id)).length);
    }
    function markRead(id) {
        readSeen();
        seen.add(id);
        try {
            localStorage.setItem(storageKey, JSON.stringify(notices.map(item => item.id).filter(key => seen.has(key))));
        } catch { /* Read state still works for this page. */ }
        updateUnread();
    }
    readSeen();
    window.addEventListener('storage', event => {
        if (event.key === storageKey && current()) { readSeen(); updateUnread(); }
    }, {signal});

    if (admin) {
        composer = createComposer(uid, current, () => {
            openPanel();
            status.textContent = 'Announcement published.';
        });
        const compose = () => { closePanel(); composer.open(); };
        const create = add(footer, 'button', 'system-create', 'New announcement');
        footer.prepend(create);
        create.addEventListener('click', compose);
        const actions = document.querySelector('[data-admin-page="overview"] .admin-hero-copy .workspace-hero-actions');
        if (actions) {
            dashboardAction = add(actions, 'button', 'system-dashboard-action', 'New system announcement');
            dashboardAction.setAttribute('aria-haspopup', 'dialog');
            dashboardAction.addEventListener('click', compose);
        }
    }

    async function withdraw(item, button) {
        if (!await appConfirm('Remove “' + item.title + '” from everyone’s notifications?', {
            title: 'Withdraw announcement?', confirmLabel: 'Withdraw'
        }) || !current()) return;
        button.disabled = true;
        try {
            const ref = doc(db, 'systemAnnouncements', item.id);
            await runTransaction(db, async transaction => {
                const latest = await transaction.get(ref);
                if (current() && latest.data()?.status === 'published') {
                    transaction.update(ref, {status: 'withdrawn', withdrawnBy: uid, withdrawnAt: serverTimestamp()});
                }
            });
            if (current()) {
                status.textContent = 'Announcement withdrawn.';
                heading.focus();
            }
        } catch {
            button.disabled = false;
            status.textContent = 'Could not withdraw this announcement. Check your connection and try again.';
        }
    }
    heading.tabIndex = -1;
    function render() {
        status.textContent = notices.length ? '' : 'No current system notices.';
        const existing = new Map([...feed.children].map(node => [node.dataset.id, node]));
        for (const [index, item] of notices.entries()) {
            let entry = existing.get(item.id);
            existing.delete(item.id);
            if (!entry) {
                entry = add(feed, 'details', 'system-notice');
                entry.dataset.id = item.id;
                entry.dataset.kind = item.kind;
                const summary = add(entry, 'summary', 'system-summary');
                add(summary, 'span', 'system-kind', kinds[item.kind]);
                add(summary, 'strong', 'system-title', item.title);
                add(summary, 'time', 'system-posted', postedDate.format(item.time) + ' PH time').dateTime = new Date(item.time).toISOString();
                add(entry, 'p', 'system-body', item.body);
                entry.addEventListener('toggle', () => { if (entry.open && current()) markRead(item.id); });
                if (admin) {
                    const remove = add(entry, 'button', 'system-withdraw', 'Withdraw announcement');
                    remove.addEventListener('click', () => withdraw(item, remove));
                }
            }
            if (feed.children[index] !== entry) feed.insertBefore(entry, feed.children[index]);
        }
        for (const entry of existing.values()) entry.remove();
        updateUnread();
    }
    function refresh() {
        unsubscribe?.();
        status.textContent = 'Checking system notices…';
        const published = query(collection(db, 'systemAnnouncements'), where('status', '==', 'published'));
        unsubscribe = onSnapshot(published, {includeMetadataChanges: true}, snapshot => {
            if (!current() || snapshot.metadata.hasPendingWrites) return;
            if (snapshot.metadata.fromCache) {
                status.textContent = 'Waiting for a connection to check system notices…';
                return;
            }
            notices = snapshot.docs.map(record => ({
                ...record.data(), id: record.id, time: record.data().publishedAt.toMillis()
            })).sort((a,b) => b.time - a.time);
            render();
        }, () => {
            if (!current()) return;
            notices = [];
            render();
            status.textContent = 'System notices could not load. Use Refresh to try again.';
        });
    }
    refresh();
    return {refresh, dispose() { unsubscribe(); composer?.dispose(); dashboardAction?.remove(); }};
}
