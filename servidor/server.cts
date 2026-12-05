'use strict';
const http=require('node:http'), fs=require('node:fs'), path=require('node:path');
const { execFile }=require('node:child_process');
const { projectState }=require('./state.cts');
const {normandyProgress}=require('./normandy.cts');
const histories={}; const clients=new Set<import('node:http').ServerResponse>();
const {titles,readContext,inspectProject}=require('./git-context.cts');
const {pickProjectFolder}=require('./project-picker.cts');
const contexts={};
const { advance }=require('./alerts.cts');
const ip='127.0.0.1', port=Number(process.env.INFINITY_MONITOR_PORT||4731); if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid monitor port');
const config=path.join(require('./hail-config.cts').base(),'projects.json');
const pendingPath=path.join(path.dirname(config),'pendencias.json');
const archivePath=path.join(path.dirname(config),'monitoramento-arquivados.json');
let archived={};
try { archived=JSON.parse(fs.readFileSync(archivePath,'utf8')); } catch(e) { if(e.code!=='ENOENT')throw e; }
if(!archived||typeof archived!=='object'||Array.isArray(archived))throw Error('Arquivo de cartões inválido');
const catalog=fs.existsSync(config)?JSON.parse(fs.readFileSync(config,'utf8')):{};
const archivedAt=key=>Object.hasOwn(catalog[key],'archivedAt')?catalog[key].archivedAt:(archived[key]??null);
function saveCatalog(next){ fs.mkdirSync(path.dirname(config),{recursive:true});
  const tmp=config+'.sinaleira-next';
  fs.writeFileSync(tmp,JSON.stringify(next,null,2),'utf8');
  fs.renameSync(tmp,config);
}
const labels={Silent:'Silent Castaway',Baita:'Baita Hora',UDJ:'UDJ',Axel:'Axel Ryder',RaceHub:'Race Hub'};
const {catalogEntries,addProject}=require('./project-catalog.cts');
const keys=catalogEntries(catalog);
for(const key of keys)if(!Object.hasOwn(labels,key))labels[key]=catalog[key].name;
const exe=path.join(process.env.APPDATA||require('node:os').homedir(),'npm','node_modules','@opencode','cli','bin','opencode.exe');
const norm=d=>path.win32.normalize(d||'').toLowerCase();
const projects=Object.fromEntries(keys.map(key=>[key,{name:labels[key],state:catalog[key].id?'waiting':'unlinked'}]));
const queuePath=path.join(path.dirname(config),'sinaleira-outbox.json');
const ackDir=path.join(path.dirname(config),'sinaleira-acks');
const { activeOwners, groupProgress }=require('./owners.cts');
const {activeTasks,readJobs}=require('./infinity-tasks.cts');
const jobsDir=path.join(path.dirname(config),'monitoramento-tarefas');
const ownersPath=path.join(path.dirname(config),'sinaleira-owners.json');
function currentOwners() {
  try { return JSON.parse(fs.readFileSync(ownersPath,'utf8')); }
  catch { return {}; }
}
let queue={};
try { queue=JSON.parse(fs.readFileSync(queuePath,'utf8')); } catch(e) { if(e.code!=='ENOENT')throw e; }
function record(key,now) {
  const p=projects[key], id=Number.isSafeInteger(p.lastIdle)&&p.lastIdle>0?key+'-'+catalog[key].id+'-'+p.lastIdle:null;
  const prev=queue[key];
  const next=advance(prev,id,p.state,now,Boolean(id&&fs.existsSync(path.join(ackDir,id+'.ack'))));
  if(next===prev)return;
  const updated={...queue,[key]:next};
  fs.writeFileSync(queuePath+'.tmp',JSON.stringify(updated),{encoding:'utf8'});
  fs.renameSync(queuePath+'.tmp',queuePath);
  queue=updated;
}
type SessionSample={busy:number;idle:number};
type SessionProject={dir:string;id:string};
function read(project:SessionProject,messages?:false):Promise<SessionSample|null>;
function read(project:SessionProject,messages:true):Promise<unknown[]|null>;
function read(project:SessionProject, messages=false):Promise<SessionSample|unknown[]|null> {
  return new Promise(resolve => {
    const child=execFile(exe,['api','GET','/api/session/'+project.id+(messages?'/message?limit=12':'')],{cwd:project.dir,windowsHide:true,timeout:2200,maxBuffer:2097152},(err,out)=>{
      if(err) return resolve(null);
      try {
        const x=JSON.parse(out).data;
        if(messages)return resolve(Array.isArray(x)?x:null);
        if(x?.id!==project.id || norm(x.location?.directory)!==norm(project.dir)) return resolve(null);
        resolve({busy:Number(x.time?.busy??0),idle:Number(x.time?.idle??0)});
      } catch { resolve(null); }
    });
    child.stdin?.on('error',()=>{});
    child.stdin?.end();
  });
}
async function refresh(){
  for(const key of keys) {
    if(!contexts[key] || Date.now()-contexts[key].checked>=30000) {
      contexts[key]={git:await readContext(key,catalog[key].dir),checked:Date.now()};
    }
    if(!catalog[key].id)continue;
    const sample=await read(catalog[key]);
    projects[key]=projectState(projects[key],sample,Date.now());
    if(sample) {
      const marker=sample.busy+':'+sample.idle;
      if(histories[key]?.marker!==marker || projects[key].state==='busy') {
        const list=await read(catalog[key],true);
        if(list || histories[key]?.marker!==marker)
          histories[key]={marker:list?marker:null,events:normandyProgress(list,sample.busy,sample.idle)};
      }
    }
    try { record(key,Date.now()); } catch(e) { console.error('Fila local:',e.code??e.name); }
  }
  setTimeout(refresh,10000);
}
function snapshot(){
  const owners=currentOwners(), now=Date.now();
  const site=owners.Sinaleira;
  const updating=activeOwners('idle',site,now).includes('Infinity');
  const update={active:updating,detail:updating?(groupProgress(site).current.at(-1)?.message??''):''};
  let pending={}; try { pending=JSON.parse(fs.readFileSync(pendingPath,'utf8'))||{}; } catch {}
  return JSON.stringify({update,infinityTasks:activeTasks({owners,titles,labels,jobs:readJobs(jobsDir),now,includeStale:true}),projects:keys.map(key=>{
    const {name,state,completion,checkedAt}=projects[key], a=queue[key];
    const progress=groupProgress(owners?.[key]);
    return {key,name,...(titles[key]||{displayName:catalog[key].name,scope:catalog[key].scope||null}),git:contexts[key]?.git??null,slot:Number.isSafeInteger(catalog[key].slot)?catalog[key].slot:keys.indexOf(key),archivedAt:archivedAt(key),pending:typeof pending[key]==='string'?pending[key].slice(0,480):null,state,sessionState:state,completion,checkedAt,
      owners:activeOwners(state,owners?.[key],now),
      infinityProgress:progress.current,infinityHistoryCount:progress.history.length,normandyProgress:histories[key]?.events??[],
      review:state==='idle'&&a&&!a.acked?{attempt:a.attempt,at:a.at}:undefined};
  })});
}
let lastPayload='';
setInterval(()=>{
  if(!clients.size)return;
  const body=snapshot();
  if(body!==lastPayload) {
    lastPayload=body;
    for(const client of clients)if(!client.destroyed && client.writableLength<65536)client.write('data: '+body+'\n\n');
  }
},750).unref();
const {serveProof}=require('./result-proof.cts');
const proofRoot=path.join(path.dirname(config),'monitoramento-resultados');
const handleReferences=require('./references.cts').referenceHandler(path.join(path.dirname(config),'monitoramento-references'),(key=>key==='SiteLayout'||keys.includes(key)),'http://'+ip+':'+port);
const room=require('../sala/sala.cts').buildRoom({root:path.join(path.dirname(config),'monitoramento-sala'),origin:'http://'+ip+':'+port,exe});
const allowed={'/sala/arte-referencia.png':['perfis-personagens/arte-referencia-sala.png','image/png'],'/sala/avatar/normandy.png':['perfis-personagens/normandy-oficial.png','image/png'],'/sala/avatar/infinity.png':['perfis-personagens/infinity-oficial.png','image/png'],'/monitoramento':['painel/index.html','text/html'],'/hail-nav.css':['dist/painel/hail-nav.css','text/css'],'/sala':['sala/sala.html','text/html'],'/sala.js':['dist/sala/sala.js','text/javascript'],'/sala.css':['dist/sala/sala.css','text/css'],'/axel-preview.js':['dist/painel/axel-preview.js','text/javascript'],'/axel-preview.json':['axel-preview.json','application/json'],'/infinity-sleeve.png':['infinity-sleeve.png','image/png'],'/layout-art.png':['layout-art.png','image/png'],'/layout-neon.css':['dist/painel/layout-neon.css','text/css'],'/':['painel/index.html','text/html'],'/style.css':['dist/painel/style.css','text/css'],'/app.js':['dist/painel/app.js','text/javascript'],'/references.js':['dist/painel/references.js','text/javascript']};
const roadmapEditor=require('./roadmap-stage.cts'),cardTarget=require('./card-target.cts');
const checkStore=require('./checklist-store.cts'),checkRoot=path.join(path.dirname(config),'monitoramento-checks');
const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; media-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'");

  if(req.headers.host===ip+':'+port&&req.method==='GET'&&req.url==='/api/sala/avatar-original'){
    const id=require('./hail-config.cts').get('avatarRound','HAIL_AVATAR_ROUND');
    if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)){res.writeHead(404).end();return;}
    req.url='/api/sala/'+id+'/imagem';room(req,res);return;
  }
  if(req.url==='/api/sala/campainha'&&req.method==='POST'){
   const reply=(code,message)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify({message}));};
   if(req.headers.origin!=='http://'+ip+':'+port||req.headers['x-monitoramento-room']!=='1'){reply(403,'Abre pela Sala das três.');return;}
   req.resume();const bell=require('../sala/sala-mailbox.cts'),root=bell.roomRoot();
   const q=bell.quota(root);
   if(q.connected||q.connection==='authorizing'){reply(200,q.connected?'A campainha já está conectada.':'A autorização do Google já foi aberta.');return;}
   fs.mkdirSync(root,{recursive:true});
   bell.put(path.join(root,'sender.json'),{state:'authorizing',at:Date.now()});
   const child=require('node:child_process').spawn(process.execPath,[path.join(__dirname,'..','sala-sender.cjs')],{windowsHide:true,detached:true,stdio:'ignore'});
   child.on('error',()=>bell.put(path.join(root,'sender.json'),{state:'failed',at:Date.now()}));child.unref();
   reply(202,'Abri a etapa de autorização do Google. Usa a mesma conta da campainha antiga.');return;
  }
  if(req.headers.host===ip+':'+port&&(req.url==='/api/sala'||req.url.split('?')[0]==='/api/sala/memoria'||req.url.split('?')[0]==='/api/sala/contexto'||req.url.split('?')[0]==='/api/sala/contexto/envio'||/^\/api\/sala\/[a-f0-9-]{36}\/imagem$/.test(req.url))){room(req,res);return;}
  if(req.headers.host!==ip+':'+port){res.writeHead(403).end();return;}
  if(req.url.startsWith('/api/result-proof/')){void serveProof(proofRoot,keys,req,res);return;}
  if(req.url.startsWith('/api/references/')){void handleReferences(req,res);return;}
  const archiveAction=req.url.match(/^\/api\/projects\/([A-Za-z]+)\/(archive|restore)$/);
  if(archiveAction&&req.method==='POST'){
    const reply=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
    if(req.headers.origin!=='http://'+ip+':'+port||req.headers['x-monitoramento-project']!=='1'){
      reply(403,{error:'Origem não permitida.'});return;
    }
    req.resume();
    const [,key,action]=archiveAction;
    if(!keys.includes(key)){reply(404,{error:'Projeto não encontrado.'});return;}
    const stamp=action==='archive'?(archivedAt(key)??Date.now()):null;
    const row={...catalog[key],archivedAt:stamp};

    try{
      saveCatalog({...catalog,[key]:row});
      catalog[key]=row;
      reply(200,{key,archivedAt:stamp});
    }catch(e){console.error('Arquivo de cartões:',e.code??e.name);reply(500,{error:'Não foi possível salvar a mudança.'});}
    return;
  }
  if(req.url==='/api/projects/pick'&&req.method==='POST'){
    const reply=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
    if(req.headers.origin!=='http://'+ip+':'+port||req.headers['x-monitoramento-picker']!=='1'){
      reply(403,{error:'Origem não permitida.'});return;
    }
    req.resume();
    void pickProjectFolder().then(async dir=>{
      if(!dir)return reply(200,{cancelled:true});
      if(!/^[a-z]:[\\/]/i.test(dir))return reply(400,{error:'Escolha uma pasta local do Windows.'});
      const info=await inspectProject(dir);
      const duplicate=keys.find(key=>norm(catalog[key].dir)===norm(dir));
      reply(200,{dir,...info,alreadyAdded:!!duplicate});
    }).catch(e=>reply(409,{error:e.message}));
    return;
  }
  const binding=req.url.match(/^\/api\/projects\/([A-Za-z]+)\/binding$/);
  if(binding&&req.method==='GET'){
    const key=binding[1];
    if(!keys.includes(key)){res.writeHead(404).end();return;}
    const {dir,name,id}=catalog[key];
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify({dir,name:name??labels[key],session:id??''}));return;
  }
  if((req.url==='/api/projects'||binding)&&req.method==='POST'){
    const reply=(status,val)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(val));};
    if(req.headers.origin!=='http://'+ip+':'+port||!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')){reply(403,{error:'Origem não permitida.'});return;}
    const chunks=[];let len=0,aborted=false;
    req.on('error',()=>{aborted=true;});
    req.on('data',chunk=>{
      if(aborted)return;
      len+=chunk.length;
      if(len>4096){aborted=true;reply(413,{error:'Cadastro muito grande.'});return;}
      chunks.push(chunk);
    });
    req.on('end',async()=>{
      if(aborted)return;
      let entry,input;
      const previous=binding?.[1]??null;
      let correction=false;
      try{
        input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if(previous&&(!keys.includes(previous)||archivedAt(previous)))return reply(404,{error:'Card ativo não encontrado.'});
        if(previous&&!['correct','replace'].includes(input?.mode))return reply(400,{error:'Escolha como trocar o projeto.'});
        correction=previous&&input.mode==='correct';
        entry=addProject(catalog,input,undefined,undefined,correction?previous:null);
      }
      catch(e){return reply(400,{error:e instanceof SyntaxError?'Cadastro inválido.':e.message});}
      try{
        const previousRow=previous?catalog[previous]:null;
        const info=await inspectProject(entry.row.dir);
        if(entry.row.id&&!await read(entry.row))return reply(400,{error:'Essa sessão não está vinculada à pasta selecionada no OpenCode.'});
        if(previous&&(catalog[previous]!==previousRow||archivedAt(previous)))return reply(409,{error:'O card mudou. Abre a troca de novo.'});
        if(correction&&(projects[previous].state==='busy'||activeOwners(projects[previous].state,currentOwners()[previous],Date.now()).includes('Infinity')))return reply(409,{error:'O projeto está em andamento. Espera a rodada terminar para corrigir o vínculo.'});
        if(keys.some(key=>!(correction&&key===previous)&&norm(catalog[key].dir)===norm(entry.row.dir)&&(catalog[key].id===entry.row.id||!entry.row.id||!catalog[key].id)))
          return reply(400,{error:'Essa pasta ou sessão já está no painel.'});
        entry.row.name=entry.row.name||info.displayName;
        entry.row.scope=info.scope;
        if(correction){entry.key=previous;entry.row={...previousRow,...entry.row};}
        if(previous&&!correction)entry.row.slot=Number.isSafeInteger(previousRow.slot)?previousRow.slot:keys.indexOf(previous);
        const next={...catalog,[entry.key]:entry.row};
        if(previous&&!correction)next[previous]={...previousRow,archivedAt:Date.now()};
        saveCatalog(next);
        if(previous&&!correction)catalog[previous]=next[previous];
        contexts[entry.key]={git:info.git,checked:Date.now()};
      }catch(e){console.error('Cadastro local:',e.code??e.name);return reply(500,{error:'Não foi possível salvar o projeto.'});}
      catalog[entry.key]=entry.row;
      labels[entry.key]=entry.row.name;
      projects[entry.key]={name:entry.row.name,state:entry.row.id?'waiting':'unlinked'};
      if(!correction)keys.push(entry.key);
      reply(201,{key:entry.key});
    });
    return;
  }






  const voice=req.url.match(/^\/api\/projects\/([A-Za-z0-9_-]{1,48})\/normandy-voice$/);
  if(voice&&req.method==='POST'){
    const key=voice[1],reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
    if(req.headers.origin!=='http://'+ip+':'+port||req.headers['x-monitoramento-project']!=='1'){reply(403,{});return;}
    req.resume();
    if(!keys.includes(key)||archivedAt(key)){reply(404,{message:'Card ativo não encontrado.'});return;}
    const project=catalog[key];
    if(!project.id){reply(404,{message:'Este card não tem sessão da Normandy vinculada.'});return;}
    void (async()=>{
      const sample=await read(project);
      if(!sample)return reply(503,{message:'Não consegui consultar a sessão.'});
      if(sample.busy>sample.idle)return reply(409,{message:'A Normandy ainda está respondendo.'});
      const rows=await read(project,true);
      if(catalog[key]!==project||archivedAt(key))return reply(409,{message:'O vínculo do card mudou.'});
      if(!rows)return reply(503,{message:'Não consegui carregar a resposta.'});
      const result=require('./normandy.cts').completedReply(rows,sample.busy,sample.idle);

      if(!result)return reply(404,{message:'A última rodada não tem resposta concluída para ouvir.'});
      try {
        const {wav,provider}=await require('./normandy-azure-voice.cts').renderNormandyVoice(result.text);
        if(res.destroyed)return;
        if(catalog[key]!==project||archivedAt(key))return reply(409,{message:'O vínculo do card mudou.'});
        res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':wav.length,'Cache-Control':'no-store','X-Normandy-Clipped':result.clipped?'1':'0','X-Normandy-Voice':provider});
        res.end(wav);
      }catch{if(!res.destroyed)reply(503,{message:'A voz brasileira do Windows não ficou disponível. Tenta novamente.'});}
    })().catch(()=>reply(503,{message:'Não consegui carregar a resposta agora.'}));
    return;
  }
  const openDest=req.url.match(/^\/api\/projects\/([A-Za-z0-9_-]{1,48})\/open$/);
  if(openDest&&keys.includes(openDest[1])&&['GET','POST'].includes(req.method)){
    const key=openDest[1],dir=catalog[key].dir;
    const reply=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
    const opening=req.method==='POST';
    if(opening&&(req.headers.origin!=='http://'+ip+':'+port||req.headers['x-monitoramento-project']!=='1'||archivedAt(key))){reply(403,{message:'Abra o destino pelo card ativo do Monitoramento.'});return;}
    req.resume();
    void (opening?cardTarget.openCard(dir):cardTarget.makePlan(dir).then(x=>({mode:x.mode,label:x.label}))).then(result=>reply(200,result),error=>reply(409,{message:error.code?'Não consegui abrir o destino vinculado. Confira a pasta e o executável.':error.message}));
    return;
  }
  const checks=req.url.match(/^\/api\/projects\/([A-Za-z0-9_-]{1,48})\/checks$/);
  if(checks&&keys.includes(checks[1])&&['GET','POST'].includes(req.method)){
    const key=checks[1],binding=cardTarget.docBinding(key,catalog[key].dir),reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
    if(req.method==='GET'){try{reply(200,checkStore.readChecks(checkRoot,binding.key,binding.dir));}catch{reply(500,{});}return;}
    if(req.headers.origin!=='http://'+ip+':'+port||req.headers['x-monitoramento-project']!=='1'||req.headers['content-type']!=='application/json'||archivedAt(key)){reply(403,{});return;}
    void (async()=>{try{const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>2048){reply(413,{});return;}chunks.push(chunk);}
      reply(200,checkStore.writeCheck(checkRoot,binding.key,binding.dir,JSON.parse(Buffer.concat(chunks).toString('utf8'))));
    }catch(e){reply(e instanceof SyntaxError||e.code==='EINVAL'?400:e.code==='EFBIG'?413:500,{});}})();return;
  }
  if(req.method!=='GET'){res.writeHead(403).end();return;}
  const roadmap=req.url.match(/^\/api\/projects\/([A-Za-z0-9_-]{1,48})\/(roadmap|checklist)$/);
  if(roadmap&&keys.includes(roadmap[1])){
    const send=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
    const dir=cardTarget.docBinding(roadmap[1],catalog[roadmap[1]].dir).dir;
    void roadmapEditor.readRoadmap(dir,roadmap[2]==='checklist'?'CHECKLIST.md':'ROADMAP.md').then(r=>{const markdown=r.text.replace(/^\uFEFF/,'');send(200,{markdown,version:r.version,stages:roadmapEditor.stages(markdown).map(({id,line,endLine,title,number,total,depth,start,end})=>({id,line,endLine,title,number,total,depth,start,end}))});},e=>send(({ENOENT:404,ENOTDIR:404,EFBIG:413,EBUSY:409,EINVAL:400})[e.code]||500,{}));return;
  }
  if(req.url==='/api/status'){
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
    res.end(snapshot());return;
  }
  const history=req.url.match(/^\/api\/infinity-history\/([A-Za-z]+)$/);
  if(history&&keys.includes(history[1])){
    const {history:rounds}=groupProgress(currentOwners()[history[1]]);
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify({rounds}));return;
  }
  if(req.url==='/api/live'){
    if(clients.size>=24){res.writeHead(503).end();return;}
    res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8'});
    res.write('retry: 2000\ndata: '+snapshot()+'\n\n');
    clients.add(res);res.on('close',()=>clients.delete(res));return;
  }
    if(!Object.hasOwn(allowed,req.url)){res.writeHead(404).end();return;}
  const [file,mime]=allowed[req.url];
  fs.readFile(path.join(__dirname,'..',file),(error,data)=>{if(error){res.writeHead(500).end();return;}let body=mime==='text/html'?require('./hail-navigation.cts').withNavigation(data.toString('utf8'),req.url):data;
   if(req.url==='/sala'&&typeof body==='string'){
    const profileDir=path.join(__dirname,'..','perfis-personagens');
    const missing=['normandy','infinity'].filter(k=>!fs.existsSync(path.join(profileDir,k+'-oficial.png')));
    const classes=missing.map(k=>'no-portrait-'+k);
    if(!fs.existsSync(path.join(profileDir,'arte-referencia-sala.png')))classes.push('no-reference-art');
    if(classes.length)body=body.replace('class="room-shell"','class="room-shell '+classes.join(' ')+'"');
    if(missing.length)body=body.replace(/<img src="\/sala\/avatar\/(normandy|infinity)\.png"[^>]*>/g,(tag,k)=>missing.includes(k)?'':tag);
   }res.writeHead(200,{'Content-Type':mime.startsWith('image/')?mime:mime+'; charset=utf-8'}).end(body);});
});
server.listen(port,ip,()=>{console.log('Hail em http://'+ip+':'+port);void refresh();});
