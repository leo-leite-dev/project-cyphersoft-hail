'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const validSession=id=>typeof id==='string' && /^ses_[a-zA-Z0-9]{1,96}$/.test(id);
const absoluteDrive=p=>typeof p==='string' && /^[a-z]:[\\/]/i.test(p) && !/[\u0000-\u001f]/.test(p) && p.length<=600;
const normalize=p=>path.win32.normalize(p).replace(/[\\/]+$/,'').toLowerCase();
const order=['Silent','Baita','UDJ','Axel','RaceHub'];
function catalogEntries(catalog){
 const names=[...order,...Object.keys(catalog).filter(k=>/^Project[a-p]{16}$/.test(k))];
 return names.filter(key=>{
   const p=catalog[key];
   return absoluteDrive(p?.dir)&&(order.includes(key)?(!p.id||validSession(p.id)):typeof p.name==='string'&&p.name.length>0&&p.name.length<=80&&(!p.id||validSession(p.id)));
 });
}
function addProject(catalog:Record<string,{dir:string;id?:string|null}>,input,resolve=fs.realpathSync,stat=fs.statSync,replacing=null){
 const name=typeof input?.name==='string'?input.name.trim():'';
 const dir=typeof input?.dir==='string'?input.dir.trim().replace(/^"|"$/g,''):'';
 const id=typeof input?.session==='string'?input.session.trim():'';
 if(name.length>80||/[\u0000-\u001f]/.test(name))throw Error('O nome opcional deve ter até 80 caracteres.');
 if(!absoluteDrive(dir))throw Error('Informe o caminho completo de uma pasta local.');
 if(id&&!validSession(id))throw Error('O ID da sessão deve começar com ses_.');
 let real;
 try{real=resolve(dir);if(!absoluteDrive(real)||!stat(real).isDirectory()||normalize(real).length<4)throw Error();}catch{throw Error('Não encontrei essa pasta local no PC.');}
 if(!replacing&&Object.keys(catalog).length>=60)throw Error('O painel já atingiu o limite de projetos locais.');
 if(Object.entries(catalog).some(([k,row])=>k!==replacing&&absoluteDrive(row?.dir)&&normalize(row.dir)===normalize(real)&&(String(row.id||'')===id||!id||!row.id)))
  throw Error('Essa pasta ou sessão já está no painel.');
 const key='Project'+crypto.randomBytes(8).toString('hex').replace(/\d/g,n=>String.fromCharCode(103+Number(n)));
 return {key,row:{name,dir:real,id:id||null}};
}
module.exports={validSession,catalogEntries,addProject};