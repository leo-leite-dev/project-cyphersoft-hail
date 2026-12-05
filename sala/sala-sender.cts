
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),{execFile}=require('node:child_process');
const box=require('./sala-mailbox.cts'),root=box.roomRoot();
const {get}=require('../servidor/hail-config.cts'); const sender=get('gmailSender','HAIL_GMAIL_SENDER'),recipient=get('gmailRecipient','HAIL_GMAIL_RECIPIENT'),scope='https://www.googleapis.com/auth/gmail.send';
const loc=f=>path.join(root,f);
const status=(s)=>box.put(loc('sender.json'),{state:s==='ATIVO'?'ready':s==='CONSENTIMENTO_ABERTO'?'authorizing':s,at:Date.now(),pid:process.pid});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function auth(c) {
 const v=crypto.randomBytes(48).toString('base64url'), state=crypto.randomBytes(24).toString('base64url');
 const srv=http.createServer();await new Promise((ok,bad)=>{srv.once('error',bad);srv.listen(0,'127.0.0.1',ok)});
 const redirect='http://127.0.0.1:'+srv.address().port+'/callback';
 const code=await new Promise((ok,bad)=>{
  const timer=setTimeout(()=>{srv.close();bad(Error('CONSENTIMENTO_EXPIRADO'))},300000);
  srv.on('request',(req,res)=>{
   const p=new URL(req.url,redirect);
   if(req.method!=='GET'||p.pathname!=='/callback'||p.searchParams.get('state')!==state){res.writeHead(404).end();return}
   const val=p.searchParams.get('code');
   res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','text/plain; charset=utf-8');
   res.end(val?'Autorizacao recebida. Voce pode fechar esta aba.':'Autorizacao nao concedida.');
   clearTimeout(timer);srv.close();val?ok(val):bad(Error('CONSENTIMENTO_RECUSADO'));
  });
  const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search=new URLSearchParams({client_id:c.client_id,redirect_uri:redirect,response_type:'code',scope,state,code_challenge:crypto.createHash('sha256').update(v).digest('base64url'),code_challenge_method:'S256',access_type:'offline',login_hint:sender,prompt:'select_account consent'}).toString();
  execFile('rundll32.exe',['url.dll,FileProtocolHandler',u.href],{windowsHide:true},(e)=>{if(e){clearTimeout(timer);srv.close();bad(Error('ABERTURA_FALHOU'))}});
  status('CONSENTIMENTO_ABERTO');
 });
 return token(c,{code,redirect_uri:redirect,code_verifier:v,grant_type:'authorization_code'});
}
async function token(c,other) {
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:c.client_id,client_secret:c.client_secret,...other}),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('TOKEN_'+r.status);
 const t=await r.json();
 if((t.scope && t.scope.trim()!==scope)||!t.access_token)throw Error('ESCOPO_INCORRETO');
 return t;
}

function configuredMail(){return /^[^\s@]+@[^\s@]+$/.test(sender)&&/^[^\s@]+@[^\s@]+$/.test(recipient);} async function deliver(access,n){
 const raw=Buffer.from(['From: '+sender,'To: '+recipient,'Subject: INFINITY_SALA_'+n.code,'Content-Type: text/plain; charset=UTF-8','',''].join('\r\n'),'utf8').toString('base64url');
 const r=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({raw}),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)return r.status>=400&&r.status<500?'failed':'uncertain';
 return 'sent';
}
(async()=>{
 if(!configuredMail())throw Error('CONTAS_NAO_CONFIGURADAS'); fs.mkdirSync(root,{recursive:true});
 status('authorizing');
 const dir=path.join(process.env.USERPROFILE,'Downloads');
 const files=fs.readdirSync(dir).filter(n=>/^client_secret.*\.json$/i.test(n));
 if(files.length!==1)throw Error('CLIENTE_AUSENTE_OU_AMBIGUO');
 const c=JSON.parse(fs.readFileSync(path.join(dir,files[0]),'utf8').replace(/^\uFEFF/,'')).installed;
 if(!c||!c.client_secret||!/^[a-zA-Z0-9.-]+\.apps\.googleusercontent\.com$/.test(c.client_id))throw Error('CLIENTE_INVALIDO');
 let t=await auth(c);const refresh=t.refresh_token;
 let expires=Date.now()+t.expires_in*1000;
 const deadline=Date.now()+7*86400000;
 while(Date.now()<deadline&&!fs.existsSync(loc('sala-stop.flag'))){
   if(Date.now()>expires-60000){if(!refresh)throw Error('RECONEXAO_NECESSARIA');t=await token(c,{grant_type:'refresh_token',refresh_token:refresh});expires=Date.now()+t.expires_in*1000;}
   status('ATIVO');
   const now=Date.now();
   const next=box.notices(root).filter(n=>n.state==='queued'&&n.at>=now-1800000).sort((a,b)=>a.at-b.at)[0];
   if(next){
     const f=box.bellFile(root,next.code);const state={...next,state:'sending'};
     box.put(f,state);
     try{state.state=await deliver(t.access_token,next);}catch{state.state='uncertain';}
     if(state.state==='sent')state.sentAt=Date.now();
     box.put(f,state);
   }
   await sleep(3000);
 }
 status('off');
})().catch(e=>{try{status('failed');}catch{}console.error('CAMPANHA '+e.message);process.exitCode=1});
