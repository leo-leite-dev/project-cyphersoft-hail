
'use strict';

type Author = 'leo' | 'normandy' | 'infinity';
type Assistant = Exclude<Author,'leo'>;
type ReplyState = 'done' | 'working' | 'failed' | 'interrupted' | 'not_connected' | 'queued' | 'sent' | 'limit';
type Reply = { state: ReplyState; text?: string; finishedAt?: number };
type RoomRound = { id: string; at: number; text: string; mime?: string | null; normandy?: Reply; infinity?: Reply; exchange?: Reply | null };
type Quota = { remaining: number; limit: number; nextAt?: number; connected: boolean; connection?: string };
type RoomResponse = { rounds: RoomRound[]; quota?: Quota };
type MemoryRow = { id: string; at:number; leo?: string; normandy?: string; infinity?: string; replicaNormandy?: string; hasImage?: boolean };
type MemoryResponse = { items: MemoryRow[]; nextBefore: number | null };
type ContextMode = 'resumo'|'geral';
type ContextResponse = { mode: ContextMode; text: string; revision: string; attachments?: {href:string;at:number}[] };
type Fields = {
 'prompt': HTMLTextAreaElement; 'call-context-text': HTMLTextAreaElement; 'image': HTMLInputElement;
 'chat-photo': HTMLInputElement; 'chat-search': HTMLInputElement; 'memory-query': HTMLInputElement;
 'memory-search': HTMLButtonElement; 'memory-more': HTMLButtonElement; 'context-send': HTMLButtonElement;
 'connect-bell': HTMLButtonElement; 'call-context-send': HTMLButtonElement;
 'room-call-context': HTMLDetailsElement; 'attachment-preview': HTMLCanvasElement;
};
type Control<K extends string> = K extends keyof Fields ? Fields[K] : HTMLElement;
function el<K extends string>(id: K): Control<K> {
 const e=document.getElementById(id);
 if(!e)throw new Error('Missing room control: '+id);
 return e as Control<K>;
}
function must<T>(e: T|null): T {
 if(!e)throw new Error('Missing room element');
 return e;
}

const feedback=el('feedback'),form=must(document.querySelector('form')),send=must(form.querySelector<HTMLButtonElement>('[type=submit]'));
let pendingImage: File|null=null;
const label: Partial<Record<ReplyState,string>>={working:'Consultando Normandy…',failed:'A Normandy não conseguiu responder.',interrupted:'Rodada interrompida. Envia de novo se quiser repetir.',not_connected:'Campainha não conectada.',queued:'Aviso em fila.',sent:'Aviso enviado. Aguardando a Infinity.',limit:'Limite da última hora. Esta rodada só seguiu pra Normandy.'};
let prior='';
function append<K extends keyof HTMLElementTagNameMap>(parent: ParentNode,tag: K,text?: string|null,cls?: string): HTMLElementTagNameMap[K]{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;parent.append(e);return e;}

const sender={leo:['L\u00e9o','L'],normandy:['Normandy','N'],infinity:['Infinity','\u221e']};

