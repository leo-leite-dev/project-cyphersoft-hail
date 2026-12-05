
'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {ssml,azureSpeech,renderNormandyVoice}=require('../servidor/normandy-azure-voice.cjs');
const conf={NORMANDY_TTS_PROVIDER:'azure',NORMANDY_AZURE_TIER:'F0',AZURE_SPEECH_KEY:'1234567890abcdef1234567890',AZURE_SPEECH_REGION:'eastus'};
test('without explicit opt-in, no text leaves the computer',async()=>{
 const r=await renderNormandyVoice('private',{env:{...conf,NORMANDY_TTS_PROVIDER:'windows'},remote:()=>a.fail(),local:async()=>Buffer.from('local')});
 a.equal(r.provider,'windows');
});
test('Portuguese preset escapes user text and uses only official endpoint',async()=>{
 a.match(ssml('<break/> & olá'),/xml:lang="pt-BR".*Thalita.*&lt;break\/&gt; &amp; olá/);
 const wav=Buffer.alloc(48);wav.write('RIFF',0);wav.write('WAVE',8);
 const out=await azureSpeech('Olá',{key:'mock',region:'eastus'},async(url,opt)=>{
  a.equal(url,'https://eastus.tts.speech.microsoft.com/cognitiveservices/v1');
  a.equal(opt.redirect,'error');a.match(opt.body,/ThalitaNeural/);
  return new Response(wav,{headers:{'content-type':'audio/wav'}});
 });
 a.deepEqual(out,wav);
});
test('Azure failure keeps the local voice; repeat uses one generation',async()=>{
 const local=async()=>Buffer.from('local');
 a.equal((await renderNormandyVoice('fallback example',{env:conf,remote:async()=>{throw Error()},local})).provider,'fallback');
 let requests=0;const remote=async()=>{requests++;return Buffer.from('test')};
 const run=()=>renderNormandyVoice('cache example',{env:conf,remote,local});
 await Promise.all([run(),run()]);await run();a.equal(requests,1);
});

test('a non-F0 configuration never calls Azure',async()=>{ const r=await renderNormandyVoice('private',{env:{...conf,NORMANDY_AZURE_TIER:'S0'},remote:()=>a.fail(),local:async()=>Buffer.from('local')});a.equal(r.provider,'windows');});