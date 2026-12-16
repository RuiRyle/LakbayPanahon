export function mountAdministration(root) {
    const add = (tag, copy, parent, className) => {
        const node = document.createElement(tag);
        if (copy) node.textContent = copy;
        if (className) node.className = className;
        parent?.append(node);
        return node;
    };
    const icon = (parent, path, className) => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        if (className) svg.classList.add(className);
        const shape = document.createElementNS(svg.namespaceURI, 'path');
        shape.setAttribute('d', path);
        svg.append(shape);
        parent.append(svg);
    };
    const headingId = root.getAttribute('aria-labelledby');
    const banner = add('header', null, null, 'administration-banner');
    const access=add('div',null,banner,'ops-access');
    const badge=add('strong','Checking site access…',access,'ops-state');
    badge.setAttribute('role','status');
    const countdown=add('span',null,access,'ops-countdown');
    countdown.setAttribute('role','timer');
    const title = add('h1', 'Admin Tools', banner);
    title.id = headingId;
    add('p', 'Post announcements, manage registration and schedule maintenance.', banner);
    const art = add('img', null, banner);
    art.src = '../assets/brand/administration-landscape.svg';
    art.alt = '';

    const tools = add('div', null, null, 'admin-tools-content');

    const notices=add('section',null,tools,'ops-card ops-notices');
    notices.innerHTML=`<header><div class="ops-notice-heading"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 9h5l11-5v16L8 15H3zM8 9v6m-4 0 2 6h3l-2-6m15-5v4"/></svg><div><h2>System announcements</h2><p>Send updates to teachers and students through Notifications.</p></div></div><button type="button" disabled aria-haspopup="dialog"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>New announcement</button></header>
        <div class="ops-tabs" role="group" aria-label="Announcement status"><button data-list="Active" aria-pressed="true">Active</button><button data-list="Scheduled" aria-pressed="false">Scheduled</button><button data-list="History" aria-pressed="false">History</button></div>
        <p role="status">Checking announcements...</p><div class="ops-feed"></div>`;
    const registration=add('section',null,tools,'ops-card ops-registration');
    registration.innerHTML=`<h2>Registration controls</h2><p>Choose who can create a new account.</p>
        <div>Student registration <strong data-role="student">Checking…</strong></div>
        <div>Teacher registration <strong data-role="teacher">Checking…</strong></div>
        <p role="status"></p><button type="button" disabled>Manage registration</button>`;
    const log=add('section',null,tools,'ops-card ops-log');
    log.innerHTML='<header><div><h2>Recent system activity</h2><p>Latest changes by administrators &middot; Philippine time</p></div></header><ol></ol><button hidden type="button">View more activity</button>';
    const guide = add('details', null, tools, 'admin-recovery-guide');
    add('summary','Help & recovery',guide);
    const guideHeading = add('div', null, guide, 'administration-guide-heading');
    icon(guideHeading, 'M5 7h14v14H5zM8 7V4h8v3M9 14l2 2 4-4', 'administration-guide-icon');
    const guideTitle = add('h2', 'Check whether a decision saved', guideHeading);
    guideTitle.id = 'adminRecoveryGuide';
    guide.setAttribute('aria-labelledby', guideTitle.id);
    add('p', 'If you lost your connection while saving, check for the existing decision before you submit again.', guide);

    const paths = add('div', null, guide, 'administration-recovery-paths');
    const current = add('details', null, paths, 'administration-recovery-step');
    add('summary', 'The review is still open', current);
    add('p', 'When the page offers Check saved decision or Check activation result, use it to look up the original attempt. Wait for confirmation before deciding whether to retry.', current);
    const history = add('details', null, paths, 'administration-recovery-step');
    add('summary', 'I left the review page', history);
    const steps = add('ol', null, history);
    add('li', 'Find the student or teacher in User Accounts and open View decision history.', steps);
    add('li', 'Match the action, saved reason, and time. Choose Load More Decisions if you need older records.', steps);
    add('li', 'Teacher approval and classroom activation may have separate records. Confirm the step you were saving before submitting again.', steps);
    add('a', 'Open User Accounts', history, 'administration-disclosure-link').href = 'admin-accounts.html';

    for(const [question,answer] of [
        ['Did my announcement go out?','Look under Active and check the audience. Scheduled notices appear automatically at the selected Philippine time. Check History for expired or withdrawn messages.'],
        ['How do I restore access?','Choose Reopen site under Maintenance mode. If the countdown is still running, choose Cancel countdown instead.'],
        ['How do I reopen registration?','Choose Manage registration, select Open for the affected role, then review and confirm. Ending maintenance does not change these settings.']
    ]){
        const help=add('details',null,guide,'administration-recovery-step');
        add('summary',question,help);add('p',answer,help);
    }
    const panel=root.querySelector('.maintenance-control');
    root.replaceChildren(banner, tools);
    if(panel){registration.after(panel);badge.textContent=panel.dataset.label||badge.textContent;countdown.textContent=panel.dataset.countdown||'';}
    root.classList.add('administration-reference');
}
