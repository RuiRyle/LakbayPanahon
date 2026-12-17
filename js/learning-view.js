const fullscreen = document.querySelector('[data-learning-fullscreen]');
function fullscreenHost() {
    // Keep the student shell visible when the quiz runs inside its same-origin frame.
    try {
        if (fullscreen?.id === 'quizFullscreen' && parent.location.origin === location.origin) return parent.document;
    } catch { /* Cross-origin embeds can only use their own document. */ }
    return document;
}
const host = fullscreenHost();
if (fullscreen && host.fullscreenEnabled && host.documentElement.requestFullscreen) {
    const status = document.querySelector('[data-learning-fullscreen-status]');
    let ownsShellFullscreen = false;
    const sync = () => {
        const expanded = Boolean(host.fullscreenElement);
        if (!expanded) ownsShellFullscreen = false;
        const label = expanded ? 'Exit full screen' : 'Enter full screen';
        fullscreen.toggleAttribute('data-expanded', expanded);
        fullscreen.title = label;
        fullscreen.setAttribute('aria-label', label);
        status.textContent = '';
    };
    const connect = () => {
        host.addEventListener('fullscreenchange', sync);
        sync();
    };
    fullscreen.hidden = false;
    connect();
    window.addEventListener('pagehide', () => {
        host.removeEventListener('fullscreenchange', sync);
        if (ownsShellFullscreen && host.fullscreenElement === host.documentElement) {
            host.exitFullscreen().catch(() => {});
        }
        ownsShellFullscreen = false;
    });
    window.addEventListener('pageshow', connect);
    fullscreen.addEventListener('click', async () => {
        try {
            if (host.fullscreenElement) await host.exitFullscreen();
            else {
                await host.documentElement.requestFullscreen();
                ownsShellFullscreen = host !== document && host.fullscreenElement === host.documentElement;
            }
        } catch {
            status.textContent = 'Full screen is unavailable. You can keep learning here.';
        }
    });
}
