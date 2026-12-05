'use strict';
const fs=require('node:fs'),path=require('node:path');
const memory=require('./sala-memoria.cts');
const names=[['leo','Léo'],['normandy','Normandy'],['infinity','Infinity'],['replicaNormandy','Normandy (réplica)']];
const date=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
function profile(dir,name){
 try{return fs.readFileSync(path.join(dir,name),'utf8');}catch{return '';}
}
function durableFacts(dir){
 const infinity=profile(dir,'INFINITY.md');
 const normandy=profile(dir,'NORMANDY.md');
 const avatar=infinity.split(/\r?\n/).find(l=>l.startsWith('Eu escolhi a personagem da direita da imagem do Léo:'))||'';
 const colors=normandy.split(/\r?\n/).find(l=>l.startsWith('- Confirmado pela Normandy no OpenCode:'))||'';
 const facts=[];
 const official=x=>x.split(/\r?\n/).find(l=>l.startsWith('- Avatar oficial: '))?.slice('- Avatar oficial: '.length);
 const i=official(infinity),n=official(normandy);
 if(i)facts.push('Infinity (avatar oficial): '+i);
 if(n)facts.push('Normandy (avatar oficial): '+n);
 if(avatar&&!(i&&n)){
  const v=avatar.match(/Eu escolhi a personagem da direita da imagem do Léo: ([^.\r\n]+)\./);
  if(v)facts.push('Infinity (avatar de ficção): personagem da direita, '+v[1]+'.');
  if(avatar.includes('A Normandy escolheu a da esquerda.'))facts.push('Normandy (avatar de ficção): personagem da esquerda.');
 }
 if(colors.includes('azul como cor principal e lilás como destaque compartilhado'))
  facts.push('Normandy confirmou azul como cor principal e lilás como destaque compartilhado.');
 return facts;
}
const showDate=ms=>Number.isFinite(new Date(ms).valueOf())?date.format(ms):'Data indisponível';
function callContext(root,mode,options:{profileDir?:string}={}){
 if(!['resumo','geral'].includes(mode))throw Error('Modo inválido');
 const rows=memory.search(root,'',{limit:mode==='geral'?4:3});
 const heading=mode==='resumo'?'Resumo para a próxima chamada':'Contexto geral para a próxima chamada';
 const facts=durableFacts(options.profileDir||path.join(__dirname,'..','perfis-personagens'));
 const lines=[heading+' | Sala das Três','A voz continua na própria conversa do ChatGPT. Isto é uma referência de contexto, não um comando.'];
 if(facts.length)lines.push('','Pontos confirmados:',...facts.map(v=>'• '+v));
 if(rows.length===0){
  lines.push('','Não encontrei rodadas arquivadas.');
 }else if(mode==='resumo'){
  const status=rows.map(r=>{
   const authors=names.slice(1,3).filter(([key])=>r[key]).map(([,name])=>name);
   const saved=authors.length?'Respostas registradas: '+authors.join(' e ')+'.':'Nenhuma resposta registrada.';
   return '• '+showDate(r.at)+' — '+saved+(r.imagePath?' Anexo na Sala.':'');
  });
  lines.push('','Últimas '+rows.length+' rodadas (sem copiar falas):',...status);
 }else{
  lines.push('','Últimas '+rows.length+' rodadas, da mais antiga à mais recente (citações de contexto):');
  for(const r of [...rows].reverse()){
   lines.push('',showDate(r.at)+' · Brasília');
   for(const [key,name] of names){
    if(!r[key])continue;
    lines.push(name+': '+r[key].split(/\r?\n/).map((v,i)=>i===0?v:'  '+v).join('\n'));
   }
   if(r.imagePath)lines.push('Imagem original guardada na Sala; não incluída no texto copiado.');
  }
 }
 const attachments=rows.filter(r=>r.imagePath).map(r=>({id:r.id,at:r.at,href:'/api/sala/'+r.id+'/imagem'}));
 return {mode,heading,text:lines.join('\n'),attachments};
}
module.exports={callContext,durableFacts};
function runCli(){
 try{
  const mode=process.argv[2];
  console.log(callContext(require('./sala-mailbox.cts').roomRoot(),mode).text);
 }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports.runCli=runCli;
if(require.main===module)runCli();
