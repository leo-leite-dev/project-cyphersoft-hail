
'use strict';
const fs=require('node:fs'),path=require('node:path');
const MAX=6,WINDOW=3600000;
const codeRE=/^[A-F0-9]{32}$/;
const {base}=require('../servidor/hail-config.cjs');
const roomRoot=()=>path.join(base(),'monitoramento-sala');
const queueRoot=root=>path.join(root,'avisos');
function fromCode(c){if(!codeRE.test(c))throw Error('CÓDIGO_INVÁLIDO');return c.toLowerCase().replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5');}
function checkedCode(id){const c=id.replace(/-/g,'').toUpperCase();if(fromCode(c)!==id)throw Error('ID_INVÁLIDO');return c;}
function read(file){try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch{return null;}}
function put(file,obj){const tmp=file+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,JSON.stringify(obj),'utf8');fs.renameSync(tmp,file);}
function bellFile(root,c){fromCode(c);return path.join(queueRoot(root),c+'.json');}
function notices(root){const d=queueRoot(root);if(!fs.existsSync(d))return [];return fs.readdirSync(d).filter(s=>/^[A-F0-9]{32}\.json$/.test(s)).map(s=>read(path.join(d,s))).filter(Boolean);}
function quota(root,now=Date.now()){
 const used=notices(root).filter(n=>Number.isSafeInteger(n.at)&&n.at>now-WINDOW&&n.at<=now&&n.state!=='failed').map(n=>n.at).sort((a,b)=>a-b);
 const status=read(path.join(root,'sender.json'));
 const connected=status?.state==='ready'&&status.at>now-20000&&status.at<=now;
 return {limit:MAX,remaining:Math.max(0,MAX-used.length),nextAt:used.length?used[0]+WINDOW:null,connected,connection:connected?'ready':status?.state==='authorizing'&&status.at>now-300000?'authorizing':status?.state==='failed'?'failed':'off'};
}
function reserve(root,id,now=Date.now()){
 const q=quota(root,now);
 if(!q.connected)return {state:'not_connected'};
 if(!q.remaining)return {state:'limit'};
 fs.mkdirSync(queueRoot(root),{recursive:true});
 const c=checkedCode(id);
 fs.writeFileSync(bellFile(root,c),JSON.stringify({code:c,id,at:now,state:'queued'}),{flag:'wx'});
 return {state:'queued'};
}
function receipt(root,id){const c=checkedCode(id);return read(bellFile(root,c));}
function answer(root,id){return read(path.join(root,id,'infinity.json'));}
function visible(root,r){
 const a=answer(root,r.id);if(a?.id===r.id&&typeof a.text==='string')return {state:'done',text:a.text};
 const n=receipt(root,r.id);
 return n?{state:n.state==='sent'?'sent':n.state==='sending'?'queued':n.state}:r.infinity;
}
function verified(root,c){
 const id=fromCode(c),n=read(bellFile(root,c)),r=read(path.join(root,id,'round.json')),now=Date.now();
 if(n?.code!==c||n.id!==id||n.state!=='sent'||!Number.isSafeInteger(n.sentAt)||n.sentAt>now||n.sentAt<now-1800000)throw Error('AVISO_NAO_VALIDADO');
 const ctx=require('./sala-contexto-envio.cjs').inspect(root,id,n);
 if(ctx)return ctx;
 if(r?.id!==id||r.at!==n.roundAt&&n.roundAt!==undefined)throw Error('AVISO_NAO_VALIDADO');
 const recall=require("./sala-memoria.cjs").select(root,r.text,r.at); return {id,text:r.text,mime:r.mime,normandy:r.normandy,history:recall.context,answered:!!answer(root,id),imagePath:r.mime?path.join(root,id,r.mime==='image/png'?'input.png':'input.jpg'):recall.historicalImage?.imagePath??null,previousImageId:r.mime?null:recall.historicalImage?.id??null};
}
module.exports={roomRoot,base,notices,read,put,bellFile,reserve,quota,visible,verified};
function runCli(){
 (async()=>{
 const [cmd,c]=process.argv.slice(2),root=roomRoot(),job=verified(root,c);
 if(cmd==='inspect'){console.log(JSON.stringify(job));return;}
 if(cmd==='ack-context'){
  if(job.kind!=='call-context'||job.answered)throw Error('CONTEXTO_INVALIDO_OU_DUPLICADO');
  require('./sala-contexto-envio.cjs').ack(root,job.id,job.mode);
  console.log('CONTEXTO_RECEBIDO');return;
 }
 if(cmd!=='reply'||job.kind==='call-context')throw Error('COMANDO_INVALIDO');
 let raw='';for await(const chunk of process.stdin){raw+=chunk;if(raw.length>10000)throw Error('RESPOSTA_LONGA');}
 const data=JSON.parse(raw.replace(/^\uFEFF/,''));const text=typeof data.text==='string'?data.text.trim():'';
 if(job.answered||!text||text.length>3500)throw Error('RESPOSTA_INVALIDA_OU_DUPLICADA');
 fs.writeFileSync(path.join(root,job.id,'infinity.json'),JSON.stringify({id:job.id,text}),{flag:'wx',encoding:'utf8'});
 console.log('RESPOSTA_SALVA');
 })().catch(e=>{console.error(e.message);process.exitCode=1});
}
module.exports.runCli=runCli;
if(require.main===module)runCli();