const photoStorage='hail.sala.leo.avatar.v1';
function paintLeo(target: Element){
 let url: string|null=null;try{url=localStorage.getItem(photoStorage);}catch{}
 if(!url||!url.startsWith('data:image/png;base64,'))return;
 const c=document.createElement('canvas');c.width=c.height=96;c.setAttribute('aria-hidden','true');
 const bytes=Uint8Array.from(atob(url.split(',')[1]),x=>x.charCodeAt(0));
 createImageBitmap(new Blob([bytes],{type:'image/png'})).then(b=>{c.getContext('2d')?.drawImage(b,0,0,96,96);b.close();target.replaceChildren(c);}).catch(()=>{});
}
const photoInput=el('chat-photo'),photoButton=el('pick-chat-photo'),photoFeedback=el('photo-feedback');
photoButton.onclick=()=>photoInput.click();
photoInput.onchange=async()=>{
 const file=photoInput.files?.[0];
 if(!file)return;
 try{
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error();
  const b=await createImageBitmap(file),c=document.createElement('canvas'),d=Math.min(b.width,b.height);
  c.width=c.height=96;c.getContext('2d')?.drawImage(b,(b.width-d)/2,(b.height-d)/2,d,d,0,0,96,96);b.close();
  localStorage.setItem(photoStorage,c.toDataURL('image/png'));
  paintLeo(el('profile-avatar'));
  for(const a of document.querySelectorAll('.chat-line.leo .chat-avatar'))paintLeo(a);
  photoFeedback.textContent='Foto salva neste navegador.';
 }catch{photoFeedback.textContent='Escolhe uma imagem PNG, JPEG ou WebP de at\u00e9 12 MB.';}
 finally{photoInput.value='';}
};
paintLeo(el('profile-avatar'));
function marks(target: HTMLElement,rounds: RoomRound[]){
 const list=document.createDocumentFragment();
 if(!rounds.length)append(list,'p','Ainda n\u00e3o tem mensagens.','chat-status');
 function bubble(who: Author,text: string,{image,at,reply}: {image?: string|null;at?: number;reply?: boolean}={}){
  const [name,initial]=sender[who],row=append(list,'article',null,'chat-line '+who);
  const avatar=append(row,'span',initial,'chat-avatar');avatar.setAttribute('aria-hidden','true');
  if(who!=='leo')avatar.classList.add('room-portrait',who);else paintLeo(avatar);
  const box=append(row,'div',null,'chat-bubble'),head=append(box,'header',null,'chat-meta');
  const author=append(head,'strong',name);
  if(who!=='leo'){
   const emblem=append(author,'span',who==='normandy'?'\u2726':'\u221e','agent-emblem '+who);
   emblem.title=who==='normandy'?'Rosa dos ventos':'Infinito';
  }
  if(reply)append(head,'span','em resposta \u00e0 Infinity','chat-reply');
  if(at&&Number.isFinite(+new Date(at))){
   const date=new Date(at);
   const time=append(head,'time',date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}));
   time.dateTime=date.toISOString();time.title=date.toLocaleString('pt-BR');
  }
  if(who!=='leo'){
   const neon=append(box,'span',who==='normandy'?'\u2726':'\u221e','bubble-emblem');
   neon.setAttribute('aria-hidden','true');
  }
  if(text)append(box,'p',text,'chat-text');
  if(image){const src='/api/sala/'+encodeURIComponent(image)+'/imagem';const link=append(box,'a',null,'chat-image');
   link.href=src;link.target='_blank';link.rel='noopener';
   const i=append(link,'img');i.alt='Imagem enviada pelo L\u00e9o';i.loading='lazy';i.src=src;
  }
 }
 const sorted=[...rounds].sort((a,b)=>a.at-b.at);
 let day='';
 for(const r of sorted){
  const nextDay=new Date(r.at).toLocaleDateString('pt-BR');
  if(nextDay!==day){append(list,'p',nextDay,'chat-day');day=nextDay;}
  bubble('leo',r.text,{image:r.mime?r.id:null,at:r.at});
  for(const k of ['normandy','infinity'] as const){ const response=r[k]; if(response?.state==='done'&&response.text)bubble(k,response.text,{at:response.finishedAt}); }
  const x=r.exchange;
  if(x?.state==='done'&&x.text)bubble('normandy',x.text,{reply:true,at:x.finishedAt});
  const flags=(['normandy','infinity'] as const).flatMap(k=>{const state=r[k]?.state;const flag=state?label[state]:undefined;return flag?[flag]:[];});
  if(x?.state==='working')flags.push('Normandy est\u00e1 lendo as falas.');
  if(x?.state==='interrupted'||x?.state==='failed')flags.push('A r\u00e9plica da Normandy n\u00e3o chegou.');
  if(flags.length)append(list,'p',flags.join(' '),'chat-status');
 }
 target.replaceChildren(list);
}

async function refresh(){
 if(document.hidden)return;
 try{const r=await fetch('/api/sala',{cache:'no-store'});if(!r.ok)throw Error();const {rounds,quota}=await r.json() as RoomResponse;if(quota){el('quota').textContent=quota.remaining+' de '+quota.limit+' avisos disponíveis na última hora';el('bell-status').textContent=quota.connected?'Campainha conectada.'+(!quota.remaining&&quota.nextAt?' Próximo aviso disponível às '+new Date(quota.nextAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'.':''):'Campainha da sala ainda não conectada.';}
 if(quota){el('connect-bell').hidden=quota.connected;el('connect-bell').disabled=quota.connection==='authorizing';if(quota.connection==='authorizing')el('bell-status').textContent='Aguardando autorização do Google.';}

 const roundsCount=el('room-round-count'),repliesCount=el('room-reply-count');
 if(roundsCount)roundsCount.textContent=String(rounds.length);
 if(repliesCount)repliesCount.textContent=String(rounds.reduce((n,r)=>n+(['normandy','infinity','exchange'] as const).filter(k=>r[k]?.state==='done'&&r[k]?.text).length,0));
 const sig=JSON.stringify(rounds);if(sig===prior)return;prior=sig;
 const target=el('rounds'),scroll=target.scrollTop,atEnd=!target.children.length||target.scrollHeight-target.clientHeight-scroll<40;
 marks(target,rounds);
 if(atEnd)target.scrollTop=target.scrollHeight;else target.scrollTop=scroll;
 }catch{if(!prior)el('rounds').textContent='Não consegui abrir o chat.';}
}
function attach(file: File): Promise<string>{return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('Invalid image'));reader.onerror=reject;reader.readAsDataURL(file);});}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(send.disabled)return;const text=el('prompt').value.trim(),file=pendingImage;
 if(!text&&!file){feedback.textContent='Escreve uma pergunta ou anexa uma imagem.';return;}
 if(file&&file.size>3*1024*1024){feedback.textContent='A imagem precisa ter até 3 MB.';return;}
 send.disabled=true;feedback.textContent='Registrando pergunta…';
 try{
 const r=await fetch('/api/sala',{method:'POST',headers:{'Content-Type':'application/json','x-monitoramento-room':'1'},body:JSON.stringify({text,image:file?await attach(file):null})});
 const x=await r.json();if(!r.ok)throw Error(x.message||'Não consegui enviar.');
 form.reset();stageImage(null);feedback.textContent='Mensagem enviada.';await refresh();
 }catch(e){feedback.textContent=(e instanceof Error?e.message:'')||'Falha ao enviar.';}finally{send.disabled=false;}
});
el('connect-bell').onclick=async()=>{
 const btn=el('connect-bell');btn.disabled=true;
 try{const r=await fetch('/api/sala/campainha',{method:'POST',headers:{'x-monitoramento-room':'1'}});const x=await r.json();el('bell-status').textContent=x.message||'Não consegui abrir a autorização.';}catch{el('bell-status').textContent='Não consegui abrir a autorização.';}
 setTimeout(()=>{btn.disabled=false;},3000);
};
refresh();setInterval(refresh,2200);

