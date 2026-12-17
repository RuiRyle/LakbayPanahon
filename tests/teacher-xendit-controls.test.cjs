const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('hosted checkout retries initialization, requires SDK readiness and confirms once',async()=>{
    let sdk,attempts=0,submissions=0,confirmations=0;
    class Element extends EventTarget {
        dataset={};
        children=[];
        append(...items){this.children.push(...items);}
        replaceChildren(...items){this.children=items;}
        closest(){return {open:true,isConnected:true};}
        setAttribute(){}
        removeAttribute(){}
        toggleAttribute(){}
    }
    class Components extends EventTarget {
        constructor(){super();sdk=this;}
        createChannelPickerComponent(){return new Element();}
        createActionContainerComponent(){return new Element();}
        submit(){submissions++;}
        emit(name){this.dispatchEvent(new Event(name));}
    }
    const context=vm.createContext({
        document:{head:{append:script=>queueMicrotask(()=>script.onload())},createElement:()=>new Element()},
        window:{Xendit:{XenditComponents:Components}},MutationObserver:class{observe(){} disconnect(){}},
        AbortController,setTimeout,clearTimeout
    });
    vm.runInContext(fs.readFileSync(require.resolve('../js/teacher-xendit-checkout.js'),'utf8').replace('export function','function'),context);
    const parent=new Element();
    const open=context.embeddedCardForm(async()=>{
        if(++attempts===1)throw Error('offline');
        return {componentsSdkKey:'test-only'};
    })(parent,async()=>{confirmations++;});
    const [price,status,submit,retry]=parent.children[0].children[2].children;
    await open();
    assert.match(price.innerHTML,/199\.00/);
    assert.equal(retry.hidden,false);
    assert.equal(submit.disabled,true);
    await retry.onclick();
    sdk.emit('init');
    const click=()=>submit.dispatchEvent(new Event('click'));
    click();
    assert.equal(submissions,0);
    sdk.emit('submission-ready');
    sdk.emit('submission-not-ready');
    click();
    assert.equal(submissions,0);
    sdk.emit('submission-ready');
    click();click();
    assert.equal(submissions,1);
    sdk.emit('session-pending');
    sdk.emit('submission-end');
    assert.equal(submit.disabled,true);
    sdk.emit('session-complete');
    sdk.emit('session-complete');
    sdk.emit('session-not-pending');
    assert.equal(confirmations,1);
    assert.equal(submit.disabled,true);
    assert.match(status.textContent,/Checking/);
});
