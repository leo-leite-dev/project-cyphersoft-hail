'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
let local={};
try{local=JSON.parse(fs.readFileSync(path.join(__dirname,'..','rail.local.json'),'utf8').replace(/^\uFEFF/,''));}
catch(e){if(e.code!=='ENOENT')throw e;}
const get=(key,env)=>process.env[env]||((typeof local[key]==='string'&&local[key])||'');
const base=()=>get('dataDir','RAIL_DATA_DIR')||path.join(process.env.LOCALAPPDATA||os.homedir(),'Infinity','CampainhaProjetos');
module.exports={get,base};