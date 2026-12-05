'use strict';
type DashboardDom={"archived-projects":HTMLButtonElement;"layout-files":HTMLButtonElement;"project-prev":HTMLButtonElement;"project-next":HTMLButtonElement;"sound":HTMLButtonElement;"project-picker":HTMLSelectElement;"project-3d-empty":HTMLDialogElement;"axel-3d-dialog":HTMLDialogElement;"axel-3d-close":HTMLButtonElement;"axel-3d-play":HTMLButtonElement;"axel-3d-reset":HTMLButtonElement;"axel-3d-speed":HTMLInputElement;"axel-3d-body":HTMLInputElement;"archive-confirm":HTMLDialogElement;"archive-dialog":HTMLDialogElement;"archive-close":HTMLButtonElement;"add-project-dialog":HTMLDialogElement;"add-project-close":HTMLButtonElement;"add-project-form":DashboardProjectForm;"project-change-mode":HTMLSelectElement;"project-directory":HTMLInputElement;"pick-project-folder":HTMLButtonElement;"references-dialog":HTMLDialogElement;"references-close":HTMLButtonElement;"references-form":HTMLFormElement;};
type DashboardNode<K extends string>=K extends keyof DashboardDom?DashboardDom[K]:HTMLElement;
const el=<K extends string>(id:K)=>document.getElementById(id) as DashboardNode<K>;
const fmt=n=>new Intl.DateTimeFormat('pt-BR',{timeStyle:'medium'}).format(n);
let context,sound=false,previous='',first=true,lastError=false;
const seen=new Map();
const labels={busy:'Normandy trabalhando',idle:'Ociosa',offline:'Sem sinal',waiting:'Aguardando',unlinked:'Sem sessão vinculada'};
const kinds={start:'Início',step:'Passo',done:'Concluído',pause:'Pausado',fail:'Falhou'};
el('sound').addEventListener('click',async()=>{
  if(!sound){context??=new AudioContext();await context.resume();}
  sound=!sound;
  el('sound').textContent=sound?'Desativar som':'Ativar som';
  el('sound').setAttribute('aria-pressed',String(sound));
});
function beep(){if(!sound||context?.state!=='running')return;const osc=context.createOscillator();const vol=context.createGain();osc.frequency.value=660;vol.gain.value=.07;osc.connect(vol).connect(context.destination);osc.start();osc.stop(context.currentTime+.20);}
function add<K extends keyof HTMLElementTagNameMap>(parent: Node,tag: K,value=''){const x=document.createElement(tag);x.textContent=value;parent.appendChild(x);return x;}
function eventList(box,entries,projectKey,includeProof=true){
  const list=add(box,'ol');
  for(const e of entries){
    const li=add(list,'li'); li.className=e.kind;
    add(li,'time',fmt(e.at)).dateTime=new Date(e.at).toISOString();
    const description=add(li,'div');
    add(description,'strong',kinds[e.kind]||'Atualização');
    add(description,'span',e.message).title=e.message;
    if(includeProof&&e.kind==='done'&&e.proof&&projectKey)resultLink(description,projectKey,e.proof);
  }
}
function resultLink(target,key,proof){
  const link=add(target,'a','Ver print do resultado');
  link.className='result-proof-link';
  link.href='/api/result-proof/'+encodeURIComponent(key)+'/'+encodeURIComponent(proof);
  link.target='_blank';link.rel='noopener';
  return link;
}
const openHistories=new Set(),historyScroll=new Map(),historyCache=new Map();
function historyPanel(box,head,project,current){
  const count=project.infinityHistoryCount||0;
  const toggle=add(head,'button','Histórico ('+count+')');
  toggle.type='button';toggle.className='round-history';
  const area=add(box,'div');area.className='inline-history';
  area.id='infinity-history-'+project.key;
  area.setAttribute('role','region');area.setAttribute('aria-label','Histórico da Infinity');
  area.tabIndex=0;toggle.setAttribute('aria-controls',area.id);
  area.addEventListener('scroll',()=>{if(area.isConnected&&!area.hidden)historyScroll.set(project.key,area.scrollTop);});
  let ticket=0;
  function paint(rounds){
    if(area.hidden)return;
    area.replaceChildren();
    if(current.length){
      const group=add(area,'section');group.className='past-round';
      add(group,'h4','Rodada atual · detalhes');
      eventList(group,current,project.key);
    }
    for(const round of [...rounds].reverse()){
      const group=add(area,'section');group.className='past-round';
      const date=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(round[0].at);
      add(group,'h4',date+' · '+(round[0].kind==='start'?round[0].message:'Registro anterior'));
      eventList(group,round,project.key);
    }
    if(!rounds.length)add(area,'p','Nenhuma rodada anterior.');
    requestAnimationFrame(()=>{if(!area.hidden&&area.isConnected)area.scrollTop=historyScroll.get(project.key)||0;});
  }
  async function setOpen(open){
    const version=++ticket;
    toggle.setAttribute('aria-expanded',String(open));
    area.hidden=!open;box.classList.toggle('history-expanded',open);
    if(!open)return;
    const cached=historyCache.get(project.key);
    if(cached?.length===count){paint(cached);return;}
    if(!count){paint([]);return;}
    area.textContent='Carregando histórico…';
    try{
      const res=await fetch('/api/infinity-history/'+encodeURIComponent(project.key));
      if(!res.ok)throw Error('history unavailable');
      const {rounds}=await res.json();
      historyCache.set(project.key,rounds);
      if(version===ticket&&area.isConnected)paint(rounds);
    }catch{
      if(version!==ticket||area.hidden||!area.isConnected)return;
      area.textContent='Não foi possível carregar o histórico. ';
      const retry=add(area,'button','Tentar de novo');retry.type='button';retry.onclick=()=>setOpen(true);
    }
  }
  toggle.onclick=()=>{
    const open=area.hidden;
    if(open){
      openHistories.add(project.key);
    }else{
      openHistories.delete(project.key);
    }
    void setOpen(open);
  };
  void setOpen(openHistories.has(project.key));
}
function summaryRows(entries){
  if(entries.length<=3)return entries;
  const start=entries[0].kind==='start'?entries[0]:null;
  const last=entries.at(-1);
  const step=entries.slice(0,-1).findLast(e=>e.kind==='step');
  return [...new Set([start,step,last].filter(Boolean))];
}

