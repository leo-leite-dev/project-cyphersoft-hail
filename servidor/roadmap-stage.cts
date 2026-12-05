'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const limit=128*1024;
const digest=buffer=>crypto.createHash('sha256').update(buffer).digest('hex');
function outline(text){
 const lines=text.match(/[^\r\n]*(?:\r\n|\n|\r|$)/g).filter(Boolean);
 const heads=[];let offset=0,fence=null;
 for(let i=0;i<lines.length;i++){
  const line=lines[i].replace(/[\r\n]+$/,'').replace(i===0?/^\uFEFF/:/$^/,'');
  const f=line.match(/^ {0,3}(\x60{3,}|~{3,})(.*)$/);
  if(fence){if(f&&f[1][0]===fence[0]&&f[1].length>=fence.length&&!f[2].trim())fence=null;}
  else if(f)fence=f[1];
  else{
   const h=line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*$/);
   if(h)heads.push({line:i,title:h[2],depth:h[1].length,offset,start:offset+lines[i].length});
  }
  offset+=lines[i].length;
 }
 return {heads,lines,fence};
}
function stages(text){
 const {heads,lines}=outline(text);
 return heads.flatMap((h,i)=>{
  const match=h.title.match(/^(?:(?:\d+\.\s+)?Etapa\s+)?(\d{1,2})\/(\d{1,2})(?=\s|[:—–-]|$)/i);
  if(!match||h.depth<2||h.depth>3||+match[1]<1||+match[1]>+match[2])return [];
  const next=heads.slice(i+1).find(x=>x.depth<=h.depth);
  return [{...h,id:String(h.line),number:+match[1],total:+match[2],end:next?.offset??text.length,endLine:next?.line??lines.length}];
 });
}
function replaceStage(text,id,body){
 const stage=stages(text).find(s=>s.id===id);
 if(!stage||typeof body!=='string'||body.includes('\0')||Buffer.byteLength(body)>limit)throw Object.assign(Error('Etapa ou texto inválido.'),{code:'EINVAL'});
 const parsed=outline(body);
 if(parsed.fence||parsed.heads.some(h=>h.depth<=stage.depth))throw Object.assign(Error('Use subtítulos menores que o título da etapa e feche os blocos de código.'),{code:'EINVAL'});
 const old=text.slice(stage.start,stage.end);
 const newline=old.match(/\r\n|\n|\r/)?.[0]??text.match(/\r\n|\n|\r/)?.[0]??'\n';
 if(old.replace(/\r\n|\r/g,'\n')===body.replace(/\r\n|\r/g,'\n'))return text;
 const before=text.slice(0,stage.start), after=text.slice(stage.end);
 let replacement=body.replace(/\r\n|\r|\n/g,newline);
 if(replacement&&before&&!/[\r\n]$/.test(before))replacement=newline+replacement;
 if(after&&replacement&&!/[\r\n]$/.test(replacement))replacement+=newline;
 return before+replacement+after;
}
async function readRoadmap(dir,name='ROADMAP.md'){
 if(!['ROADMAP.md','CHECKLIST.md'].includes(name))throw Object.assign(Error('Documento inválido.'),{code:'EINVAL'});
 const root=await fs.realpath(dir), target=path.join(root,name),actual=await fs.realpath(target);
 const bad=()=>Object.assign(Error('Roadmap indisponível.'),{code:'ENOENT'});
 if(path.relative(root,actual).toLowerCase()!==name.toLowerCase())throw bad();
 const desc=await fs.open(actual,'r');
 try{
  const stat=await desc.stat();
  if(!stat.isFile()||stat.nlink!==1)throw bad();
  if(stat.size>limit)throw Object.assign(Error('Arquivo grande demais.'),{code:'EFBIG'});
  const data=Buffer.alloc(stat.size+1);
  const {bytesRead}=await desc.read(data,0,data.length,0);
  if(bytesRead!==stat.size)throw Object.assign(Error('O arquivo mudou. Recarregue.'),{code:'EBUSY'});
  const buffer=data.subarray(0,bytesRead),text=buffer.toString('utf8');
  if(!Buffer.from(text).equals(buffer))throw Object.assign(Error('O roadmap precisa estar em UTF-8.'),{code:'EINVAL'});
  return { actual,text, version:digest(buffer),mode:stat.mode };
 }finally{await desc.close();}
}
const writes=new Set();
async function saveStage(dir,input){
 if(typeof input?.version!=='string'||!/^[a-f0-9]{64}$/.test(input.version)||typeof input.id!=='string')throw Object.assign(Error('Pedido inválido.'),{code:'EINVAL'});
 const item=await readRoadmap(dir), conflict=()=>Object.assign(Error('O roadmap mudou. Reabra a etapa antes de salvar.'),{code:'EBUSY'});
 if(item.version!==input.version||writes.has(item.actual))throw conflict();
 const next=replaceStage(item.text,input.id,input.body);
 if(next===item.text)return {changed:false};
 if(Buffer.byteLength(next)>limit)throw Object.assign(Error('O roadmap ficou grande demais.'),{code:'EFBIG'});
 writes.add(item.actual);const tmp=item.actual+'.monitor-'+crypto.randomUUID()+'.tmp';
 try{
  await fs.writeFile(tmp,next,{encoding:'utf8',flag:'wx',mode:item.mode});
  const current=await readRoadmap(dir);if(current.actual!==item.actual||current.version!==item.version)throw conflict();
  await fs.rename(tmp,item.actual);
  return {changed:true};
 }finally{writes.delete(item.actual);await fs.rm(tmp,{force:true}).catch(()=>{});}
}
module.exports={stages,replaceStage,readRoadmap,saveStage,limit};
