'use strict';
const fs=require('node:fs'),p=require('node:path');
const idRE=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const read=(f)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'));}catch{return null;}};
const clip=(x,n)=>typeof x==='string'?x.slice(0,n):'';
const done=x=>x?.state==='done'?clip(x.text,3500):'';
function entry(root,id){
 if(typeof id!=='string'||!idRE.test(id))return null;
 const dir=p.join(root,id);
 if(!fs.lstatSync(dir,{throwIfNoEntry:false})?.isDirectory())return null;
 const r=read(p.join(dir,'round.json'));
 if(r?.id!==id||!Number.isSafeInteger(r.at))return null;
 const i=read(p.join(dir,'infinity.json'));
 const mime=['image/png','image/jpeg'].includes(r.mime)?r.mime:null;
 const file=mime?p.join(dir,mime==='image/png'?'input.png':'input.jpg'):null;
 const imagePath=file&&fs.lstatSync(file,{throwIfNoEntry:false})?.isFile()?file:null;
 return {id,at:r.at,leo:clip(r.text,1800),normandy:done(r.normandy),infinity:i?.id===id?clip(i.text,3500):'',replicaNormandy:done(read(p.join(dir,'exchange.json'))),mime:imagePath?mime:null,imagePath};
}
function all(root,before=Infinity){
 if(!fs.existsSync(root))return [];
 return fs.readdirSync(root,{withFileTypes:true}).filter(x=>x.isDirectory()&&idRE.test(x.name)).map(x=>entry(root,x.name)).filter(x=>x&&x.at<before).sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
}
const normalize=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const stop=new Set('qual quais como que quem para voce pelo pelo isso esse essa desta dessa deste deste este esta meu minha teu tua dele dela quando pode quero favor sala tres foto imagem imagens anexo conversa'.split(' '));
function terms(query){
 const a=normalize(query).match(/[a-z0-9]{3,}/g)||[];
 const out=new Set(a.filter(x=>!stop.has(x)));
 if(/\b(cabelo|avatar|visual|personagem|aparencia)\b/.test(a.join(' ')))for(const s of ['personagem','avatar','roxo','gola','infinito','esquerda','direita'])out.add(s);
 return [...out].slice(0,30);
}
const wantsImage=q=>/\b(imagem|imagens|foto|anexo|print|captura|figura|foto original|retrato)\b/.test(normalize(q));
function ranked(rows,query){
 const words=terms(query), image=wantsImage(query);
 return rows.map(x=>{
  const leo=normalize(x.leo), all=normalize([x.leo,x.normandy,x.infinity,x.replicaNormandy].join(' '));
  const score=words.reduce((s,t)=>s+(leo.includes(t)?3:all.includes(t)?1:0),0);
  return {x,score:score+(image&&x.imagePath?1:0)};
 }).filter(r=>r.score>0).sort((a,b)=>b.score-a.score||b.x.at-a.x.at);
}
function select(root,query,before=Infinity){
 const rows=all(root,before), hits=ranked(rows,query); const ids=new Set();
 const context=[...hits.slice(0,4).map(r=>r.x),...rows.slice(0,3)].filter(r=>!ids.has(r.id)&&ids.add(r.id)).slice(0,5).reverse();
 // An older attachment is sent only when the user asks about an image; explicit current files take precedence.
 const historicalImage=wantsImage(query)?hits.find(r=>r.x.imagePath)?.x??null:null;
 return {context:context.map(r=>({id:r.id,at:r.at,leo:clip(r.leo,500),normandy:clip(r.normandy,500),infinity:clip(r.infinity,500),replicaNormandy:clip(r.replicaNormandy,500),hasImage:!!r.imagePath})),historicalImage};
}
function search(root,query,{before=Infinity,limit=30}={}){
 const rows=all(root,before);
 return (String(query??'').trim()?ranked(rows,query).map(r=>r.x):rows).slice(0,limit);
}
const publicEntry=({imagePath,...r})=>({...r,hasImage:!!imagePath});
module.exports={entry,search,select,publicEntry};
function runCli(){
 const [, ,cmd,...rest]=process.argv, root=require('./sala-mailbox.cts').roomRoot();
 try{
  if(cmd==='search')console.log(JSON.stringify(search(root,rest.join(' '))));
  else if(cmd==='get'){const hit=entry(root,rest[0]);if(!hit)throw Error('RODADA_NAO_ENCONTRADA');console.log(JSON.stringify(hit));}
  else throw Error('Use search [texto] ou get <id da rodada>.');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports.runCli=runCli;
if(require.main===module)runCli();