function timeline(parent,name,entries,project?){
  const box=add(parent,'section');box.className='timeline '+name.toLowerCase();
  const title='Etapas da '+name;
  box.setAttribute('aria-label',title);
  const head=name==='Infinity'?add(box,'header'):box;
  if(name==='Infinity')head.className='infinity-head';
  add(head,'h3',title);
  if(!Array.isArray(entries)||!entries.length)add(box,'p','Nenhuma etapa registrada.');
  else eventList(box,name==='Infinity'?summaryRows(entries):[...entries].reverse(),name==='Infinity'?project.key:null,false);
  if(name==='Infinity'){
    const proof=entries?.findLast(e=>e.kind==='done'&&e.proof)?.proof;
    if(proof)resultLink(box,project.key,proof);
    historyPanel(box,head,project,entries||[]);
  }
}
function updateProjectPicker(projects) {
  const picker=el('project-picker');
  const current=picker.value;
  const names=projects.map(p=>({key:p.key,label:[p.displayName||p.name,p.scope].filter(Boolean).join(" · ")}));
  names.push({key:addKey,label:'＋ Adicionar projeto'});
  if(JSON.stringify([...picker.options].map(o=>({key:o.value,label:o.textContent})))!==JSON.stringify(names)){
    picker.replaceChildren(...names.map(({label,key})=>new Option(label,key)));
    if(names.some(item=>item.key===current)) picker.value=current;
  }
}
const addKey='__add__',perPage=6;
let page=0,lastProjects=[];
function chooseProject(){
  const key=el('project-picker').value;
  const cards=[...el('projects').children] as HTMLElement[],total=Math.max(1,Math.ceil(cards.length/perPage));
  page=Math.max(0,Math.min(page,total-1));
  el('project-pages').hidden=total<2;
  el('project-prev').disabled=page===0;
  el('project-next').disabled=page>=total-1;
  el('project-page-number').textContent=(page+1)+' / '+total;
  cards.forEach((card,i)=>{
    card.dataset.selected=String(card.dataset.project===key);
    card.classList.toggle('other-page',Math.floor(i/perPage)!==page);
  });
}
el('project-picker').addEventListener('change',chooseProject);
el('project-prev').onclick=()=>{page--;chooseProject();};
el('project-next').onclick=()=>{page++;chooseProject();};
const projectDialog=el('add-project-dialog'),projectForm=el('add-project-form'),projectMessage=el('add-project-status');
const folderButton=el('pick-project-folder'),folderResult=el('project-folder-result');
const changeOptions=el('project-change-options'),changeMode=el('project-change-mode'),changeHelp=el('project-change-help');
let projectChange=null;

folderButton.onclick=async()=>{
  if(folderButton.disabled)return;
  folderButton.disabled=true;projectMessage.textContent='Seleciona a pasta na janela do Windows.';
  try{
    const result=await fetch('/api/projects/pick',{method:'POST',headers:{'X-Monitoramento-Picker':'1'}});
    const info=await result.json();
    if(!result.ok)throw Error(info.error||'Não foi possível abrir o seletor.');
    projectMessage.textContent='';
    if(info.cancelled||!projectDialog.open)return;
    projectForm.elements.dir.value=info.dir;
    projectForm.elements.name.placeholder=info.displayName;
    const git=info.git;
    const badge=git?.kind==='worktree'?'Worktree: '+(info.scope||git.branch||'HEAD destacado'):
      git?.kind==='main'?'main':git?.branch?'Branch: '+git.branch:'Sem Git confirmado';
    folderResult.textContent=[info.displayName,badge,info.alreadyAdded?'Já consta no painel.':''].filter(Boolean).join(' · ');
    folderResult.hidden=false;
  }catch(e){projectMessage.textContent=e.message||'Não foi possível selecionar.';}
  finally{folderButton.disabled=false;}
};
projectForm.elements.dir.addEventListener('input',()=>{folderResult.hidden=true;projectForm.elements.name.placeholder='Detectado pela pasta e pelo Git';});
function fillChangeForm(){
  if(!projectChange)return;
  const {p,original}=projectChange, correcting=changeMode.value==='correct';
  const name=[p.displayName||p.name,p.scope].filter(Boolean).join(' · ');
  changeHelp.textContent=correcting?'O histórico e as referências ficam neste mesmo card.':'O card de '+name+' vai para Arquivados, sem apagar os dados.';
  for(const key of ['name','dir','session'])projectForm.elements[key].value=correcting?(original[key]??''):'';
  folderResult.hidden=true;projectMessage.textContent='';
}
changeMode.onchange=fillChangeForm;
async function openProjectForm(p=null){
  if(projectDialog.open)return;
  projectForm.reset();projectMessage.textContent='';folderResult.hidden=true;projectChange=null;
  projectForm.elements.name.placeholder='Detectado pela pasta e pelo Git';
  el('add-project-title').textContent=p?'Trocar projeto':'Adicionar projeto';
  projectForm.querySelector<HTMLButtonElement>('button[type=submit]').textContent=p?'Salvar troca':'Adicionar projeto';
  changeOptions.hidden=!p;
  projectDialog.showModal();
  const submit=projectForm.querySelector<HTMLButtonElement>('button[type=submit]');
  if(p){
    const requestMark={p,original:{}};projectChange=requestMark;submit.disabled=true;
    try{
      const res=await fetch('/api/projects/'+encodeURIComponent(p.key)+'/binding');
      if(!res.ok)throw Error('Não consegui carregar o vínculo atual.');
      const orig=await res.json();
      if(projectChange!==requestMark||!projectDialog.open)return;
      projectChange.original=orig;fillChangeForm();submit.disabled=false;
    }catch(e){if(projectChange===requestMark)projectMessage.textContent=e.message;}
  }else submit.disabled=false;
  if(projectDialog.open)folderButton.focus();
}
el('add-project-close').onclick=()=>projectDialog.close();
projectForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const submit=projectForm.querySelector<HTMLButtonElement>('button[type=submit]');
  if(submit.disabled)return;
  submit.disabled=true;projectMessage.textContent='Salvando...';
  try{
    const data=Object.fromEntries(new FormData(projectForm));
    const endpoint=projectChange?'/api/projects/'+encodeURIComponent(projectChange.p.key)+'/binding':'/api/projects';
    const result=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const body=await result.json();
    if(!result.ok)throw Error(body.error||'Não foi possível adicionar.');
    projectDialog.close();
    const status=await fetch('/api/status');
    if(status.ok){
      render(await status.json());
      const i=lastProjects.findIndex(p=>p.key===body.key);
      if(i>=0){page=Math.floor(i/perPage);el('project-picker').value=body.key;chooseProject();}
    }
  }catch(e){projectMessage.textContent=e.message||'Não foi possível adicionar.';}
  finally{submit.disabled=false;}
});

