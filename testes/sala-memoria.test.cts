'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),p=require('node:path');
const {randomUUID}=require('node:crypto'),http=require('node:http');
const memory=require('../sala/sala-memoria.cts'),{buildRoom}=require('../sala/sala.cts');
test('archive finds an old round and returns its original, roles and reply',async t=>{
 const root=fs.mkdtempSync(p.join(os.tmpdir(),'sala-memoria-'));
 const bytes=Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000','hex');
 const add=(at,text,mime=null)=>{
  const id=randomUUID(),dir=p.join(root,id);fs.mkdirSync(dir);
  fs.writeFileSync(p.join(dir,'round.json'),JSON.stringify({id,at,text,mime,normandy:{state:'done',text:'Escolho a esquerda.'},infinity:{state:'off'}}));
  if(mime){fs.writeFileSync(p.join(dir,'input.png'),bytes);fs.writeFileSync(p.join(dir,'infinity.json'),JSON.stringify({id,text:'Escolho a personagem da direita, de cabelo roxo.'}));fs.writeFileSync(p.join(dir,'exchange.json'),JSON.stringify({state:'done',text:'Concordo com a escolha.'}));}
  return id;
 };
 const old=add(1,'Escolham o avatar na imagem.','image/png');for(let n=2;n<39;n++)add(n,'assunto neutro');
 const hit=memory.select(root,'Qual era a imagem da personagem de cabelo roxo?');
 assert.equal(hit.historicalImage.id,old);
 assert.deepEqual(fs.readFileSync(hit.historicalImage.imagePath),bytes);
 assert.equal(memory.entry(root,old).replicaNormandy,'Concordo com a escolha.');
 assert.ok(hit.context.some(x=>x.id===old&&x.infinity.includes('cabelo roxo')));
 assert.equal(memory.select(root,'Qual a cor do cabelo?').historicalImage,null);
 assert.equal(memory.entry(root,'..'),null);
 assert.equal(memory.search(root,'avatar')[0].id,old);
 const calls=[];
 const srv=http.createServer(buildRoom({root,origin:'http://127.0.0.1',dispatch:async r=>(calls.push(r),'resposta de teste')}));
 await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
 t.after(()=>srv.close());
 const base='http://127.0.0.1:'+srv.address().port;
 const api=await (await fetch(base+'/api/sala/memoria?q=avatar')).json();
 assert.equal(api.items[0].id,old);assert.equal(api.items[0].imagePath,undefined);
 const original=Buffer.from(await (await fetch(base+'/api/sala/'+old+'/imagem')).arrayBuffer());
 assert.deepEqual(original,bytes);
 const sent=await fetch(base+'/api/sala',{method:'POST',headers:{origin:'http://127.0.0.1','content-type':'application/json','x-monitoramento-room':'1'},body:JSON.stringify({text:'Que imagem do avatar ficou escolhida?'})});
 assert.equal(sent.status,201);
 for(let i=0;i<10&&!calls.length;i++)await new Promise(r=>setTimeout(r,10));
 assert.equal(calls[0].previousImageId,old);assert.deepEqual(fs.readFileSync(calls[0].imagePath),bytes);
});