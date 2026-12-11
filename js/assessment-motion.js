const activeTransitions = new WeakMap();
const renderedStates = new WeakMap();

export function animateAssessmentArrival(element, state) {
    if (!element?.animate) return;
    if (state !== undefined) {
        if (renderedStates.get(element) === state) return;
        renderedStates.set(element, state);
    }
    activeTransitions.get(element)?.cancel();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.querySelector('.lakbay-reduce-motion')) return;

    activeTransitions.set(element, element.animate(
        [{ opacity: 0.84 }, { opacity: 1 }],
        { duration: 160, easing: 'ease-out' }
    ));
}

export function renderQuizHeartLoss(notice, hearts) {
    const emblem = document.createElement('span');
    emblem.className = 'quiz-heart-loss-emblem';
    emblem.setAttribute('aria-hidden', 'true');
    emblem.textContent = '♡';

    const details = document.createElement('div');
    details.className = 'quiz-heart-loss-details';
    const heading = document.createElement('div');
    heading.className = 'quiz-heart-loss-heading';
    const title = document.createElement('strong');
    title.textContent = 'Incorrect';
    const penalty = document.createElement('span');
    penalty.className = 'quiz-heart-loss-penalty';
    penalty.textContent = '−1 heart';
    heading.append(title, ' ', penalty);
    const remaining = document.createElement('span');
    remaining.className = 'quiz-heart-loss-remaining';
    remaining.textContent = hearts === 1
        ? '1 heart left'
        : hearts + ' hearts left';
    details.append(heading, remaining);
    notice.replaceChildren(emblem, details);
}
