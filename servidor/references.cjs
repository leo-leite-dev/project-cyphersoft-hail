'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {randomBytes}=require('node:crypto');
const limit=8*1024*1024, maxExtras=8, extrasLimit=16*1024*1024;
const bodyLimit=Math.ceil((2*limit+extrasLimit)/3)*4+16384;
const idPattern=/^\d{13}-[a-f0-9]{12}$/;
function fail(status,message){throw Object.assign(new Error(message),{status});}
function image(value){
  if(typeof value!=='string'||value.length>Math.ceil(limit/3)*4||!/^([A-Za-z0-9+/]+)={0,2}$/.test(value)||value.length%4)fail(400,'Imagem inválida ou maior que 8 MB.');
  const bytes=Buffer.from(value,'base64');
  if(bytes.length>limit||bytes.length<16)fail(400,'Imagem inválida ou maior que 8 MB.');
  const png=bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&bytes.length>=33&&bytes.toString('ascii',12,16)==='IHDR'&&bytes.readUInt32BE(16)>0&&bytes.readUInt32BE(20)>0&&bytes.readUInt32BE(16)*bytes.readUInt32BE(20)<=40000000&&bytes.toString('ascii',bytes.length-8,bytes.length-4)==='IEND';
  const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217;
  if(!png&&!jpeg)fail(400,'Use uma imagem PNG ou JPEG válida.');
  return {bytes,mime:png?'image/png':'image/jpeg'};
}
function attachments(values){
  if(values===undefined)return [];
  if(!Array.isArray(values)||values.length>maxExtras)fail(400,'Envie até 8 arquivos extras.');
  let total=0;
  return values.map((file,index)=>{
    if(typeof file?.name!=='string'||typeof file?.data!=='string')fail(400,'Arquivo extra inválido.');
    const name=file.name.trim();
    if(!name||name.length>200||/[\\/\x00-\x1f\x7f]/.test(name)||name==='.'||name==='..')fail(400,'Nome de arquivo inválido.');
    if(!file.data||file.data.length>Math.ceil(limit/3)*4||file.data.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(file.data))fail(400,'Cada arquivo extra deve ter até 8 MB.');
    const bytes=Buffer.from(file.data,'base64');
    total+=bytes.length;
    if(!bytes.length||bytes.length>limit||total>extrasLimit)fail(400,'Limite: 8 MB por arquivo e 16 MB no total dos extras.');
    return {name,bytes,id:'file-'+(index+1)};
  });
}
async function visibleMeta(folder){
  const meta=JSON.parse(await fs.readFile(path.join(folder,'meta.json'),'utf8'));
  const tombstones=new Set(await fs.readdir(folder));
  return {...meta, images:Object.fromEntries(Object.entries(meta.images||{}).filter(([role])=>!tombstones.has(role+'.removed'))),
    files:(meta.files||[]).filter(f=>!tombstones.has(f.id+'.removed'))};
}

