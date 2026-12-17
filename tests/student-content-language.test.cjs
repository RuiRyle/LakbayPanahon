const {test}=require('node:test');
const assert=require('node:assert/strict');
const {compile}=require('../scripts/compile-filipino-content.cjs');
test('Filipino passages are bound to the source wording and review state',async()=>{
 const {readFilipinoPassage:read}=await import('../js/student-content-language.js');
 const data=compile([{source:'Read this.',fil:'Basahin ito.'}]);
 assert.deepEqual(await read(data,' Read  this. '),{text:'Basahin ito.',reviewed:false});
 assert.equal(await read(data,'Read these.'),null);
 assert.throws(()=>compile([{source:'Read this.',fil:'Basahin ito.',reviewed:'false'}]));
 assert.throws(()=>compile(['Isa','Dalawa'].map(fil=>({source:'One',fil}))));
 const {default:catalog}=await import('../js/learning-fil.js');
 assert.deepEqual(await read(catalog,'Archipelago'),{text:'Kapuluan',reviewed:true});
 assert.equal((await read(catalog,'Lapulapu and the Battle of Mactan')).text,'Si Lapulapu at ang Labanan sa Mactan');
});
test('Filipino audio uses a Filipino voice or reports that none is available',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),spoken=[],voices=[{lang:'en-US'}];
 const context={document:{getElementById:()=>null,querySelector:()=>null,dispatchEvent(){}},CustomEvent,SpeechSynthesisUtterance:class{},localStorage:{getItem:()=>null}};
 context.window={speechSynthesis:{getVoices:()=>voices,cancel(){},speak:u=>spoken.push(u)},SpeechSynthesisUtterance:context.SpeechSynthesisUtterance,addEventListener(){}};
 vm.runInNewContext(fs.readFileSync('js/adventure-voice.js','utf8'),context);
 let error;
 const play=()=>context.window.LakbayNarrator.play('Kapuluan',{languages:['fil'],onerror:e=>error=e});
 play();assert.equal(error,'no-fil-voice');assert.equal(spoken.length,0);
 voices.push({lang:'tl-PH'});play();assert.equal(spoken[0].voice.lang,'tl-PH');
});