const archiveDialog=el('archive-dialog'), archiveList=el('archive-list'), archiveStatus=el('archive-status');
let archivedProjects=[], changingArchive=false;
function archivedName(p){return [p.displayName||p.name,p.scope].filter(Boolean).join(' · ');}
function renderArchive(){
  el('archived-projects').textContent=archivedProjects.length?'Arquivados ('+archivedProjects.length+')':'Arquivados';
  if(!archiveDialog.open)return;
  const rows=document.createDocumentFragment();
  if(!archivedProjects.length)add(rows,'li','Nenhum card arquivado.');
  for(const p of archivedProjects){
    const row=add(rows,'li');
    const details=add(row,'div');
    add(details,'strong',archivedName(p));
    add(details,'small','Arquivado em '+new Date(p.archivedAt).toLocaleString('pt-BR'));
    const restore=add(row,'button','Restaurar');restore.type='button';restore.onclick=()=>void changeArchive(p,'restore',restore);
  }
  archiveList.replaceChildren(rows);
}
el('archived-projects').onclick=()=>{archiveStatus.textContent='';archiveDialog.showModal();renderArchive();};
el('archive-close').onclick=()=>archiveDialog.close();
const archiveConfirm=el('archive-confirm');
function confirmArchive(p){
  el('archive-confirm-project').textContent=archivedName(p);
  archiveConfirm.returnValue='cancel';
  return new Promise(resolve=>{
    const subscription=new AbortController(), opts={signal:subscription.signal};
    const settle=value=>{
      subscription.abort();
      if(archiveConfirm.open)archiveConfirm.close(value?'archive':'cancel');
      resolve(value);
    };
    archiveConfirm.querySelector('form').addEventListener('submit',event=>{
      event.preventDefault();settle((event.submitter as HTMLButtonElement|null)?.value==='archive');
    },opts);
    archiveConfirm.addEventListener('cancel',event=>{event.preventDefault();settle(false);},opts);
    archiveConfirm.showModal();
  });
}
async function changeArchive(p,action,button){
  if(changingArchive)return;
  changingArchive=true;
  try{
    if(action==='archive'&&!await confirmArchive(p))return;
    button.disabled=true;archiveStatus.textContent='';
    const response=await fetch('/api/projects/'+encodeURIComponent(p.key)+'/'+action,{method:'POST',headers:{'X-Monitoramento-Project':'1'}});
    const reply=await response.json();
    if(!response.ok)throw Error(reply.error||'Não foi possível salvar.');
    const fresh=await fetch('/api/status');if(fresh.ok)render(await fresh.json());
    if(archiveDialog.open)archiveStatus.textContent='Card restaurado.';
    else el('archived-projects').focus();
  }catch(e){
    if(archiveDialog.open)archiveStatus.textContent=e.message;
    else window.alert(e.message);
  }finally{changingArchive=false;button.disabled=false;}
}

const sprites={
  Silent:[37,234,56,55], Baita:[577,234,57,55], UDJ:[1115,234,57,55],
  Axel:[36,581,59,58], RaceHub:[579,582,58,57], empty:[1320,640,89,82],
  axelTask:[512,98,72,70], raceTask:[1071,97,78,72]
};
function artIcon(parent,key){
  const ns='http://www.w3.org/2000/svg';
  const icon=document.createElementNS(ns,'svg');
  icon.setAttribute('class','case-icon');icon.setAttribute('aria-hidden','true');
  icon.setAttribute('viewBox',(sprites[key]||sprites.empty).join(' '));
  const image=document.createElementNS(ns,'image');image.setAttribute('href','/layout-art.png');
  image.setAttribute('width','1648');image.setAttribute('height','928');
  icon.append(image);parent.prepend(icon);
}
function projectAction(parent,label,variant,icon){
  const b=add(parent,'button');b.type='button';b.className='project-action '+variant;
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  p.setAttribute('d',icon);svg.append(p);b.append(svg,document.createTextNode(label));return b;
}
const projectOrder=['Silent','Baita','UDJ','Axel','RaceHub'];
const selectedCardTabs=new Map(),selectedCardDocs=new Map();
let infinityNowSignature='', infinityLastRows=[], infinityFeedLost=false;
function infinityAge(at, now=Date.now()){
  if(!Number.isFinite(at)||at<=0)return 'hor\u00e1rio indispon\u00edvel';
  const seconds=Math.max(0,Math.floor((now-at)/1000));
  if(seconds<60)return 'h\u00e1 '+seconds+' s';
  if(seconds<3600)return 'h\u00e1 '+Math.floor(seconds/60)+' min';
  return 'h\u00e1 '+Math.floor(seconds/3600)+' h';
}
function refreshInfinityAge(){
  for(const node of el('infinity-now-list').querySelectorAll<HTMLElement>('[data-infinity-at]'))
    node.textContent=' \u00b7 '+infinityAge(Number(node.dataset.infinityAt));
}
setInterval(refreshInfinityAge,1000);
function renderInfinityNow(tasks){
  const rows=Array.isArray(tasks)?tasks:[];
  infinityLastRows=rows;
  const key=JSON.stringify([infinityFeedLost,rows]);
  const count=el('infinity-now-count'), list=el('infinity-now-list');
  const active=rows.filter(job=>!infinityFeedLost&&job.state!=='stale').length;
  const status=infinityFeedLost?'Sem sinal do painel':rows.length===0?'Sem tarefas em andamento':active+' em andamento; '+(rows.length-active)+' sem sinal';
  if(count.textContent!==status)count.textContent=status;
  el('infinity-empty').hidden=rows.length>0;
  el('infinity-empty').textContent=infinityFeedLost?'Sem sinal do painel':'Sem tarefas em andamento';
  if(infinityNowSignature===key)return;
  infinityNowSignature=key;
  const frag=document.createDocumentFragment();
  for(const job of rows){
    const row=add(frag,'li');row.dataset.task=job.id;
    artIcon(row,/axel|car selection/i.test(job.title)?'axelTask':/race hub/i.test(job.title)?'raceTask':job.project??'empty');
    const stale=infinityFeedLost||job.state==='stale';
    row.dataset.signal=stale?'stale':'active';
    if(stale)row.style.borderLeftColor='#d7a260';
    add(row,'strong',job.title);
    const info=add(row,'span',job.detail+' ');
    const marker=add(info,'b',stale?'Sem sinal':'\u00daltimo passo');
    if(stale)marker.style.color='#ffd69e';
    const age=add(info,'small');
    age.dataset.infinityAt=String(job.at);
  }
  list.replaceChildren(frag);
  refreshInfinityAge();
}