async function list(dir){
  let entries;
  try{entries=await fs.readdir(dir,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return [];throw e;}
  const rows=[];
  for(const e of entries.filter(x=>x.isDirectory()&&idPattern.test(x.name)).sort((a,b)=>b.name.localeCompare(a.name))){
    try{const row=await visibleMeta(path.join(dir,e.name));if(row.note||Object.keys(row.images).length||row.files.length)rows.push(row);}catch(e){if(e.code!=='ENOENT')throw e;}
  }
  return rows;
}
async function jsonBody(req){
  if(Number(req.headers['content-length'])>bodyLimit)fail(413,'O envio excede o limite.');
  let size=0;const chunks=[];
  for await(const chunk of req.iterator({destroyOnReturn:false})){
    size+=chunk.length;if(size>bodyLimit)fail(413,'O envio excede o limite.');chunks.push(chunk);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail(400,'Envio inválido.');}
}
function referenceHandler(root,keys,origin){
  const valid=key=>typeof keys==='function'?keys(key):keys.includes(key);let saving=false;
  return async function handle(req,res){
    const reply=(code,value)=>res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(value));
    const match=req.url.match(/^\/api\/references\/([A-Za-z]+)(?:\/(\d{13}-[a-f0-9]{12})\/(current|target|file-[1-8])(?:\/(preview))?)?$/);
    if(!match||!valid(match[1]))return reply(404,{error:'Projeto ou referência não encontrado.'});
    if(req.headers['sec-fetch-site']==='cross-site')return reply(403,{error:'Abra pelo Monitoramento local.'});
    const [,key,id,role,preview]=match, dir=path.join(root,key);
    if(preview&&!role?.startsWith('file-'))return reply(404,{error:'Prévia indisponível.'});
    try {
      if(req.method==='GET'&&!id)return reply(200,{references:await list(dir)});
      if(req.method==='DELETE'&&id&&!preview){
        if(req.headers.origin!==origin||req.headers['sec-fetch-site']!=='same-origin'||req.headers['x-monitoramento-reference']!=='1')
          return reply(403,{error:'Remova pelo Monitoramento local.'});
        const folder=path.join(dir,id);
        const meta=await visibleMeta(folder);
        if(role.startsWith('file-')?!meta.files.some(f=>f.id===role):!meta.images[role])return reply(404,{error:'Arquivo ausente.'});
        try{await fs.writeFile(path.join(folder,role+'.removed'),String(Date.now()),{flag:'wx'});}
        catch(e){if(e.code!=='EEXIST')throw e;}
        return reply(200,{removed:true});
      }

      if(req.method==='GET'&&id){
        const folder=path.join(dir,id);
        const meta=await visibleMeta(folder);
        if(role.startsWith('file-')){
          const item=meta.files?.find(f=>f.id===role);
          if(!item)return reply(404,{error:'Arquivo ausente.'});
          const bytes=await fs.readFile(path.join(folder,role+'.bin'));
          if(preview){
            let mime;
            try { ({mime}=image(bytes.toString('base64'))); }
            catch { return reply(404,{error:'Prévia indisponível.'}); }
            return res.writeHead(200,{'Content-Type':mime,'Content-Length':bytes.length,
              'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}).end(bytes);
          }
          const filename=encodeURIComponent(item.name.toWellFormed()).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
          return res.writeHead(200,{'Content-Type':'application/octet-stream',
            'Content-Disposition':"attachment; filename*=UTF-8''"+filename,
            'Content-Length':bytes.length,'X-Content-Type-Options':'nosniff',
            'Cross-Origin-Resource-Policy':'same-origin'}).end(bytes);
        }
        const mime=meta.images?.[role];
        if(!['image/png','image/jpeg'].includes(mime))return reply(404,{error:'Imagem ausente.'});
        const bytes=await fs.readFile(path.join(folder,role+'.img'));
        return res.writeHead(200,{'Content-Type':mime,'Content-Length':bytes.length,'Cross-Origin-Resource-Policy':'same-origin'}).end(bytes);
      }
      if(id||req.method!=='POST')return reply(405,{error:'Método indisponível.'});
      if(req.headers.origin!==origin||req.headers['sec-fetch-site']!=='same-origin'||req.headers['content-type']!=='application/json')
        return reply(403,{error:'Envie pelo Monitoramento local.'});
      if(saving)return reply(429,{error:'Há um envio em andamento. Tente de novo.'});
      saving=true;
      try{
        const body=await jsonBody(req);
        const note=typeof body?.note==='string'?body.note.trim():'';
        if(note.length>700)fail(400,'A observação pode ter até 700 caracteres.');
        const extras=attachments(body?.extras);
        if(Boolean(body?.current)!==Boolean(body?.target))fail(400,'Envie os dois prints para comparar, ou só os arquivos extras.');
        if(!body?.current&&!extras.length)fail(400,'Selecione os dois prints ou pelo menos um arquivo extra.');
        const files=body?.current?{current:image(body.current),target:image(body.target)}:{};
        await fs.mkdir(dir,{recursive:true});
        if((await list(dir)).length>=25)fail(409,'Este projeto já tem 25 comparações salvas.');
        const at=Date.now(),newId=String(at)+'-'+randomBytes(6).toString('hex'),folder=path.join(dir,newId);
        await fs.mkdir(folder);
        for(const [key,value] of Object.entries(files))await fs.writeFile(path.join(folder,key+'.img'),value.bytes,{flag:'wx'});
        for(const f of extras)await fs.writeFile(path.join(folder,f.id+'.bin'),f.bytes,{flag:'wx'});
        const meta={id:newId,at,note,images:Object.fromEntries(Object.entries(files).map(([role,file])=>[role,file.mime])),
          files:extras.map(f=>({id:f.id,name:f.name,size:f.bytes.length}))};
        const draft=path.join(folder,'meta.tmp');
        await fs.writeFile(draft,JSON.stringify(meta),{flag:'wx'});
        await fs.rename(draft,path.join(folder,'meta.json'));
        return reply(201,meta);
      }finally{saving=false;}
    }catch(e){
      return reply(e.status||(e.code==='ENOENT'?404:500),e.status?{error:e.message}:{error:'Não foi possível acessar a referência local.'});
    }
  };
}
module.exports={referenceHandler,image};