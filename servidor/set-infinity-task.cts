'use strict';
const fs=require('node:fs'),path=require('node:path');
const {validKey,compact}=require('./infinity-tasks.cts');
const [key,action,title,...words]=process.argv.slice(2);
if(!validKey(key)||!['start','step','hold','done','pause','fail'].includes(action))throw Error('Use: tarefa start|step|hold|done|pause|fail "Título" "Passo"');
const dir=process.env.INFINITY_TASKS_QA_DIR||path.join(process.env.LOCALAPPDATA,'Infinity','CampainhaProjetos','monitoramento-tarefas');
fs.mkdirSync(dir,{recursive:true});
const f=path.join(dir,key+'.json');
if(['done','pause','fail'].includes(action)){
  const existed=fs.existsSync(f);
  fs.rmSync(f,{force:true});
  if(action==='done'&&existed&&!process.env.INFINITY_TASKS_QA_DIR){
    try{require('./mascot-completion.cts').completion();}
    catch(e){console.error('Sinal da mascote:',e.code??e.name);}
  }
  process.exit(0);
}
let old:{title?:string;detail?:string;at?:number}={};try{old=JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const label=compact(title,80)||old.title;
if(!label)throw Error('Informe um título público');
const now=Date.now();
const v={title:label,detail:compact(words.join(' '),160)||old.detail||'Em andamento',at:action==='hold'?(old.at||now):now,until:now+180000};
const temp=f+'.'+process.pid+'.tmp';fs.writeFileSync(temp,JSON.stringify(v),{flag:'wx'});fs.renameSync(temp,f);
