'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {stages,replaceStage}=require('../servidor/roadmap-stage.cjs');
const src='\uFEFF# Roadmap\r\n## 3. Etapa 1/8 — Primeiro\r\nA\r\n### Subpasso\r\nB\r\n\r\n## 4. Etapa 2/8 — Segundo\r\nNão alterar.\r\n## Histórico\r\nPreservado.\r\n';
test('edita só o trecho selecionado e preserva UTF-8 BOM, CRLF e as demais seções',()=>{
 const [one,two]=stages(src);a.equal(one.number,1);a.equal(two.number,2);
 a.equal(replaceStage(src,one.id,'Novo\n### Subpasso\nDetalhe\n'),src.slice(0,one.start)+'Novo\r\n### Subpasso\r\nDetalhe\r\n'+src.slice(one.end));
 a.equal(replaceStage(src,one.id,src.slice(one.start,one.end).replace(/\r\n/g,'\n')),src);
});
test('detecta etapas em subtítulos e descarta títulos dentro de blocos de código',()=>{
 const r='# Roadmap\n## Etapas\n### 1/8 - Primeiro\n~~~md\n### 8/8 - Exemplo\n~~~\n### 2/8 - Segundo\n';
 a.deepEqual(stages(r).map(s=>s.number),[1,2]);
 a.throws(()=>replaceStage(r,stages(r)[0].id,'### 3/8 - Novo'),{code:'EINVAL'});
 a.throws(()=>replaceStage(r,stages(r)[0].id,'~~~\nCódigo'),{code:'EINVAL'});
});

test('grava em pasta de prova e rejeita uma revisão antiga',async()=>{const f=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),{saveStage,readRoadmap}=require('../servidor/roadmap-stage.cjs');const dir=await f.mkdtemp(path.join(os.tmpdir(),'roadmap-stage-test-'));const file=path.join(dir,'ROADMAP.md');try{await f.writeFile(file,src);const before=await readRoadmap(dir);const id=stages(before.text)[0].id;const input={id,version:before.version,body:'Novo\n'};a.deepEqual(await saveStage(dir,input),{changed:true});a.equal(await f.readFile(file,'utf8'),replaceStage(src,id,input.body));await a.rejects(saveStage(dir,input),{code:'EBUSY'});}finally{await f.unlink(file);await f.rmdir(dir);}});
