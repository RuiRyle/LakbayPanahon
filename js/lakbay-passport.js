const node = (tag, copy, className) => {
    const element = document.createElement(tag);
    if (copy) element.textContent = copy;
    if (className) element.className = className;
    return element;
};
const passportObservers = new WeakMap();

function animatePassportInView(container) {
    passportObservers.get(container)?.disconnect();
    container.classList.remove('passport-in-view');
    if (typeof IntersectionObserver !== 'function') {
        container.classList.add('passport-in-view');
        return;
    }
    const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting || passportObservers.get(container) !== observer) return;
        container.classList.add('passport-in-view');
        observer.disconnect();
        passportObservers.delete(container);
    }, {rootMargin: '0px 0px -20px 0px'});
    passportObservers.set(container, observer);
    observer.observe(container);
}
export function completionDate(value) {
    const date = value?.toDate?.();
    return date instanceof Date && Number.isFinite(date.getTime())
        ? new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', year: 'numeric', month: 'short', day: 'numeric' }).format(date)
        : '';
}
export function passportEntries(groups, progress, userId) {
    const owned = progress.filter(row => row.userId === userId && row.completed === true);
    return groups.flatMap(era => era.chapters.filter(chapter => chapter.ready && chapter.completed)
        .map(chapter => {
            const record = owned.find(row => row.chapterId === chapter.id);
            if (!record) return null;
            const timestamp = record.completedAt?.toDate?.();
            return {
                id: chapter.id,
                eraId: era.id,
                title: chapter.title || 'Historical chapter',
                era: era.title || era.name || 'Philippine history',
                date: completionDate(record.completedAt),
                earnedAt: timestamp instanceof Date ? timestamp.getTime() || 0 : 0
            };
        }).filter(Boolean))
        .sort((a, b) => b.earnedAt - a.earnedAt)
        .map(({earnedAt, ...entry}) => entry);
}

function stampGrid(entries, badgeArtwork) {
    const grid = node('div', '', 'passport-destinations');
    for (const entry of entries) {
        const stamp = node('article', '', 'passport-stamp');
        const artwork = badgeArtwork?.(entry.id) || node('img', '', 'passport-fallback-art');
        if (artwork.tagName === 'IMG' && !artwork.hasAttribute('src')) {
            const symbols = {'chapter-1':'maritime','chapter-2':'archive','chapter-3':'navigation','chapter-4':'archive','chapter-5':'navigation','chapter-9':'maritime','chapter-11':'voices','chapter-12':'voices','chapter-14':'voices','chapter-15':'voices'};
            artwork.alt = '';
            artwork.src = '../assets/atlas/' + (symbols[entry.id] || 'archive') + '.svg';
        }
        const image = artwork.tagName === 'IMG' ? artwork : artwork.querySelector('img');
        if (image) image.loading = 'lazy';
        const seal = node('span', '', 'passport-earned-seal');
        seal.setAttribute('aria-hidden', 'true');
        seal.append(artwork, node('span', '✓', 'passport-earned-check'));
        const copy = node('div', '', 'passport-stamp-copy');
        copy.append(node('h3', entry.title), node('small', entry.era));
        if (entry.date) copy.append(node('small', 'Completed ' + entry.date));
        const link = node('a', 'Review chapter');
        link.setAttribute('aria-label', 'Review chapter: ' + entry.title);
        link.href = 'mission.html?' + new URLSearchParams({ chapter: entry.id });
        copy.append(link);
        stamp.append(seal, copy);
        grid.append(stamp);
    }
    return grid;
}

export function renderPassport(container, entries, badgeArtwork) {
    if (!container) return;
    container.replaceChildren();
    if (!entries.length) {
        const empty = node('div', '', 'passport-empty');
        const guide = node('div', '', 'passport-first-guide');
        const steps = node('ol', '', 'passport-first-steps');
        steps.append(node('li', 'Finish all the missions in a chapter.'),
            node('li', 'Pass the chapter challenge to earn your stamp.'));
        const link = node('a', 'See my chapters');
        link.href = '#learningPathTitle';
        guide.append(node('h3', 'Earn your first stamp'), steps, link);
        const illustration = node('span', '', 'passport-empty-illustration');
        illustration.setAttribute('aria-hidden', 'true');
        illustration.append(node('span', '', 'passport-empty-slot'));
        empty.append(guide, illustration);
        container.append(empty);
        animatePassportInView(container);
        return;
    }
    const visibleCount = 3;
    const stampWord = entries.length === 1 ? 'stamp' : 'stamps';
    const count = node('p', '', 'passport-count');
    const star = node('span', '', 'interface-icon interface-icon--star');
    star.setAttribute('aria-hidden', 'true');
    count.append(star, `${entries.length} ${stampWord} earned`);
    container.append(count, stampGrid(entries.slice(0, visibleCount), badgeArtwork));
    if (entries.length > visibleCount) {
        const more = node('details', '', 'passport-more');
        const remaining = entries.length - visibleCount;
        more.append(node('summary', `See ${remaining} more ${remaining === 1 ? 'stamp' : 'stamps'}`),
            stampGrid(entries.slice(visibleCount), badgeArtwork));
        container.append(more);
    }
    animatePassportInView(container);
}
