'use strict';
const f=require('node:fs/promises'),p=require('node:path').win32;
const {execFile,spawn}=require('node:child_process'),{promisify}=require('node:util'),run=promisify(execFile);
const {get}=require('./hail-config.cts'); const root=get('riffshotRoot','HAIL_RIFFSHOT_ROOT'),dj=get('youDjDir','HAIL_YOUDJ_DIR');
const known=new Map([
 [norm(root+'-CarSelection'),{mode:'game',marker:'quick-vehicle-shop.local',label:'Garagem / seleção de carros'}],
 [norm(root+'-RaceHub'),{mode:'game',marker:'quick-race-hub.local',label:'Race Hub pós-loja'}],
 [norm(dj),{mode:'editor',label:'YouDJ · main no VS Code'}]
]);
function norm(x){return p.normalize(x||'.').replace(/[\\\/]+$/,'').toLowerCase();}
function local(dir){return typeof dir==='string'&&/^[A-Za-z]:[\\/]/.test(dir)&&!dir.includes('\0');}
function plan(dir){
 if(!local(dir))return null;
 const config=known.get(norm(dir));
 return config?{...config,dir:p.normalize(dir)}:{mode:'folder',dir:p.normalize(dir),label:'Pasta vinculada'};
}
function docBinding(key,dir){
 if(root&&local(dir)&&[root,...['CarSelection','RaceHub','Performance','Vehicles'].map(x=>root+'-'+x)].some(x=>norm(x)===norm(dir)))return{key:'RiffshotV2',dir:root};
 return{key,dir};
}
async function readExecutable(base,file){
 const target=p.join(base,file);const real=await f.realpath(target);
 if(norm(real)!==norm(target)||(await f.stat(real)).isFile()!==true)throw Error('Executável fora do destino esperado.');
 return real;
}
type LaunchPlan={mode:string;label:string;dir:string;exe:string;runtime?:string;marker?:string};
async function makePlan(dir):Promise<LaunchPlan>{
 const x=plan(dir);
 if(!x)throw Error('Vincule uma pasta no card antes de abrir.');
 const actual=await f.realpath(x.dir);if(!(await f.stat(actual)).isDirectory())throw Error('A pasta vinculada não foi encontrada.');
 if(norm(actual)!==norm(x.dir))throw Error('A pasta é um atalho para outro destino. Confira o vínculo do card.');
 if(x.mode==='game'){
  const runtime=p.join(actual,'bin','Release'),real=await f.realpath(runtime);
  if(norm(real)!==norm(runtime))throw Error('A pasta do executável aponta para outro destino.');
  const exe=await readExecutable(real,'RRR3d.exe'), dll=await readExecutable(real,'Rock3dGame.dll');
  if((await f.stat(dll)).size>64*1024*1024)throw Error('Não consegui verificar o atalho deste build.');
  const bytes=await f.readFile(dll);if(!bytes.includes(Buffer.from(x.marker)))throw Error('O build deste card não tem a entrada direta configurada.');
  return {...x,dir:actual,runtime:real,exe};
 }
 if(x.mode==='editor'){
  const {stdout}=await run('git.exe',['-C',actual,'branch','--show-current'],{timeout:5000,windowsHide:true});
  if(stdout.trim()!=='main')throw Error('O YouDJ não está na main. Nenhuma branch foi trocada.');
  const vs=p.join(process.env.LOCALAPPDATA,'Programs','Microsoft VS Code');
  return {...x,dir:actual,exe:await readExecutable(vs,'Code.exe')};
 }
 return {...x,dir:actual,exe:p.join(process.env.SystemRoot||'C:\\Windows','explorer.exe')};
}
function power(code){return run(p.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',code],{timeout:10000,windowsHide:true});}
async function games(){
 const {stdout}=await power("$ErrorActionPreference='Stop'; @(Get-CimInstance Win32_Process -Filter \"Name = 'RRR3d.exe'\" | Select-Object ProcessId,ExecutablePath) | ConvertTo-Json -Compress");
 const parsed=stdout.trim()?JSON.parse(stdout):[];
 if(!Array.isArray(parsed)||parsed.some(x=>!x.ExecutablePath||!Number.isSafeInteger(x.ProcessId)))throw Error('Não consegui verificar as instâncias abertas com segurança.');
 return parsed;
}
function openApp(exe,args,dir){
 return new Promise((resolve,reject)=>{
  const child=spawn(exe,args,{cwd:dir,detached:true,windowsHide:false,stdio:'ignore'});
  child.once('error',reject);child.once('spawn',()=>{child.unref();resolve(child.pid);});
 });
}
const launching=new Set();
async function openCard(dir){
 const key=norm(dir);if(launching.has(key))return{message:'Já estou abrindo este destino.'};
 launching.add(key);
 try{
  const x=await makePlan(dir);
  if(x.mode==='game'){
   const active=(await games()).find(proc=>norm(proc.ExecutablePath)===norm(x.exe));
   if(active){
    let focused=false;
    try{const {stdout}=await power("(New-Object -ComObject WScript.Shell).AppActivate("+active.ProcessId+")");focused=/^true$/im.test(stdout.trim());}catch{}
    return {message:focused?'Janela existente trazida à frente.':'Esse executável já está aberto. Use Alt+Tab para voltar a ele.',pid:active.ProcessId};
   }
   for(const flag of ['quick-vehicle-shop.local','quick-pilot-selection.local','quick-race-hub.local']){
    if(flag===x.marker)continue;
    try{await f.lstat(p.join(x.runtime,flag));throw Error('Há outro atalho ativo neste mesmo runtime. Nenhuma mudança foi feita.');}catch(e){if(e.code!=='ENOENT')throw e;}
   }
   const marker=p.join(x.runtime,x.marker);
   try{await f.writeFile(marker,'',{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;const stat=await f.lstat(marker);if(stat.isSymbolicLink()||!stat.isFile())throw Error('Marcador de destino inválido.');}
   const pid=await openApp(x.exe,[],x.runtime);
   return {message:'Executável iniciado para '+x.label+'.',pid};
  }
  await openApp(x.exe,x.mode==='editor'?['--new-window',x.dir]:[x.dir],x.dir);
  return {message:x.mode==='editor'?'Pasta da main do YouDJ enviada ao VS Code.':'Pasta vinculada aberta no Explorador.'};
 }finally{launching.delete(key);}
}
module.exports={plan,docBinding,makePlan,openCard};
