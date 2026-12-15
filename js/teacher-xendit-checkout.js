let sdkReady;

function loadComponents() {
    if (!sdkReady) {
        sdkReady = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://assets.xendit.co/components/v0.0.49/index.umd.js';
            script.crossOrigin = 'anonymous';
            script.integrity = 'sha384-HpoII+86/Ksqnl7J0DKLTLXkwbG+cLMpOw91IxmHDGaWTVmR3vuALlr4OwORrdIe';
            script.onload = () => {
                if (window.Xendit?.XenditComponents) resolve(window.Xendit.XenditComponents);
                else script.onerror();
            };
            script.onerror = () => {
                script.remove();
                sdkReady = undefined;
                reject(Error('Payment fields could not load.'));
            };
            document.head.append(script);
        });
    }
    return sdkReady;
}

export function embeddedCardForm(startSession) {
    return (parent, confirmPayment) => {
        const dialog = parent.closest('dialog');
        const fields = document.createElement('div');
        fields.className = 'teacher-xendit-fields';
        const action = document.createElement('div');
        const status = document.createElement('p');
        status.className = 'teacher-payment-hint';
        status.setAttribute('role', 'status');
        const submit = document.createElement('button');
        submit.type = 'button';
        submit.className = 'teacher-payment-primary';
        submit.textContent = 'Subscribe to Plus · ₱199/month';
        parent.append(fields, action, status, submit);

        return async function open() {
            submit.disabled = true;
            submit.hidden = false;
            status.textContent = 'Loading secure card fields…';
            const controller = new AbortController();
            const {signal} = controller;
            let sdk, picker, challenge;
            const visibility = new MutationObserver(() => {
                if (!dialog.open || !dialog.isConnected) cleanup();
            });
            visibility.observe(dialog, {attributes:true, attributeFilter:['open']});
            visibility.observe(document.body, {childList:true, subtree:true});
            function cleanup() {
                visibility.disconnect();
                controller.abort();
                submit.disabled = true;
                if (picker) sdk.destroyComponent(picker);
                if (challenge) sdk.destroyComponent(challenge);
                fields.replaceChildren();
                action.replaceChildren();
            }
            function fail(message) {
                cleanup();
                status.textContent = message;
                submit.hidden = true;
            }
            try {
                const Components = await loadComponents();
                if (signal.aborted) return;
                const {componentsSdkKey} = await startSession();
                if (signal.aborted) return;
                if (!componentsSdkKey) throw Error('Missing session key.');
                sdk = new Components({
                    componentsSdkKey,
                    iframeFieldAppearance: {
                        inputStyles: {color:'#162f42'},
                        placeholderStyles: {color:'#526679'}
                    }
                });
                const listen = (name, callback) => sdk.addEventListener(name, callback, {signal});
                listen('init', () => {
                    status.textContent = 'Use a Xendit test card only.';
                    challenge = sdk.createActionContainerComponent();
                    action.replaceChildren(challenge);
                });
                listen('action-begin', () => action.scrollIntoView({block:'nearest'}));
                listen('submission-ready', () => { submit.disabled = false; });
                listen('submission-not-ready', () => { submit.disabled = true; });
                listen('submission-begin', () => {
                    submit.disabled = true;
                    status.textContent = 'Processing your test payment…';
                });
                listen('submission-end', event => {
                    status.textContent = event.userErrorMessage?.join(' ') || 'Use a Xendit test card only.';
                });
                listen('session-pending', () => { status.textContent = 'Waiting for payment confirmation…'; });
                listen('fatal-error', () => fail('Unable to load checkout. Close this window and try again.'));
                listen('session-expired-or-canceled', () => fail('This checkout ended. Close it and start a new checkout.'));
                listen('session-complete', async () => {
                    submit.hidden = true;
                    status.textContent = 'Checking your test payment…';
                    try {
                        await confirmPayment();
                    } catch {
                        status.textContent = 'Payment is still unconfirmed. Close checkout and check My Plan before trying again.';
                    }
                });
                picker = sdk.createChannelPickerComponent();
                fields.replaceChildren(picker);
                submit.addEventListener('click', async () => {
                    try {
                        await sdk.submit();
                    } catch {
                        sdk.showValidationErrors();
                        status.textContent = 'Check your card details and try again.';
                    }
                }, {signal});
            } catch (error) {
                if (!signal.aborted) fail(error.code === 'functions/failed-precondition'
                    ? error.message : 'Unable to open secure checkout. Close this window and try again.');
            }
        };
    };
}
