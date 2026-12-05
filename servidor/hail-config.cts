'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
let local={};
for(const file of ['hail.local.json','rail.local.json']){
try{local=JSON.parse(fs.readFileSync(path.join(__dirname,'..',file),'utf8').replace(/^\uFEFF/,''));break;}
catch(e){if(e.code!=='ENOENT')throw e;}
}
const get=(key,env)=>process.env[env]||process.env[env.replace(/^HAIL_/,'RAIL_')]||((typeof local[key]==='string'&&local[key])||'');
const base=()=>get('dataDir','HAIL_DATA_DIR')||path.join(process.env.LOCALAPPDATA||os.homedir(),'Infinity','CampainhaProjetos');
module.exports={get,base};