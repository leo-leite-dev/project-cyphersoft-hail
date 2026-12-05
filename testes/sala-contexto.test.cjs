'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto'),test=require('node:test');
const {callContext}=require('../sala/sala-contexto.cjs');
const {buildRoom}=require('../sala/sala.cjs');

function fixture(t){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sala-contexto-'));
 t.after(()=>{if(path.dirname(tmp)===os.tmpdir()&&path.basename(tmp).startsWith('sala-contexto-'))fs.rmSync(tmp,{recursive:true,force:true});});
 const root=path.join(tmp,'room'),profileDir=path.join(tmp,'profile');
 fs.mkdirSync(root); fs.mkdirSync(profileDir);
 fs.writeFileSync(path.join(profileDir,'INFINITY.md'),'Eu escolhi a personagem da direita da imagem do Léo: cabelo roxo, meio sorriso e símbolo de infinito na gola. A Normandy escolheu a da esquerda.\nTRAÇO NÃO CONFIRMADO AAA');
 fs.writeFileSync(path.join(profileDir,'NORMANDY.md'),'- Confirmado pela Normandy no OpenCode: azul como cor principal e lilás como destaque compartilhado.\nTRAÇO NÃO CONFIRMADO BBB');
 for(let i=0;i<6;i++){
  const id=randomUUID(),dir=path.join(root,id);fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir,'round.json'),JSON.stringify({id,at:Date.UTC(2026,11,5,10,0,i),text:'fictício '+i,mime:i===5?'image/png':null,normandy:{state:i===5?'done':'failed',text:i===5?'resposta Normandy':'erro privado não publicado'}}));
  if(i===5){
   fs.writeFileSync(path.join(dir,'infinity.json'),JSON.stringify({id,text:'resposta Infinity'}));
   fs.writeFileSync(path.join(dir,'exchange.json'),JSON.stringify({state:'done',text:'réplica Normandy'}));
   fs.writeFileSync(path.join(dir,'input.png'),'imagem privada de teste: nunca deve ser copiada');
  }
 }
 return {root,profileDir};
}
test('Resumo local não copia falas, anexos nem perfis não confirmados',t=>{
 const {root,profileDir}=fixture(t);
 const data=callContext(root,'resumo',{profileDir});
 assert.match(data.text,/cabelo roxo/);
 assert.match(data.text,/personagem da esquerda/);
 assert.match(data.text,/azul como cor principal/);
 assert.match(data.text,/Últimas 3 rodadas/);
 assert.match(data.text,/Respostas registradas: Normandy e Infinity/);
 for(const excluded of [/fictício/,/resposta Normandy/,/não publicado/,/TRAÇO/,/imagem privada/,/input\.png/])assert.doesNotMatch(data.text,excluded);
 assert.match(data.attachments[0].href,/^\/api\/sala\/[a-f0-9-]{36}\/imagem$/);
});
test('Contexto geral é limitado, cronológico e atribui cada fala à fonte certa',t=>{
 const {root,profileDir}=fixture(t);
 const data=callContext(root,'geral',{profileDir});
 assert.match(data.text,/Últimas 4 rodadas/);
 assert.match(data.text,/Léo: fictício 2[\s\S]*Léo: fictício 5\nNormandy: resposta Normandy\nInfinity: resposta Infinity\nNormandy \(réplica\): réplica Normandy/);
 assert.match(data.text,/Imagem original guardada na Sala/);
 assert.doesNotMatch(data.text,/fictício [01]|erro privado|imagem privada|TRAÇO/);
});
test('Arquivo vazio não inventa fatos e modo inválido é rejeitado',t=>{
 const {root,profileDir}=fixture(t);
 assert.match(callContext(path.join(root,'ausente'),'resumo',{profileDir:path.join(profileDir,'ausente')}).text,/Não encontrei rodadas arquivadas/);
 assert.throws(()=>callContext(root,'outra opção',{profileDir}),/Modo inválido/);
});
test('Endpoint oferece prévia somente por GET, sem publicar nem criar rodadas',async t=>{
 const {root}=fixture(t);
 const before=fs.readdirSync(root);
 const handler=buildRoom({root,origin:'http://127.0.0.1',exe:'inexistente'});
 const server=http.createServer(handler);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const url='http://127.0.0.1:'+server.address().port+'/api/sala/contexto?modo=geral';
  const r=await fetch(url);
  assert.equal(r.status,200);
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal((await r.json()).mode,'geral');
  assert.equal((await fetch(url,{method:'POST'})).status,405);
  assert.equal((await fetch(url.replace('geral','invalido'))).status,400);
  assert.deepEqual(fs.readdirSync(root),before);
 }finally{
  await new Promise(resolve=>server.close(resolve));
 }
});