
'use strict';
const el=id=>document.getElementById(id);
const feedback=el('feedback'),form=document.querySelector('form'),send=form.querySelector('button');
const label={working:'Consultando Normandy…',failed:'A Normandy não conseguiu responder.',interrupted:'Rodada interrompida. Envia de novo se quiser repetir.',not_connected:'Campainha não conectada.',queued:'Aviso em fila.',sent:'Aviso enviado. Aguardando a Infinity.',limit:'Limite da última hora. Esta rodada só seguiu pra Normandy.'};
let prior='';
function append(parent,tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;parent.append(e);return e;}
async function refresh(){
 if(document.hidden)return;
 try{const r=await fetch('/api/sala',{cache:'no-store'});if(!r.ok)throw Error();const {rounds,quota}=await r.json();if(quota){el('quota').textContent=quota.remaining+' de '+quota.limit+' avisos disponíveis na última hora';el('bell-status').textContent=quota.connected?'Campainha conectada.'+(!quota.remaining&&quota.nextAt?' Próximo aviso disponível às '+new Date(quota.nextAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'.':''):'Campainha da sala ainda não conectada.';}
 if(quota){el('connect-bell').hidden=quota.connected;el('connect-bell').disabled=quota.connection==='authorizing';if(quota.connection==='authorizing')el('bell-status').textContent='Aguardando autorização do Google.';}

 const roundsCount=el('room-round-count'),repliesCount=el('room-reply-count');
 if(roundsCount)roundsCount.textContent=String(rounds.length);
 if(repliesCount)repliesCount.textContent=String(rounds.reduce((n,r)=>n+['normandy','infinity','exchange'].filter(k=>r[k]?.state==='done'&&r[k]?.text).length,0));
 const sig=JSON.stringify(rounds);if(sig===prior)return;prior=sig;
 const target=el('rounds');target.replaceChildren();
 if(!rounds.length)append(target,'p','Nenhuma pergunta enviada.');
 for(const round of rounds){
   const card=append(target,'article');append(card,'small',new Date(round.at).toLocaleString('pt-BR'));
   if(round.text)append(card,'p',round.text,'question');
   if(round.mime){const i=append(card,'img');i.alt='Imagem enviada pelo Léo';i.loading='lazy';i.src='/api/sala/'+encodeURIComponent(round.id)+'/imagem';}
   const responses=append(card,'div',null,'responses');
   for(const [key,name] of [['normandy','Normandy'],['infinity','Infinity']]){
    const one=append(responses,'section',null,key);
    append(one,'strong',name);append(one,'p',round[key]?.text||label[round[key]?.state]||'Sem resposta.');
   }
   if(round.exchange){const x=round.exchange;const one=append(card,'section',null,'normandy');
    append(one,'strong','Normandy · réplica à Infinity');
    append(one,'p',x.state==='done'?x.text:x.state==='working'?'Lendo as falas da sala…':x.state==='interrupted'?'Réplica interrompida.':'A réplica não foi entregue.');
   }
 }
 }catch{if(!prior)el('rounds').textContent='Não consegui consultar as rodadas.';}
}
function attach(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(send.disabled)return;const text=el('prompt').value.trim(),file=el('image').files[0];
 if(!text&&!file){feedback.textContent='Escreve uma pergunta ou anexa uma imagem.';return;}
 if(file&&file.size>3*1024*1024){feedback.textContent='A imagem precisa ter até 3 MB.';return;}
 send.disabled=true;feedback.textContent='Registrando pergunta…';
 try{
 const r=await fetch('/api/sala',{method:'POST',headers:{'Content-Type':'application/json','x-monitoramento-room':'1'},body:JSON.stringify({text,image:file?await attach(file):null})});
 const x=await r.json();if(!r.ok)throw Error(x.message||'Não consegui enviar.');
 form.reset();feedback.textContent='Pergunta registrada. A Normandy recebe pelo OpenCode.';await refresh();
 }catch(e){feedback.textContent=e.message||'Falha ao enviar.';}finally{send.disabled=false;}
});
el('connect-bell').onclick=async()=>{
 const btn=el('connect-bell');btn.disabled=true;
 try{const r=await fetch('/api/sala/campainha',{method:'POST',headers:{'x-monitoramento-room':'1'}});const x=await r.json();el('bell-status').textContent=x.message||'Não consegui abrir a autorização.';}catch{el('bell-status').textContent='Não consegui abrir a autorização.';}
 setTimeout(()=>{btn.disabled=false;},3000);
};
refresh();setInterval(refresh,2200);

