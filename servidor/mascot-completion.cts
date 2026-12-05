'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
function completion(dir=path.join(process.env.LOCALAPPDATA,'Infinity','CampainhaProjetos','mascot-completions')){
  fs.mkdirSync(dir,{recursive:true});
  const now=Date.now(),stamp=now+'-'+crypto.randomBytes(8).toString('hex');
  fs.writeFileSync(path.join(dir,stamp+'.done'),'',{flag:'wx'});
  const old=fs.readdirSync(dir).filter(n=>/^\d{13}-[a-f0-9]{16}\.done$/.test(n)).sort().slice(0,-128);
  for(const name of old)fs.rmSync(path.join(dir,name),{force:true});
}
module.exports={completion};