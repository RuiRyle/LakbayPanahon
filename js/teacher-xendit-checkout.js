let sdkReady;

function loadComponents() {
    if (!sdkReady) {
        sdkReady = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://assets.xendit.co/components/v0.0.49/index.umd.js';
            script.crossOrigin = 'anonymous';
            script.integrity = 'sha384-HpoII+86/Ksqnl7J0DKLTLXkwbG+cLMpOw91IxmHDGaWTVmR3vuALlr4OwORrdIe';
            const timeout=setTimeout(()=>script.onerror(),20000);
            script.onload = () => {
                clearTimeout(timeout);
                if (window.Xendit?.XenditComponents) resolve(window.Xendit.XenditComponents);
                else script.onerror();
            };
            script.onerror = () => {
                clearTimeout(timeout);
                script.onerror=script.onload=null;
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
        submit.textContent = 'Subscribe to Plus';
        const form=document.createElement('div');
        form.className='teacher-payment-preview-form';
        const confirm=document.createElement('div');
        confirm.className='teacher-payment-confirm';
        const price=document.createElement('dl');
        price.className='teacher-payment-confirm-amount';
        price.innerHTML='<dt>Total due today</dt><dd>₱199.00</dd>';
        const retry=document.createElement('button');
        retry.type='button';
        retry.className='teacher-payment-primary';
        retry.textContent='Reload secure fields';
        retry.hidden=true;
        confirm.append(price,status,submit,retry);
        form.append(fields,action,confirm);
        parent.append(form);

        return async function open() {
            let ready = false;
            let busy=false, pending=false, complete=false;
            const sync=()=>{
                submit.disabled = !ready || busy || pending || complete;
                form.toggleAttribute('data-ready',!submit.disabled);
            };
            retry.hidden=true;
            status.removeAttribute('data-state');
            retry.onclick=open;
            form.removeAttribute('data-ready');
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
                if(signal.aborted)return;
                visibility.disconnect();
                controller.abort();
                submit.disabled = true;
                if (picker) sdk.destroyComponent(picker);
                if (challenge) sdk.destroyComponent(challenge);
                fields.replaceChildren();
                action.replaceChildren();
            }
            function fail(message) {
                if(signal.aborted)return;
                cleanup();
                status.textContent = message;
                status.dataset.state='error';
                submit.hidden = true;
                retry.hidden=false;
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
                const listen = (name, callback) => sdk.addEventListener(name, event=>{
                    if(!signal.aborted&&!complete)callback(event);
                }, {signal});
                listen('init', () => {
                    sync();
                    status.textContent = ready?'':'Complete the secure card fields to continue.';
                    challenge = sdk.createActionContainerComponent();
                    action.replaceChildren(challenge);
                });
                listen('action-begin', () => action.scrollIntoView({block:'nearest'}));
                listen('submission-ready', () => {
                    ready = true;
                    sync();
                    if(!busy&&!pending)status.textContent = '';
                });
                listen('submission-not-ready', () => {
                    ready = false;
                    sync();
                    if(!busy&&!pending)status.textContent='Complete the secure card fields to continue.';
                });
                listen('submission-begin', () => {
                    busy=true;
                    sync();
                    status.textContent = 'Processing your payment…';
                });
                listen('submission-end', event => {
                    busy=false;
                    sync();
                    const message=event?.userErrorMessage;
                    if(!pending)status.textContent = Array.isArray(message)?message.join(' '):message||'';
                });
                listen('session-pending', () => {
                    pending=true;
                    sync();
                    status.textContent = 'Waiting for payment confirmation…';
                });
                listen('session-not-pending', () => {
                    pending=false;
                    sync();
                    if(!busy)status.textContent=ready?'':'Complete the secure card fields to continue.';
                });
                listen('fatal-error', () => fail('Unable to load checkout. Reload the secure fields to try again.'));
                listen('session-expired-or-canceled', () => fail('This checkout ended. Reload the secure fields to start again.'));
                listen('session-complete', async () => {
                    complete=true;
                    sync();
                    submit.hidden = true;
                    status.textContent = 'Checking your payment…';
                    try {
                        await confirmPayment();
                    } catch {
                        status.textContent = 'Payment is still unconfirmed. Close checkout and check My Plan before trying again.';
                    }
                });
                picker = sdk.createChannelPickerComponent();
                fields.replaceChildren(picker);
                submit.addEventListener('click', async () => {
                    if (!ready||busy||pending||complete) return;
                    try {
                        busy=true;
                        sync();
                        await sdk.submit();
                    } catch {
                        if(signal.aborted||complete)return;
                        busy=false;
                        sync();
                        sdk.showValidationErrors();
                        status.textContent = 'Check your card details and try again.';
                    }
                }, {signal});
            } catch (error) {
                if (!signal.aborted) fail(error.code === 'functions/failed-precondition'
                    ? error.message : 'Unable to open secure checkout. Reload the secure fields to try again.');
            }
        };
    };
}
