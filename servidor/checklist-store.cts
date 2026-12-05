'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');

const actors=new Set(['normandy','infinity','leo','team','unknown']), fields=new Set(['owner','doneBy']);
function clean(item){
 const out: { base?:boolean;checked?:boolean;owner?:string;doneBy?:string }={};
 if(typeof item?.base==='boolean'&&typeof item?.checked==='boolean'){out.base=item.base;out.checked=item.checked;}
 for(const k of fields)if(actors.has(item?.[k]))out[k]=item[k];
 return out;
}
const valid=id=>typeof id==='string'&&/^[a-f0-9]{16}$/.test(id);
const location=(root,key,dir)=>path.join(root,crypto.createHash('sha256').update(JSON.stringify([key,dir])).digest('hex')+'.json');
function readChecks(root,key,dir){
 const p=location(root,key,dir);
 try{if(fs.statSync(p).size>524288)throw Error('Checklist excede o limite.');
 const v=JSON.parse(fs.readFileSync(p,'utf8'));if(!v||Array.isArray(v)||typeof v!=='object')throw Error('Checklist inválido.');
 return Object.fromEntries(Object.entries(v).filter(([id])=>valid(id)).map(([id,item])=>[id,clean(item)]).filter(([,item])=>Object.keys(item).length));
 }catch(e){if(e.code==='ENOENT')return {};throw e;}
}
function writeCheck(root,key,dir,item){
 const validAction=item?.change===undefined?typeof item?.base==='boolean'&&typeof item?.checked==='boolean':fields.has(item.change)&&actors.has(item.actor);
 if(!valid(item?.id)||!validAction)throw Object.assign(Error('Marcação inválida.'),{code:'EINVAL'});
 const state=readChecks(root,key,dir), row={...state[item.id]};
 if(item.change)row[item.change]=item.actor;
 else if(item.base===item.checked){delete row.base;delete row.checked;}
 else{row.base=item.base;row.checked=item.checked;}
 if(Object.keys(row).length)state[item.id]=row;else delete state[item.id];
 if(Object.keys(state).length>4000)throw Object.assign(Error('Limite de registros atingido.'),{code:'EFBIG'});
 fs.mkdirSync(root,{recursive:true});
 const p=location(root,key,dir),tmp=p+'.'+crypto.randomUUID()+'.tmp';
 try{fs.writeFileSync(tmp,JSON.stringify(state),{flag:'wx'});fs.renameSync(tmp,p);}
 finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
 return {ok:true};
}
module.exports={readChecks,writeCheck};
