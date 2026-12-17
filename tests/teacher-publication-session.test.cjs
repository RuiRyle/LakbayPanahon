const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../js/teacher-workspace.js'),'utf8');
for(const kind of ['announcement','assignment']){
 test(kind+' late saves cannot clear a newer draft or session',async()=>{
  const owner={uid:'teacher'},attempt={owner,generation:7,recordId:'first'};
  const form={dataset:{recordId:'first'},reset(){assert.fail('old save cleared the editor');}};
  const ctx=vm.createContext({auth:{currentUser:owner},epoch:7,publicationWrites:new Map([[kind,attempt]]),$:()=>form});
  vm.runInContext(source.slice(source.indexOf('function currentPublication('),source.indexOf('function checkPublicationSave(')),ctx);
  assert.equal(ctx.currentPublication(kind,attempt),true);
  ctx.auth.currentUser={uid:'teacher'};
  await ctx.finishPublicationSave(kind,attempt);
  ctx.auth.currentUser=owner;ctx.epoch++;
  await ctx.finishPublicationSave(kind,attempt);
  ctx.epoch=7;form.dataset.recordId='second';
  await ctx.finishPublicationSave(kind,attempt);
  form.dataset.recordId='first';ctx.publicationWrites.set(kind,{...attempt});
  await ctx.finishPublicationSave(kind,attempt);
  assert.notEqual(ctx.publicationWrites.get(kind),attempt);
 });
}
