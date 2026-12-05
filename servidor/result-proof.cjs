'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomBytes}=require('node:crypto');
const {image}=require('./references.cjs');
const limit=8*1024*1024;
function saveProof(root,project,bytes){
  if(!/^[A-Za-z]+$/.test(project)||!Buffer.isBuffer(bytes)||bytes.length>limit)throw new Error('Print inválido.');
  const {mime}=image(bytes.toString('base64'));
  const id=randomBytes(12).toString('hex')+(mime==='image/png'?'.png':'.jpg');
  const dir=path.join(root,project);
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,id),bytes,{flag:'wx'});
  return id;
}
async function serveProof(root,keys,req,res){
  const match=req.url.match(/^\/api\/result-proof\/([A-Za-z]+)\/([a-f0-9]{24}\.(png|jpg))$/);
  if(req.method!=='GET'||req.headers['sec-fetch-site']==='cross-site')return res.writeHead(403).end();
  if(!match||!keys.includes(match[1]))return res.writeHead(404).end();
  try{
    const data=await fs.promises.readFile(path.join(root,match[1],match[2]));
    return res.writeHead(200,{'Content-Type':match[3]==='png'?'image/png':'image/jpeg',
      'Content-Length':data.length,'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'}).end(data);
  }catch(e){return res.writeHead(e.code==='ENOENT'?404:500).end();}
}
module.exports={saveProof,serveProof,limit};