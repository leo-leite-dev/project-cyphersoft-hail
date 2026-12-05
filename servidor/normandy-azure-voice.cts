
'use strict';
const {windowsSpeech}=require('./normandy-voice.cts');
const VOICE='pt-BR-ThalitaNeural';
const limit=8*1024*1024;
const cache=new Map(),pending=new Map();
function config(env){
 if(env.NORMANDY_TTS_PROVIDER!=='azure'||env.NORMANDY_AZURE_TIER!=='F0')return null;
 const key=(env.AZURE_SPEECH_KEY||'').trim();
 const region=(env.AZURE_SPEECH_REGION||'').trim().toLowerCase();
 return /^[a-z0-9]{16,128}$/i.test(key)&&/^[a-z][a-z0-9]{2,25}$/.test(region)?{key,region}:null;
}
function ssml(text){
 const escape={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'};
 const clean=text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>escape[c]);
 return '<speak version="1.0" xml:lang="pt-BR" xmlns="http://www.w3.org/2001/10/synthesis"><voice name="'+VOICE+'">'+clean+'</voice></speak>';
}
async function azureSpeech(text,{key,region},request=fetch){
 const r=await request('https://'+region+'.tts.speech.microsoft.com/cognitiveservices/v1',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
  headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'application/ssml+xml; charset=utf-8','X-Microsoft-OutputFormat':'riff-24khz-16bit-mono-pcm','User-Agent':'Monitoramento'},
  body:ssml(text)
 });
 if(!r.ok||!r.body||Number(r.headers.get('content-length'))>limit)throw Error('AZURE_SPEECH_FAILED');
 const reader=r.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)throw Error('AZURE_SPEECH_TOO_LARGE');chunks.push(Buffer.from(value));}}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 const wav=Buffer.concat(chunks,size);
 if(wav.length<45||wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE')throw Error('AZURE_INVALID_WAV');
 return wav;
}
async function renderNormandyVoice(text,{env=process.env,remote=azureSpeech,local=windowsSpeech}={}){
 const conf=config(env);
 if(!conf)return {wav:await local(text),provider:'windows'};
 const id=JSON.stringify([conf.region,text]);
 try{
   if(cache.has(id))return {wav:cache.get(id),provider:'thalita'};
   if(!pending.has(id)){
    if(pending.size>=2)throw Error('AZURE_BUSY');
    pending.set(id,Promise.resolve().then(()=>remote(text,conf)).then(wav=>{cache.set(id,wav);if(cache.size>4)cache.delete(cache.keys().next().value);return wav;}).finally(()=>pending.delete(id)));
   }
   return {wav:await pending.get(id),provider:'thalita'};
 }catch{return {wav:await local(text),provider:'fallback'};}
}
module.exports={config,ssml,azureSpeech,renderNormandyVoice,VOICE};
