'use strict';
const fs=require('node:fs'), path=require('node:path');
const validKey=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,47}$/.test(s);
const compact=(s,n)=>typeof s==='string'?s.trim().replace(/\s+/g,' ').slice(0,n):'';
function readJobs(dir){
  try{return fs.readdirSync(dir).filter(n=>n.endsWith('.json')&&validKey(n.slice(0,-5))).flatMap(n=>{try{return [{...JSON.parse(fs.readFileSync(path.join(dir,n),'utf8')),key:n.slice(0,-5)}]}catch{return []}})}catch{return []}
}
function activeTasks({owners={},titles={},labels={},jobs=[],now=Date.now(),includeStale=false}={}){
 const result=[];
 const retain=until=>Number.isSafeInteger(until)&&until>0&&(until>now||(includeStale&&until>now-86400000));
 const state=until=>until>now?'active':'stale';
 for(const key of ['Sinaleira',...Object.keys(labels)]){
  const entry=owners[key];
  if(!retain(entry?.until))continue;
  const e=Array.isArray(entry.events)?entry.events.at(-1):null;
  if(e&&!['start','step'].includes(e.kind))continue;
  const title=key==='Sinaleira'?'Monitoramento':(titles[key]?.scope?[titles[key].displayName,titles[key].scope].filter(Boolean).join(' · '):(titles[key]?.displayName||labels[key]));
  result.push({id:'project:'+key,title,detail:compact(e?.message,160)||'Em andamento',at:e?.at||0,state:state(entry.until)})
 }
 for(const j of jobs){
  if(!validKey(j.key)||!retain(j.until)||!Number.isSafeInteger(j.at)||!compact(j.title,80))continue;
  result.push({id:'task:'+j.key,title:compact(j.title,80),detail:compact(j.detail,160)||'Em andamento',at:j.at,state:state(j.until)})
 }
 return result.sort((a,b)=>Number(a.state==='stale')-Number(b.state==='stale')||b.at-a.at||a.id.localeCompare(b.id))
}
module.exports={activeTasks,readJobs,validKey,compact};
