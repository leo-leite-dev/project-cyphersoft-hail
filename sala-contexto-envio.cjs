'use strict';
const fs=require('node:fs'),p=require('node:path'),{randomUUID,createHash}=require('node:crypto');
const box=require('./sala-mailbox.cjs'),{callContext}=require('./sala-contexto.cjs');
const isMode=x=>x==='resumo'||x==='geral';
const digest=s=>createHash('sha256').update(s,'utf8').digest('hex');
function revisionFor(context){
 const ids=context.attachments.map(a=>a.id);
 return digest(ids.length?JSON.stringify([context.text,ids]):context.text);
}
const ctxPath=(root,id)=>p.join(root,'contextos-enviados',id+'.json');
const ackPath=(root,id)=>p.join(root,'contextos-enviados',id+'.lido.json');
const idRE=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const code=id=>id.replace(/-/g,'').toUpperCase();
function queue(root,mode,revision,now=Date.now()){
 if(!isMode(mode)||typeof revision!=='string'||!/^[a-f0-9]{64}$/.test(revision))return {status:400,message:'Escolhe e revisa o contexto antes de enviar.'};
 const context=callContext(root,mode), {text,attachments}=context;
 if(revisionFor(context)!==revision)return {status:409,message:'A Sala mudou depois da prévia. Abre o resumo de novo e revisa antes de enviar.'};
 const quota=box.quota(root,now);
 if(!quota.connected)return {status:409,message:'Conecta a campainha da Sala ou usa Copiar.'};
 if(!quota.remaining)return {status:429,message:'Os seis avisos da última hora foram usados. Por enquanto, usa Copiar.'};
 const id=randomUUID(),file=ctxPath(root,id);
 fs.mkdirSync(p.dirname(file),{recursive:true});
 fs.writeFileSync(file,JSON.stringify({id,mode,text,attachmentIds:attachments.map(a=>a.id),at:now}),{encoding:'utf8',flag:'wx'});
 const notice=box.reserve(root,id,now);
 return notice.state==='queued'?{status:202,id,state:'queued'}:{status:409,message:'Não consegui colocar o contexto na fila.'};
}
function state(root,id){
 if(typeof id!=='string'||!idRE.test(id)||box.read(ctxPath(root,id))?.id!==id)return null;
 const receipt=box.read(ackPath(root,id)),n=box.read(box.bellFile(root,code(id)));
 return receipt?.id===id?'received':n?.state||'failed';
}
function inspect(root,id,n){
 if(!idRE.test(id))return null;
 const r=box.read(ctxPath(root,id));
 if(r?.id!==id||!isMode(r.mode)||typeof r.text!=='string'||r.text.length>18000||r.at!==n.at)return null;
 const rows=(r.attachmentIds??[]).slice(0,4);
 const attachments=[];
 for(const imageId of rows){
  const row=require('./sala-memoria.cjs').entry(root,imageId);
  if(row?.imagePath)attachments.push({id:imageId,mime:row.mime,imagePath:row.imagePath});
 }
 return {id,kind:'call-context',mode:r.mode,text:r.text,attachments,missingAttachments:rows.length-attachments.length,answered:state(root,id)==='received'};
}
function ack(root,id,mode){
 if(!idRE.test(id)||box.read(ctxPath(root,id))?.mode!==mode)throw Error('CONTEXTO_INVALIDO');
 fs.writeFileSync(ackPath(root,id),JSON.stringify({id,at:Date.now()}),{encoding:'utf8',flag:'wx'});
}
module.exports={queue,state,inspect,ack,digest,revisionFor};