'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {readChecks,writeCheck}=require('../servidor/checklist-store.cjs');
test('persiste marcações por card e pasta e restaura o padrão ao desfazer',()=>{
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'checklist-store-test-')),root=path.join(base,'state'),id='0011223344556677';
 const doc=path.join(base,'ROADMAP.md');fs.writeFileSync(doc,'untouched');
 try{
  writeCheck(root,'Axel','one',{id,base:false,checked:true});
  a.deepEqual(readChecks(root,'Axel','one'),{[id]:{base:false,checked:true}});
  a.deepEqual(readChecks(root,'Axel','two'),{});
  writeCheck(root,'Axel','one',{id,base:false,checked:false});
  a.deepEqual(readChecks(root,'Axel','one'),{});
  a.equal(fs.readFileSync(doc,'utf8'),'untouched');
  a.throws(()=>writeCheck(root,'Axel','one',{id:'invalid',base:false,checked:true}),{code:'EINVAL'});
 }finally{for(const f of fs.readdirSync(root))fs.unlinkSync(path.join(root,f));fs.rmdirSync(root);fs.unlinkSync(doc);fs.rmdirSync(base);}
});

test('responsavel planejado e autor da conclusao sobrevivem a marcar e desmarcar',()=>{const b=fs.mkdtempSync(path.join(os.tmpdir(),'check-plan-')),root=path.join(b,'state'),id='aabbccddeeff0011';try{writeCheck(root,'card','workspace',{id,change:'owner',actor:'normandy'});writeCheck(root,'card','workspace',{id,base:false,checked:true});writeCheck(root,'card','workspace',{id,change:'doneBy',actor:'infinity'});a.deepEqual(readChecks(root,'card','workspace')[id],{owner:'normandy',doneBy:'infinity',base:false,checked:true});writeCheck(root,'card','workspace',{id,base:false,checked:false});a.deepEqual(readChecks(root,'card','workspace')[id],{owner:'normandy',doneBy:'infinity'});a.throws(()=>writeCheck(root,'card','workspace',{id,change:'doneBy',actor:'arbitrary'}),{code:'EINVAL'});}finally{for(const name of fs.readdirSync(root))fs.unlinkSync(path.join(root,name));fs.rmdirSync(root);fs.rmdirSync(b);}});