function checklistId(scope,text,counts){
 const label=text.trim().replace(/\s+/g,' '),occurrence=1+(counts.get(label)||0);counts.set(label,occurrence);
 let hash=0xcbf29ce484222325n;
 for(const ch of scope+'\0'+label+'\0'+occurrence)hash=BigInt.asUintN(64,(hash^BigInt(ch.codePointAt(0)))*0x100000001b3n);
 return hash.toString(16).padStart(16,'0');
}
function checklistEffective(state,id,base){const item=state[id];return item?.base===base&&typeof item.checked==='boolean'?item.checked:base;}


const taskActors={normandy:'Normandy',infinity:'Infinity'};
const verification=/^(?:auditar|validar|verificar|conferir|mapear|testar|retestar|confirmar|medir|comparar|revisar|inventariar|avaliar|documentar|registrar|checar|inspecionar|aprovar|diagnosticar)\b/i;
function chosenActor(text,value,done){
 if(Object.hasOwn(taskActors,value??''))return value;
 if(done)return 'unknown';
 if(/build limpa|compilar|implementar|corrigir|integrar|empacotar/i.test(text)&&!verification.test(text))return 'normandy';
 if(verification.test(text)||/^(?:car selection|race hub|axel):\s+(?:confirmar|conferir|observar|partida|compra)/i.test(text))return 'infinity';
 return 'normandy';
}
function actorControl(row,task,state){
 const field=task.checked?'doneBy':'owner';
 const saved=state[task.id]?.[field];
 const historic=task.checked&&task.base&&(!saved||saved==='unknown');
 const actor=historic?'normandy':chosenActor(task.text,saved,task.checked);
 row.dataset.actor=actor;
 const wrap=add(row,'div');wrap.className='checklist-task-owner';
 const caption=add(wrap,'span',(task.checked?'Feito por: ':'Faz: ')+(historic?'Normandy (histórico)':taskActors[actor]||'Sem agente registrado'));
 if(historic)caption.title='Atribuição histórica; não há registro individual da execução.';
}
function updateChecks(state,item){
 const row={...state[item.id]};
 if(item.change)row[item.change]=item.actor;
 else if(item.checked===item.base){delete row.base;delete row.checked;}
 else{row.base=item.base;row.checked=item.checked;}
 if(Object.keys(row).length)state[item.id]=row;else delete state[item.id];
}
function bindChecklistBox(box,task,save,onSaved){
 box.checked=task.checked;box.disabled=!save;
 if(save)box.onchange=async()=>{const checked=box.checked;box.disabled=true;const ok=await save({id:task.id,base:task.base,checked});box.disabled=false;if(!ok){box.checked=task.checked;return;}task.checked=checked;onSaved?.(task);};
}

