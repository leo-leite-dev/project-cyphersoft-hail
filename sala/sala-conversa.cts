
'use strict';
const fs=require('node:fs'),path=require('node:path');
const box=require('./sala-mailbox.cts');
const idRE=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const clip=(x,n=1000)=>typeof x==='string'?x.slice(0,n):'';
function get(root,id,name){return idRE.test(id)?box.read(path.join(root,id,name)):null;}
function exchangeView(root,id,now=Date.now()){
 const r=get(root,id,'exchange.json');
 if(r?.state==='working'&&now-r.at>60000)return {...r,state:'interrupted'};
 return r;
}
function history(root,before=Infinity){
 if(!fs.existsSync(root))return [];
 return fs.readdirSync(root,{withFileTypes:true}).filter(x=>x.isDirectory()&&idRE.test(x.name)).map(x=>get(root,x.name,'round.json')).filter(x=>x?.at<before).sort((a,b)=>b.at-a.at).slice(0,3).reverse().map(x=>({leo:clip(x.text,650),normandy:clip(x.normandy?.text,650),infinity:clip(get(root,x.id,'infinity.json')?.text,650),replicaNormandy:clip(exchangeView(root,x.id)?.text,650)}));
}
function exchange({root,exe,dispatch,rounds,enabled}){
 let active=false;
 return async function tick(){
  if(active||!enabled())return false;
  const now=Date.now();
  const round=rounds().find(r=>r.discuss&&r.at>now-1800000&&r.normandy?.state==='done'&&r.infinity?.state==='done'&&r.normandy.text&&r.infinity.text&&!exchangeView(root,r.id));
  if(!round)return false;
  active=true;
  const home=path.join(root,round.id),file=path.join(home,'exchange.json');
  const record={state:'working',at:now};
  try{fs.writeFileSync(file,JSON.stringify(record),{encoding:'utf8',flag:'wx'});}
  catch{active=false;return false;}
  try{
    const imagePath=round.mime?path.join(home,round.mime==='image/png'?'input.png':'input.jpg'):null;
    const text=await dispatch({exe,home,imagePath,followup:true,text:round.text,transcript:{leo:clip(round.text,1800),normandy:clip(round.normandy.text,1500),infinity:clip(round.infinity.text,1500)}});
    box.put(file,{state:'done',at:now,finishedAt:Date.now(),text:clip(text,2400)});
  }catch{
    box.put(file,{state:'failed',at:now});
  }finally{active=false;}
  return true;
 };
}
module.exports={exchange,exchangeView,history};
