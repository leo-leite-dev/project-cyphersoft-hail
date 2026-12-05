'use strict';
function activeOwners(state,manual,now=Date.now()) {
  const owners=[];
  if(Number.isSafeInteger(manual?.until)&&manual.until>now) owners.push('Infinity');
  if(state==='busy') owners.push('Normandy');
  return owners;
}
function groupProgress(entry) {
  const events=Array.isArray(entry?.events)?entry.events:[];
  const rounds=[];
  let round=[];
  for(const e of events){
    if(!Number.isSafeInteger(e?.at)||typeof e.message!=='string'||e.message.length>160||
      !['start','step','done','pause','fail'].includes(e.kind))continue;
    if(e.kind==='start'&&round.length){rounds.push(round);round=[];}
    const {proof,...step}=e;
    if(e.kind==='done'&&typeof proof==='string'&&/^[a-f0-9]{24}\.(png|jpg)$/.test(proof))step.proof=proof;
    round.push(step);
  }
  return {current:round,history:rounds};
}
module.exports={activeOwners,groupProgress};