const saved=el('saved-rounds'), searchButton=el('memory-search'), more=el('memory-more');
let memoryBefore=null,memoryQuery='',memoryBusy=false;
async function showMemory(reset){
 if(memoryBusy)return;
 memoryBusy=true;searchButton.disabled=more.disabled=true;
 try{
  if(reset){memoryQuery=el('memory-query').value.trim();memoryBefore=null;saved.replaceChildren();}
  const p=new URLSearchParams({q:memoryQuery});
  if(memoryBefore)p.set('before',String(memoryBefore));
  const r=await fetch('/api/sala/memoria?'+p,{cache:'no-store'});
  if(!r.ok)throw Error();
  const {items,nextBefore}=await r.json();
  if(!items.length&&reset)append(saved,'p','Nenhuma rodada encontrada.');
  for(const row of items){
   const card=append(saved,'article');append(card,'small',new Date(row.at).toLocaleString('pt-BR'));
   for(const [key,name,cls] of [['leo','Léo','question'],['normandy','Normandy','normandy'],['infinity','Infinity','infinity'],['replicaNormandy','Normandy · réplica','normandy']]){
    if(row[key]){const part=append(card,'section',null,cls);append(part,'strong',name);append(part,'p',row[key]);}
   }
   if(row.hasImage){const link=append(card,'a','Abrir imagem original');link.href='/api/sala/'+encodeURIComponent(row.id)+'/imagem';link.target='_blank';link.rel='noopener';}
  }
  memoryBefore=nextBefore; more.hidden=!nextBefore;
 }catch{append(saved,'p','Não consegui abrir a memória da Sala.');}
 finally{memoryBusy=false;searchButton.disabled=more.disabled=false;}
}
searchButton.addEventListener('click',()=>void showMemory(true));
more.addEventListener('click',()=>void showMemory(false));
el('memory-query').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void showMemory(true);}});
el('room-memory').addEventListener('toggle',()=>{if(el('room-memory').open&&!saved.children.length)void showMemory(true);});
const contextBrief=el('call-brief'),contextGeneral=el('call-general'),contextText=el('call-context-text');
let deliveryRevision='',deliveryMode=''; const contextFeedback=el('call-context-feedback'),contextPreview=el('call-context-preview'),contextCopy=el('call-context-copy');
let contextRequest=0;
async function showCallContext(mode){
 const request=++contextRequest;
 contextPreview.hidden=true;contextText.value='';contextFeedback.textContent='Preparando prévia local...';
 contextBrief.setAttribute('aria-pressed',String(mode==='resumo'));
 contextGeneral.setAttribute('aria-pressed',String(mode==='geral'));
 try{
  const r=await fetch('/api/sala/contexto?modo='+encodeURIComponent(mode),{cache:'no-store'});
  if(!r.ok)throw Error();
  const data=await r.json();
  if(data.mode!==mode||typeof data.text!=='string')throw Error();
  if(contextRequest!==request)return;
  contextText.value=data.text;
  const images=el('call-context-images');images.replaceChildren();
  for(const item of data.attachments||[]){
   if(typeof item.href!=='string'||!/^\/api\/sala\/[a-f0-9-]{36}\/imagem$/.test(item.href))continue;
   const line=append(images,'p');
   const thumb=append(line,'img');
   thumb.src=item.href;thumb.alt='Imagem que acompanha este contexto';
   thumb.loading='lazy';thumb.width=240;
   const link=append(line,'a','Abrir imagem original · '+new Date(item.at).toLocaleString('pt-BR'));
   link.href=item.href;link.target='_blank';link.rel='noopener';
  }
  deliveryRevision=data.revision;deliveryMode=mode;contextPreview.hidden=false;
  contextFeedback.textContent=mode==='resumo'?'Prévia curta pronta.':'Prévia com as últimas rodadas pronta.';
 }catch{
  if(contextRequest===request)contextFeedback.textContent='Não consegui preparar o contexto agora.';
 }
}
contextBrief.onclick=()=>void showCallContext('resumo');
contextGeneral.onclick=()=>void showCallContext('geral');
contextCopy.onclick=async()=>{
 if(contextPreview.hidden||!contextText.value)return;
 try{
  await navigator.clipboard.writeText(contextText.value);
  contextFeedback.textContent='Copiado. Cola na conversa privada com a Infinity antes de ligar.';
 }catch{
  contextText.focus();contextText.select();
  contextFeedback.textContent='A prévia está selecionada. Usa Ctrl+C para copiar e cola na conversa privada.';
 }
};
const contextSend=el('call-context-send');
let contextSending=false;
contextSend.onclick=async()=>{
 if(contextSending||contextPreview.hidden||!deliveryRevision)return;
 contextSending=true;contextSend.disabled=true;
 const request=contextRequest;
 const status=s=>{if(request===contextRequest)contextFeedback.textContent=s;};
 try{
  status('Colocando o aviso na fila...');
  const url='/api/sala/contexto/envio';
  const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-monitoramento-room':'1'},body:JSON.stringify({mode:deliveryMode,revision:deliveryRevision})});
  const out=await r.json();
  if(!r.ok)throw Error(out.message||'Não consegui enfileirar.');
  status('Aviso na fila. Ainda não recebido.');
  for(let i=0;i<30;i++){
   await new Promise(resolve=>setTimeout(resolve,2000));
   const check=await fetch(url+'?id='+encodeURIComponent(out.id),{cache:'no-store'});
   if(!check.ok)continue;
   const x=await check.json();
   if(x.state==='received'){status('Recebido pela Infinity.');return;}
   if(x.state==='sent')status('Aviso enviado. Aguardando a Infinity receber.');
   if(['failed','uncertain'].includes(x.state)){status('Entrega não confirmada. Tu ainda pode usar Copiar.');return;}
  }
  status('Ainda sem confirmação de recebimento. Não foi necessário copiar.');
 }catch(e){status(e.message||'Não consegui avisar a Infinity.');}
 finally{contextSending=false;contextSend.disabled=false;}
};
