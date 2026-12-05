'use strict';
const fs=require('node:fs'), path=require('node:path');
const [project,action,...words]=process.argv.slice(2);
const keys=['Silent','Baita','UDJ','Axel','RaceHub','Sinaleira'];
const events=['start','step','done','pause','fail'];
const activeCatalogKey = key => {
  if (!/^Project[a-p]{16}$/.test(key || '')) return false;
  const fp=path.join(process.env.LOCALAPPDATA,'Infinity','CampainhaProjetos','projects.json');
  try {
    const catalog=JSON.parse(fs.readFileSync(fp,'utf8'));
    return require('./project-catalog.cts').catalogEntries(catalog).includes(key) && !catalog[key]?.archivedAt;
  } catch (e) {
    if (e.code==='ENOENT') return false;
    throw e;
  }
};
if((!keys.includes(project)&&!activeCatalogKey(project))||![...events,'hold','stop'].includes(action)){
  console.error('node set-infinity-owner.cjs <projeto> <start|step|done|pause|fail|stop> "Etapa pública, sem segredos"');
  process.exit(1);
}
const attach=words.indexOf('--print');
const proofPath=attach>=0?words[attach+1]:null;
if(attach>=0&&(action!=='done'||!proofPath||attach!==words.length-2)){
  console.error('Use --print <imagem> ao final de uma tarefa concluída.');process.exit(1);
}
const message=(attach<0?words:words.slice(0,attach)).join(' ').trim();
if(message.length>160 || (['step','done','pause','fail'].includes(action)&&!message)){
  console.error('Informe uma etapa curta, sem dados sensíveis.'); process.exit(1);
}
const fp=path.join(process.env.LOCALAPPDATA,'Infinity','CampainhaProjetos','sinaleira-owners.json');
let data={};
try { data=JSON.parse(fs.readFileSync(fp,'utf8')); }
catch(e){ if(e.code!=='ENOENT')throw e; }
const now=Date.now(), old=data[project]??{};
let log=Array.isArray(old.events)?old.events:[];
let proof;
if(proofPath){
  const {limit,saveProof}=require('./result-proof.cts');
  const input=path.resolve(proofPath);
  const info=fs.statSync(input);
  if(!info.isFile()||info.size>limit)throw new Error('Print inválido ou maior que 8 MB.');
  proof=saveProof(path.join(path.dirname(fp),'monitoramento-resultados'),project,fs.readFileSync(input));
}
if(events.includes(action)) log=[...log,{at:now,kind:action,message:message || 'Iniciei uma nova rodada.',...(proof?{proof}:{})}];
const until=['start','step','hold'].includes(action)?now+180000:0;
data[project]={until,events:log};
const tmp=fp+'.'+process.pid+'.tmp';
fs.writeFileSync(tmp,JSON.stringify(data),'utf8');
fs.renameSync(tmp,fp);
if(action==='done'&&['start','step'].includes(log.at(-2)?.kind)){
  try{require('./mascot-completion.cts').completion();}
  catch(e){console.error('Sinal da mascote:',e.code??e.name);}
}