
'use strict';
const path=require('node:path');
const {execFile}=require('node:child_process');
const script=Buffer.from("\n$ErrorActionPreference='Stop'\nAdd-Type -AssemblyName System.Speech\n$s=New-Object System.Speech.Synthesis.SpeechSynthesizer\n$m=New-Object System.IO.MemoryStream\ntry{\n  $v=@($s.GetInstalledVoices() | Where-Object {$_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'pt-BR'} | Sort-Object @{Expression={if($_.VoiceInfo.Name -like '*Maria*'){0}else{1}}})\n  if(!$v.Count){throw 'PT_BR_VOICE_UNAVAILABLE'}\n  $s.SelectVoice($v[0].VoiceInfo.Name)\n  $s.SetOutputToWaveStream($m)\n  $s.Speak([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine())))\n  $s.SetOutputToNull()\n  [Console]::Out.Write([Convert]::ToBase64String($m.ToArray()))\n}finally{$s.Dispose();$m.Dispose()}\n",'utf16le').toString('base64');
let active=0;
function windowsSpeech(text){
 if(typeof text!=='string'||!text.trim()||text.length>1900)return Promise.reject(Error('INVALID_SPEECH_TEXT'));
 if(active>=2)return Promise.reject(Error('SPEECH_BUSY'));
 active++;
 return new Promise((resolve,reject)=>{
  const exe=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  const child=execFile(exe,['-NoProfile','-NonInteractive','-EncodedCommand',script],{windowsHide:true,timeout:10000,maxBuffer:16*1024*1024},(err,out)=>{
   active--;
   if(err)return reject(err);
   const wav=Buffer.from(out.trim(),'base64');
   if(wav.length<45||wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE')return reject(Error('INVALID_WAV'));
   resolve(wav);
  });
  child.stdin?.on('error',()=>{});
  child.stdin?.end(Buffer.from(text,'utf8').toString('base64')+'\n');
 });
}
module.exports={windowsSpeech};