const saved=el('saved-rounds'), searchButton=el('memory-search'), more=el('memory-more');
let memoryBefore: number|null=null,memoryQuery='',memoryBusy=false;
async function showMemory(reset: boolean){
 if(memoryBusy)return;
 memoryBusy=true;searchButton.disabled=more.disabled=true;
 try{
  if(reset){memoryQuery=el('memory-query').value.trim();memoryBefore=null;saved.replaceChildren();}
  const p=new URLSearchParams({q:memoryQuery});
  if(memoryBefore)p.set('before',String(memoryBefore));
  const r=await fetch('/api/sala/memoria?'+p,{cache:'no-store'});
  if(!r.ok)throw Error();
  const {items,nextBefore}=await r.json() as MemoryResponse;
  if(!items.length&&reset)append(saved,'p','Nenhuma rodada encontrada.');
  for(const row of items){
   const card=append(saved,'article');append(card,'small',new Date(row.at).toLocaleString('pt-BR'));
   for(const [key,name,cls] of [['leo','Léo','question'],['normandy','Normandy','normandy'],['infinity','Infinity','infinity'],['replicaNormandy','Normandy · réplica','normandy']] as const){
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

const contextBrief=el('call-brief'),contextGeneral=el('call-general'),contextText=el('call-context-text');
let deliveryRevision='',deliveryMode=''; const contextFeedback=el('call-context-feedback'),contextPreview=el('call-context-preview'),contextCopy=el('call-context-copy');
let contextRequest=0;
async function showCallContext(mode: ContextMode){
 const request=++contextRequest;
 contextPreview.hidden=true;contextText.value='';contextFeedback.textContent='Preparando prévia local...';
 contextBrief.setAttribute('aria-pressed',String(mode==='resumo'));
 contextGeneral.setAttribute('aria-pressed',String(mode==='geral'));
 try{
  const r=await fetch('/api/sala/contexto?modo='+encodeURIComponent(mode),{cache:'no-store'});
  if(!r.ok)throw Error();
  const data=await r.json() as ContextResponse;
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
 const status=(s: string)=>{if(request===contextRequest)contextFeedback.textContent=s;};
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
 }catch(e){status((e instanceof Error?e.message:'')||'Não consegui avisar a Infinity.');}
 finally{contextSending=false;contextSend.disabled=false;}
};


function switchRoom(showMemoryPane: boolean){
 el('room-chat-view').hidden=showMemoryPane;el('room-memory').hidden=!showMemoryPane;
 const area=el('room-conversa');area.dataset.view=showMemoryPane?'memory':'chat';
 if(showMemoryPane)el('room-call-context').open=false;
 for(const link of document.querySelectorAll<HTMLAnchorElement>('.room-left a[href="#room-memory"],.room-left a[href="#room-conversa"]')){
  if((link.hash==='#room-memory')===showMemoryPane)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');
 }
}
function openMemory(focus: boolean,query?: string){
 switchRoom(true);
 if(typeof query==='string'){
  el('memory-query').value=query;
  if(memoryBusy){const retry=()=>{if(memoryBusy)setTimeout(retry,120);else if(!el('room-memory').hidden)void showMemory(true);};retry();}
  else void showMemory(true);
 }else if(!saved.children.length&&!memoryBusy)void showMemory(true);
 if(focus)el('memory-query').focus({preventScroll:true});
}
function openUtility(id: string,focus?: string){
 if(id==='room-memory'){openMemory(Boolean(focus));return;}
 switchRoom(false);
 el('room-call-context').open=id==='room-call-context';
 if(focus)el(focus)?.focus({preventScroll:true});
}
for(const l of document.querySelectorAll<HTMLAnchorElement>('.room-left a[href="#room-memory"],.room-left a[href="#room-call-context"],.room-left a[href="#room-conversa"]'))
 l.onclick=e=>{e.preventDefault();openUtility(l.hash.slice(1));};
el('back-room-chat').onclick=()=>openUtility('room-conversa','prompt');
el('open-room-context').onclick=()=>openUtility('room-call-context');
el('room-history-jump').onclick=()=>openMemory(true);
el('jump-activity').onclick=()=>el('room-activity').focus();
el('jump-participants').onclick=()=>el('room-participants').focus();
function headerSearch(){openMemory(true,el('chat-search').value);}
el('chat-search-go').onclick=headerSearch;
el('chat-search').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();headerSearch();}};

const chooseImage=el('image'),attachmentBox=el('composer-attachment'),thumb=el('attachment-preview');
const allowedImage=(f: File)=>/^image\/(png|jpeg)$/.test(f?.type||'');
function stageImage(file: File|null,displayName?: string){
 const g=must(thumb.getContext('2d'));
 g.clearRect(0,0,thumb.width,thumb.height);
 pendingImage=file;
 if(!file){attachmentBox.hidden=true;return;}
 const label=displayName||file.name||'Imagem anexada';
 el('attach-filename').textContent=label;attachmentBox.title=label;
 attachmentBox.hidden=false;
 createImageBitmap(file).then(b=>{
  if(pendingImage===file){
   const k=Math.max(thumb.width/b.width,thumb.height/b.height),w=b.width*k,h=b.height*k;
   g.drawImage(b,(thumb.width-w)/2,(thumb.height-h)/2,w,h);
  }
  b.close();
 }).catch(()=>{});
}
function acceptImage(file: File,name?: string){
 if(!allowedImage(file)){feedback.textContent='Escolhe uma imagem PNG ou JPEG.';return;}
 if(file.size>3*1024*1024){feedback.textContent='A imagem precisa ter at\u00e9 3 MB.';return;}
 stageImage(file,name);feedback.textContent='';
}
el('chat-plus').onclick=()=>chooseImage.click();
chooseImage.onchange=()=>{const file=chooseImage.files?.[0];if(file)acceptImage(file);chooseImage.value='';};
el('remove-composer-attachment').onclick=()=>{stageImage(null);el('prompt').focus();};
form.addEventListener('paste',e=>{
 const clip=e.clipboardData;
 const file=[...(clip?.files||[])].find(f=>f.type.startsWith('image/'))||[...(clip?.items||[])].find(x=>x.kind==='file'&&x.type.startsWith('image/'))?.getAsFile();
 if(file){e.preventDefault();acceptImage(file,'Print colado');}
});
const menu=el('chat-emojis'),emojiButton=el('chat-emoji');
emojiButton.onclick=()=>{menu.hidden=!menu.hidden;emojiButton.setAttribute('aria-expanded',String(!menu.hidden));};
for(const e of menu.querySelectorAll('button'))e.onclick=()=>{
 const p=el('prompt');p.setRangeText(e.textContent,p.selectionStart,p.selectionEnd,'end');menu.hidden=true;emojiButton.setAttribute('aria-expanded','false');p.focus();
};


const resizeGrip=el('compose-resize'),messageInput=el('prompt');
const growTo=(h: number)=>{messageInput.style.height=Math.min(160,Math.max(34,h))+'px';};
let drag: {id:number;y:number;height:number}|null=null;
resizeGrip.addEventListener('pointerdown',e=>{
 if(e.button!==0)return;
 drag={id:e.pointerId,y:e.clientY,height:messageInput.getBoundingClientRect().height};
 resizeGrip.setPointerCapture(e.pointerId);e.preventDefault();
});
resizeGrip.addEventListener('pointermove',e=>{
 if(drag?.id!==e.pointerId)return;
 growTo(drag.height+drag.y-e.clientY);
});
const stopResize=(e: PointerEvent)=>{if(drag?.id===e.pointerId)drag=null;};
for(const event of ['pointerup','pointercancel','lostpointercapture'] as const)resizeGrip.addEventListener(event,stopResize);
resizeGrip.addEventListener('dblclick',()=>growTo(34));
resizeGrip.addEventListener('keydown',e=>{
 if(e.key==='ArrowUp'){e.preventDefault();growTo(messageInput.getBoundingClientRect().height+12);}
 else if(e.key==='Escape'){e.preventDefault();growTo(34);}
});