function renderRoadmap(markdown){
 const root=document.createElement('div');root.className='card-roadmap rich-roadmap';
 const lines=markdown.split(/\r?\n/);
 const listPattern=/^(\s*)([-+*]|\d+[.)])\s+(.*)$/;
 const headingPattern=/^ {0,3}(#{1,6})\s+(.*)$/;
 const fencePattern=/^\s*(\x60{3,}|~{3,})/;
 const rulePattern=/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
 const cells=line=>line.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(s=>s.trim().replace(/\\\|/g,'|'));
 const tableLine=line=>/^\s*\|/.test(line||'');
 const tableSeparator=line=>tableLine(line)&&cells(line).every(s=>/^:?-{3,}:?$/.test(s));
 function inline(parent,value){
  const re=/(\x60[^\x60\n]+\x60|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*)/g;
  let pos=0;
  for(const match of value.matchAll(re)){
   if(match.index>pos)parent.append(document.createTextNode(value.slice(pos,match.index)));
   const s=match[0], tag=s.startsWith('\x60')?'code':s.startsWith('**')||s.startsWith('__')?'strong':'em';
   const size=tag==='strong'?2:1;
   add(parent,tag,s.slice(size,-size));pos=match.index+s.length;
  }
  if(pos<value.length)parent.append(document.createTextNode(value.slice(pos)));
 }
 function lineOf(parent,tag,value){const e=add(parent,tag);inline(e,value);return e;}
 let section: HTMLElement=root, listStack=[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(!line.trim()){if(!listPattern.test(lines[i+1]||''))listStack=[];continue;}
  const heading=line.match(headingPattern),fence=line.match(fencePattern),bullet=line.match(listPattern);
  if(heading){
   listStack=[];
   if(heading[1].length===2){section=add(root,'section');section.className='roadmap-section';}
   if(heading[1].length===1)section=root;
   const h=lineOf(section,'h'+Math.min(6,heading[1].length+2),heading[2].replace(/\s+#+\s*$/,''));
   h.className='roadmap-heading roadmap-level-'+heading[1].length;continue;
  }
  if(fence){
   listStack=[];const body=[];const symbol=fence[1][0],length=fence[1].length;let j=i+1;
   for(;j<lines.length;j++){const closing=lines[j].trim();if(closing.length>=length&&[...closing].every(ch=>ch===symbol))break;body.push(lines[j]);}
   add(add(section,'pre'),'code',body.join('\n'));i=j;continue;
  }
  if(rulePattern.test(line)){listStack=[];add(section,'hr');continue;}
  if(tableLine(line)&&tableSeparator(lines[i+1])){
   listStack=[];const wrap=add(section,'div');wrap.className='roadmap-table';wrap.tabIndex=0;
   const table=add(wrap,'table'),head=add(add(table,'thead'),'tr'),body=add(table,'tbody'),labels=cells(line);
   for(const label of labels){const th=lineOf(head,'th',label);th.scope='col';}
   i+=2;
   for(;i<lines.length&&tableLine(lines[i]);i++){const row=add(body,'tr'),data=cells(lines[i]);for(let j=0;j<Math.max(labels.length,data.length);j++)lineOf(row,'td',data[j]??'');}
   i--;continue;
  }
  if(bullet){
   const indent=bullet[1].replace(/\t/g,'    ').length, tag=/^\d/.test(bullet[2])?'ol':'ul';
   while(listStack.length&&listStack.at(-1).indent>indent)listStack.pop();
   if(listStack.length&&listStack.at(-1).indent===indent&&listStack.at(-1).tag!==tag)listStack.pop();
   if(!listStack.length||listStack.at(-1).indent<indent){
    const list=add(listStack.at(-1)?.last||section,tag);
    if(tag==='ol')(list as HTMLOListElement).start=parseInt(bullet[2],10);
    listStack.push({indent,tag,list,last:null});
   }
   const group=listStack.at(-1);group.last=add(group.list,'li');
   const task=bullet[3].match(/^\[([ xX])\]\s+(.*)$/);
   if(task){const label=add(group.last,'label');const box=add(label,'input');box.type='checkbox';box.disabled=true;box.checked=task[1]!==' ';inline(label,task[2]);}
   else inline(group.last,bullet[3]);
   continue;
  }
  if(listStack.length&&/^\s{2,}\S/.test(line)){lineOf(listStack.at(-1).last,'p',line.trim());continue;}
  listStack=[];
  if(/^\s*>/.test(line)){lineOf(section,'blockquote',line.replace(/^\s*>\s?/,''));continue;}
  const paragraph=[line.trim()];
  while(i+1<lines.length){const next=lines[i+1];if(!next.trim()||headingPattern.test(next)||fencePattern.test(next)||rulePattern.test(next)||listPattern.test(next)||/^\s*>/.test(next)||(tableLine(next)&&tableSeparator(lines[i+2])))break;paragraph.push(next.trim());i++;}
  lineOf(section,'p',paragraph.join(' '));
 }
 if(!root.childNodes.length)add(root,'p','O roadmap está vazio.');
 return root;
}

function splitRoadmap(doc){
 const lines=doc.markdown.split(/\r\n|\n|\r/), stages=Array.isArray(doc.stages)?doc.stages:[];
 const byLine=new Map<number,DashboardRoadmapStage>(stages.map(stage=>[stage.line,stage]));
 const plan=[], progress=[];
 for(let i=0;i<lines.length;i++){
  const stage=byLine.get(i);
  if(stage){i=stage.endLine-1;continue;}
  const h=lines[i].match(/^(#{2,3})\s+(.*)$/);
  if(h&&/^(?:\d+\.\s*)?painel de progresso\s*$/i.test(h[2])){
   let j=i+1;for(;j<lines.length;j++){const next=lines[j].match(/^(#{1,6})\s/);if(next&&next[1].length<=h[1].length)break;}
   progress.push(...lines.slice(i+1,j));i=j-1;continue;
  }
  if(h&&/^etapas\s*$/i.test(h[2])&&byLine.has(i+1+lines.slice(i+1).findIndex(line=>line.trim())))continue;
  plan.push(h?h[1]+' '+h[2].replace(/^\d+\.\s+(?=\D)/,'').replace(/^Requisitos transversais$/i,'Regras gerais do projeto'):lines[i]);
 }
 return {plan:plan.join('\n'),progress:progress.join('\n'),stages};
}
function stageSummary(markdown,stage,state){
 const fields={},pending=[],done=[],details=[],counts=new Map();let fence=null;
 for(const line of markdown.slice(stage.start,stage.end).split(/\r\n|\n|\r/)){
  const mark=line.match(/^ {0,3}(\x60{3,}|~{3,})(.*)$/);
  if(fence){details.push(line);if(mark&&mark[1][0]===fence[0]&&mark[1].length>=fence.length&&!mark[2].trim())fence=null;continue;}
  if(mark){fence=mark[1];details.push(line);continue;}
  const field=line.replace(/^\s*(?:[-*+]\s+)?/,'').replace(/\*\*/g,'').match(/^(objetivo|status|progresso)\s*:\s*(.+)$/i);
  if(field&&!Object.hasOwn(fields,field[1].toLowerCase())){fields[field[1].toLowerCase()]=field[2];continue;}
  const task=line.match(/^\s*[-+*]\s+\[([xX ])\]\s+(.*)$/);
  if(task){const base=task[1]!==' ',id=checklistId('stage:'+stage.number+'/'+stage.total,task[2],counts),checked=checklistEffective(state,id,base);(checked?done:pending).push({text:task[2],id,base,checked});continue;}
  details.push(line);
 }
 return {fields,pending,done,details:details.join('\n').trim()};
}
function checklistStages(body,doc,data,state,save,onChanged,opened){
 if(!data.stages.length)return;
 add(body,'h3','Etapas do projeto').className='checklist-group-title';
 for(const stage of data.stages){
  const info=stageSummary(doc.markdown,stage,state);
  const shell=add(body,'section');shell.className='roadmap-section roadmap-stage checklist-stage';
  shell.dataset.stage=stage.id;const details=add(shell,'details');details.open=opened.has(stage.id);
  const label=stage.title.replace(/^(?:(?:\d+\.\s+)?Etapa\s+)?\d+\/\d+\s*[:·—–-]?\s*/i,'');
  const total=info.pending.length+info.done.length;
  const checkState=!total?'empty':info.pending.length?'pending':'complete';
  shell.dataset.checkState=checkState;
  const summary=add(details,'summary','Etapa '+stage.number+' de '+stage.total+(label?' · '+label:''));
  summary.append(document.createTextNode(' ')); const badge=add(summary,'span',total?info.done.length+'/'+total+' concluídas':'Sem tarefas');badge.className='checklist-stage-badge';
  badge.title=checkState==='complete'?'Todas as tarefas marcadas':checkState==='pending'?'Há tarefas pendentes':'Nenhuma caixa de seleção nesta etapa';
  const content=add(details,'div');content.className='roadmap-stage-content';
  const stats=add(content,'dl');stats.className='checklist-stage-fields';

  for(const [key,title,fallback] of [['objetivo','Objetivo',null],['status','Status',null],['progresso','Progresso',total?info.done.length+' de '+total+' tarefas marcadas':null]]){
   add(stats,'dt',title);add(stats,'dd',info.fields[key]??fallback??'Não informado no arquivo.');
  }
  if(total){
   for(const [title,list,checked] of [['Falta fazer',info.pending,false],['Marcado como feito',info.done,true]] as const){
    add(content,'h4',title).className='checklist-group-title';
    if(list.length){const items=add(content,'ul');items.className='checklist-toggles';for(const task of list){const line=add(items,'li'),label=add(line,'label'),box=add(label,'input');box.type='checkbox';add(label,'span',task.text);bindChecklistBox(box,task,save,onChanged);actorControl(line,task,state);}}
    else add(content,'p',checked?'Nenhuma tarefa marcada.':'Nenhuma tarefa pendente na lista.');
   }
  }else add(content,'p','Esta etapa não tem tarefas com caixas de seleção no arquivo.');
  if(info.details){
   const extra=add(content,'details');extra.className='checklist-extra';add(extra,'summary','Notas e evidências');extra.append(renderRoadmap(info.details));
  }
 }
 if(data.progress.trim()){
  const extra=add(body,'details');extra.className='checklist-extra';add(extra,'summary','Painel de progresso do arquivo');extra.append(renderRoadmap(data.progress));
 }
}
function mountProjectDocuments(panel,p){
 const choices=add(panel,'div');choices.className='card-doc-choices';choices.setAttribute('role','group');choices.setAttribute('aria-label','Documentos do projeto');
 const body=add(panel,'div');body.className='card-doc-body';
 let selected='',request=0;
 const options=[['roadmap','Desenvolvimento'],['checklist','Checklist']];
 const buttons=[];
 async function load(key){
  const response=await fetch('/api/projects/'+encodeURIComponent(p.key)+'/'+key,{cache:'no-store'});
  if(response.status===404)return null;
  if(!response.ok)throw Error();
  return response.json();
 }
 async function show(key,force=false){
  if(key===selected&&!force)return;
  selected=key;selectedCardDocs.set(p.key,key);
  for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.document===key));
  const token=++request;body.replaceChildren();const status=add(body,'p','Carregando '+(key==='roadmap'?'Roadmap':'Checklist')+'…');
  try{
   if(key==='roadmap'){
    const doc=await load('roadmap');if(token!==request||!panel.contains(body))return;
    if(!doc){status.textContent='Nenhum ROADMAP.md na pasta deste projeto.';return;}
    status.replaceWith(renderRoadmap(splitRoadmap(doc).plan));return;
   }
   const [road,check,overrides]=await Promise.allSettled([load('roadmap'),load('checklist'),load('checks')]);
   if(token!==request||!panel.contains(body))return;
   const doc=road.status==='fulfilled'?road.value:null, checklist=check.status==='fulfilled'?check.value:null;
   const stageSource=checklist?.stages?.length?checklist:doc;const data=stageSource?splitRoadmap(stageSource):null;

   const checks=overrides.status==='fulfilled'?overrides.value:null;
   let note;
   const save=checks?async item=>{
    note.textContent='Salvando…';
    try{
     const r=await fetch('/api/projects/'+encodeURIComponent(p.key)+'/checks',{method:'POST',headers:{'Content-Type':'application/json','x-monitoramento-project':'1'},body:JSON.stringify(item)});
     if(!r.ok)throw Error();
     updateChecks(checks,item);
     note.textContent=item.change?'Nome salvo.':'Marcação salva.';return true;
    }catch{note.textContent='Não foi possível salvar. O valor anterior foi mantido.';return false;}
   }:null;
   function renderChecks(saved=false){
    if(token!==request||!panel.contains(body))return;
    const scroll=panel.scrollTop;
    const opened=new Set([...body.querySelectorAll('.checklist-stage>details[open]')].map(d=>d.parentElement.dataset.stage));
    const generalOpen=body.querySelector<HTMLDetailsElement>('.project-checklist-extra')?.open??false;
    body.replaceChildren();note=add(body,'p',checks?(saved?'Marcação salva.':'Marcações locais do Monitoramento.'):'Marcações indisponíveis. Exibindo apenas o arquivo.');
    note.className='checklist-save-note';note.setAttribute('role','status');
    if(data?.stages.length)checklistStages(body,stageSource,data,checks??{},save,()=>renderChecks(true),opened);
    if(checklist&&!checklist.stages?.length){
     const extra=data?.stages.length?add(body,'details'):body;
     if(extra instanceof HTMLDetailsElement){extra.className='checklist-extra project-checklist-extra';extra.open=generalOpen;add(extra,'summary','Checklist geral do projeto');}
     const rendered=renderRoadmap(checklist.markdown||'O checklist está vazio.'),counts=new Map();
     for(const box of rendered.querySelectorAll<HTMLInputElement>('input[type=checkbox]')){
      const text=box.parentElement.textContent,base=box.checked,id=checklistId('checklist',text,counts);
      const task={id,base,text,checked:checklistEffective(checks??{},id,base)},row=box.closest('li');bindChecklistBox(box,task,save,()=>renderChecks(true));if(row)actorControl(row,task,checks??{});
     }
     extra.append(rendered);
    }
    if(!data?.stages.length&&!checklist)add(body,'p',road.status==='rejected'||check.status==='rejected'?'Não foi possível carregar as etapas agora.':'Nenhuma etapa numerada ou CHECKLIST.md neste projeto.');
    else if(road.status==='rejected'||check.status==='rejected')add(body,'p','Parte dos documentos não pôde ser carregada.');
    panel.scrollTop=scroll;
   }
   renderChecks();
  }catch{if(token===request&&panel.contains(body))status.textContent='Não foi possível ler o documento agora.';}
 }
 for(const [key,title] of options){const b=add(choices,'button',title);b.dataset.document=key;b.type='button';b.onclick=()=>void show(key);buttons.push(b);}
 void show(selectedCardDocs.get(p.key)||'roadmap');
}


let normandyAudio:DashboardAudio|null=null;
const normandyVoiceState=new Map();
function mountNormandyVoice(panel,key){
 const row=add(panel,'div');row.className='normandy-voice';
 const button=add(row,'button','Ouvir Normandy');button.type='button';button.className='card-panel-button';
 button.dataset.normandyVoice=key;
 const status=add(row,'span');status.setAttribute('role','status');
 function paint(id,note,mode='idle'){
  normandyVoiceState.set(id,{note,mode});
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-normandy-voice]'))if(b.dataset.normandyVoice===id){b.textContent=label(mode);b.nextElementSibling.textContent=note;}
 }
 const label=mode=>mode==='idle'?'Ouvir Normandy':mode==='ready'?'Reproduzir áudio':'Parar áudio';
 const saved=normandyVoiceState.get(key);
 if(saved){button.textContent=label(saved.mode);status.textContent=saved.note;}
 function finish(job,note){
  if(normandyAudio!==job)return;
  normandyAudio=null;job.abort.abort();job.player?.pause();
  if(job.url)URL.revokeObjectURL(job.url);
  paint(job.key,note);
 }
 async function play(job){
  try{
   const playing=job.player.play();
   if(normandyAudio===job){job.ready=false;paint(job.key,job.provider==='fallback'?'Thalita indisponível. Tocando a voz do Windows.':job.clipped?'Reproduzindo o trecho inicial.':job.provider==='thalita'?'Reproduzindo com a Thalita.':'Reproduzindo a resposta.','active');}
   await playing;
  }catch(e){
   if(normandyAudio!==job)return;
   if(e.name==='NotAllowedError'){job.ready=true;paint(job.key,'O Chrome pediu um clique para tocar.','ready');}
   else finish(job,'Não consegui tocar o áudio gerado.');
  }
 }
 button.onclick=async()=>{
  const old=normandyAudio;
  if(old?.key===key&&old.ready){void play(old);return;}
  if(old){finish(old,'Áudio interrompido.');if(old.key===key)return;}
  const job:DashboardAudio={key,abort:new AbortController()};normandyAudio=job;
  paint(key,'Preparando a resposta em áudio.','active');
  try{
   const r=await fetch('/api/projects/'+encodeURIComponent(key)+'/normandy-voice',{method:'POST',headers:{'x-monitoramento-project':'1'},signal:job.abort.signal});
   if(normandyAudio!==job)return;
   if(!r.ok){const data=await r.json();finish(job,data.message||'Nenhuma resposta para ouvir.');return;}
   const blob=await r.blob();
   if(normandyAudio!==job)return;
   job.clipped=r.headers.get('X-Normandy-Clipped')==='1';
   job.provider=r.headers.get('X-Normandy-Voice');
   job.url=URL.createObjectURL(blob);job.player=new Audio(job.url);
   job.player.onended=()=>finish(job,job.clipped?'Trecho inicial reproduzido.':'Resposta reproduzida.');
   job.player.onerror=()=>finish(job,'Não consegui tocar o áudio gerado.');
   void play(job);
  }catch{finish(job,'Não consegui carregar a resposta agora.');}
 };
}
function buildCardTabs(card,p){
 const toolbar=add(card,'div');toolbar.className='card-view-toolbar'; const list=add(toolbar,'div');list.className='card-tabs';list.setAttribute('role','tablist');list.setAttribute('aria-label','Conteúdo de '+archivedName(p));
 const panel=add(card,'div');panel.className='card-tab-panel';panel.id='card-panel-'+p.key;panel.setAttribute('role','tabpanel');panel.tabIndex=0;
 const options=[['steps','Atividade'],['preview','Prévia 3D'],['roadmap','Roadmap']];
 const buttons=[];
 let current='';
 function select(key,focus=false){
  if(current===key)return;
  if(current==='preview'&&p.key==='Axel')window.detachAxelInline?.();
  current=key;selectedCardTabs.set(p.key,key);
  for(const button of buttons){const active=button.dataset.tab===key;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;if(active&&focus)button.focus();}
  panel.setAttribute('aria-labelledby','card-tab-'+p.key+'-'+key);panel.replaceChildren();
  if(key==='steps'){
   const grid=add(panel,'div');grid.className='timelines';
   timeline(grid,'Normandy',p.normandyProgress);timeline(grid,'Infinity',p.infinityProgress,p);
   if(p.sessionState!=='unlinked')mountNormandyVoice(panel,p.key);
  }else if(key==='preview'){
   if(p.key!=='Axel'){add(panel,'p','Nenhuma prévia 3D vinculada a este projeto.');return;}
   const expand=add(panel,'button','Expandir');expand.type='button';expand.className='card-panel-button';expand.onclick=()=>void window.openAxelPreview();
   const host=add(panel,'div');host.className='card-preview-host';host.dataset.axelInline='1';
   if(panel.isConnected)void window.mountAxelInline?.(host);
  }else{
   mountProjectDocuments(panel,p);
  }
 }
 for(const [key,label] of options){
  const b=add(list,'button',label);buttons.push(b);b.id='card-tab-'+p.key+'-'+key;b.dataset.tab=key;b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-controls',panel.id);b.onclick=()=>select(key);
  b.onkeydown=e=>{const i=buttons.indexOf(b);const next=e.key==='ArrowRight'?(i+1)%buttons.length:e.key==='ArrowLeft'?(i+buttons.length-1)%buttons.length:e.key==='Home'?0:e.key==='End'?buttons.length-1:-1;if(next>=0){e.preventDefault();select(buttons[next].dataset.tab,true);}};
 }
 const refs=add(toolbar,'button','Referências');refs.type='button';refs.className='card-tab-references';refs.onclick=()=>window.openProjectReferences(p.key,archivedName(p));
 const connect=add(toolbar,'button','Conectar');connect.type='button';connect.className='card-tab-references card-open-destination';
 connect.title='Abrir o destino vinculado ao card';
 const status=add(toolbar,'span');status.className='project-open-feedback';status.setAttribute('role','status');status.hidden=true;
 connect.onclick=async()=>{
  if(connect.disabled)return;connect.disabled=true;status.hidden=false;status.textContent='Abrindo…';
  try{const r=await fetch('/api/projects/'+encodeURIComponent(p.key)+'/open',{method:'POST',headers:{'x-monitoramento-project':'1'}});const result=await r.json();status.textContent=result.message||'Não foi possível abrir o destino.';}
  catch{status.textContent='Não consegui conectar ao Monitoramento.';}finally{connect.disabled=false;}
 };
 select(selectedCardTabs.get(p.key)||'steps');
}
function render({projects:allProjects,update,infinityTasks}){
    const projects=allProjects.filter(p=>!p.archivedAt).sort((a,b)=>(a.slot??0)-(b.slot??0));
    const archived=allProjects.filter(p=>p.archivedAt);
    if(JSON.stringify(archived.map(p=>[p.key,p.archivedAt]))!==JSON.stringify(archivedProjects.map(p=>[p.key,p.archivedAt]))){
      archivedProjects=archived;
      renderArchive();
    }
    renderInfinityNow(infinityTasks);
    const notice=el('site-update');
    const detail=el('site-update-detail');
    notice.hidden=!update?.active;
    const text=update?.detail||'';
    if(detail.textContent!==text)detail.textContent=text;
    const signature=JSON.stringify(projects.map(({checkedAt,...p})=>p));
    const connection='Ao vivo · '+projects.length+' projetos';
    if(el('connection').textContent!==connection)el('connection').textContent=connection;
    if(previous===signature&&!lastError)return;
    lastProjects=projects;
    const cards=document.createDocumentFragment();
    let notify=false;
    for(const p of projects){
      if(p.completion!=null && p.completion>(seen.get(p.name)||0)){if(!first)notify=true;seen.set(p.name,p.completion);}
      const card=add(cards,'article'), state=Object.hasOwn(labels,p.state)?p.state:'waiting';
      card.dataset.project=p.key;
      const heading=add(card,'header'); heading.className='card-head';
      artIcon(heading,p.key);
      const title=add(heading,'div');title.className='project-title';
      add(title,'h2',p.key==='UDJ'?'YouDJ':p.displayName||p.name);
      if(p.scope)add(title,'p',p.scope);
      const tags=add(heading,'div');tags.className='card-tags';
      add(tags,'span',labels[state]).className='state '+state;
      const git=p.git;
      const branch=git?.branch??'HEAD destacado';
      const badge=git?.kind==='main'?'main':git?.kind==='worktree'?'Worktree · '+branch:git?'Branch · '+branch:'Git não confirmado';
      add(tags,'span',badge).className='git-badge';
      if(p.pending){
        const pending=add(tags,'button');pending.type='button';pending.className='pending-badge';
        pending.setAttribute('aria-label','Pend\u00eancias');
        const id='pending-tip-'+p.key;

        pending.setAttribute('aria-description',p.pending);
        const hide=()=>document.getElementById(id)?.remove();
        const show=()=>{
          let tip=document.getElementById(id);
          if(!tip){
            tip=add(document.body,'span',p.pending);tip.className='pending-tooltip';
            tip.id=id;tip.setAttribute('role','tooltip');
          }
          const r=pending.getBoundingClientRect();
          tip.style.left=Math.max(8,Math.min(r.left,innerWidth-tip.offsetWidth-8))+'px';
          tip.style.top=(r.bottom+8+tip.offsetHeight<innerHeight?r.bottom+8:Math.max(8,r.top-tip.offsetHeight-8))+'px';
        };
        pending.addEventListener('mouseenter',show);
        pending.addEventListener('mouseleave',()=>{if(document.activeElement!==pending)hide();});
        pending.addEventListener('focus',show);
        pending.addEventListener('blur',hide);
        pending.addEventListener('click',show);
        pending.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
      }
      const actions=add(heading,'div');actions.className='project-actions card-admin';actions.setAttribute('role','group');actions.setAttribute('aria-label','Ações de '+archivedName(p));
      const change=projectAction(actions,'Trocar projeto','card-change','M4 8h14m-4-4 4 4-4 4m6 4H6m4-4-4 4 4 4');
      change.onclick=()=>void openProjectForm(p);
      const archive=projectAction(actions,'Arquivar','card-archive','M4 4h16v4H4z M6 8v11h12V8 M10 12h4');
      archive.setAttribute('aria-label','Arquivar '+archivedName(p));archive.onclick=()=>void changeArchive(p,'archive',archive);
      if(p.owners?.includes('Infinity'))add(tags,'span','Infinity trabalhando').className='owner';
      if(p.review)add(tags,'span','Revisão · '+p.review.attempt).className='review';
      buildCardTabs(card,p);
    }
    const vacant=add(cards,'article');
    vacant.className='project-empty';vacant.dataset.project=addKey;
    vacant.setAttribute('aria-label','Aguardando próximo projeto');
    artIcon(vacant,'empty');
    add(vacant,'h2','Aguardando próximo projeto');
    const action=add(vacant,'button','＋ Adicionar projeto');
    action.type='button';action.className='project-add';action.onclick=()=>void openProjectForm();
    if(notify)beep();
    const events=document.createDocumentFragment();
    for(const [name,at] of [...seen].sort((a,b)=>b[1]-a[1]))add(events,'li',fmt(at)+' · '+name);
    if(!seen.size)add(events,'li','Nenhuma nova rodada desde que o painel abriu.');
    updateProjectPicker(projects);document.querySelectorAll('.pending-tooltip').forEach(t=>t.remove());window.detachAxelInline?.();el('projects').replaceChildren(cards);chooseProject();const axelHost=document.querySelector('[data-axel-inline]');if(axelHost)void window.mountAxelInline?.(axelHost);el('events').replaceChildren(events);
    previous=signature;first=false;lastError=false;
}
function disconnected(){
  lastError=true;
  infinityFeedLost=true;
  renderInfinityNow(infinityLastRows);
  el('infinity-now-count').textContent='Reconectando · último registro';
  el('connection').textContent=first?'Conectando ao monitor…':'Reconectando · exibindo o último registro';
}
const source=new EventSource('/api/live');
source.onmessage=event=>{try {const data=JSON.parse(event.data);infinityFeedLost=false;render(data);}catch{disconnected();}};
source.onerror=disconnected;
