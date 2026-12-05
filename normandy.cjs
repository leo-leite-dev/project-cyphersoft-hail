'use strict';
const labels = Object.freeze({
  read:'Consultou arquivos', glob:'Localizou arquivos', grep:'Buscou no projeto',
  edit:'Editou arquivos', write:'Salvou arquivos', apply_patch:'Aplicou alterações',
  task:'Trabalhou numa subtarefa', shell:'Executou uma ação local', bash:'Executou uma ação local',
  execute:'Executou uma ação local', todowrite:'Atualizou a lista de tarefas'
});
const valid = value => Number.isSafeInteger(value) && value > 0;
function normandyProgress(rows,busy,idle) {
  const events=[];
  const add=(at,kind,message)=>{if(valid(at))events.push({at,kind,message});};
  add(busy,'start','Iniciou uma rodada no OpenCode.');
  for(const row of Array.isArray(rows)?rows:[]) {
    if(row?.type!=='assistant'||!Array.isArray(row.content))continue;
    for(const part of row.content) {
      if(part?.type!=='tool')continue;
      const at=part.time?.completed ?? part.time?.ran ?? part.time?.created;
      if(!valid(at)||at<busy||(idle>=busy&&at>idle))continue;
      const status=part.state?.status;
      if(status==='completed')add(at,'step',Object.hasOwn(labels,part.name)?labels[part.name]:'Concluiu uma ação no OpenCode');
      else if(status==='error'||status==='failed')add(at,'fail','Uma ação do OpenCode retornou erro.');
      else if(status==='running'&&idle<busy)add(at,'step','Executando uma ação no OpenCode.');
    }
  }
  const marker=Array.isArray(rows)?rows.find(x=>x?.type==='idle'&&x.time?.created===idle):null;
  if(idle>=busy) {
    if(['error','failed'].includes(marker?.outcome))add(idle,'fail','Rodada encerrada com erro.');
    else if(['cancelled','aborted','interrupted'].includes(marker?.outcome))add(idle,'pause','Rodada interrompida.');
    else add(idle,'done','Rodada encerrada. A sessão ficou ociosa.');
  }
  return [...new Map(events.sort((a,b)=>a.at-b.at).map(e=>[JSON.stringify(e),e])).values()].slice(-5);
}

function completedReply(rows,busy,idle) {
 if(!valid(busy)||!valid(idle)||busy>idle||!Array.isArray(rows))return null;
 if(!rows.some(x=>x?.type==='idle'&&x.time?.created===idle&&x.outcome==='succeeded'))return null;
 const row=rows.filter(x=>x?.type==='assistant'&&valid(x.time?.completed)&&x.time.completed>=busy&&x.time.completed<=idle&&x.content?.some(p=>p?.type==='text'&&typeof p.text==='string'&&p.text.trim())).sort((a,b)=>b.time.completed-a.time.completed)[0];
 const plain=row?.content.filter(p=>p?.type==='text'&&typeof p.text==='string').map(p=>p.text).join('\n').replace(/\x60{3,}[\s\S]*?(?:\x60{3,}|$)/g,' ').replace(/!?\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/https?:\/\/\S+/gi,' ').replace(/[*_#\x60]/g,'').replace(/\s+/g,' ').trim();
 if(!plain)return null;
 const clipped=plain.length>1800;
 return {text:clipped?plain.slice(0,1801).replace(/\s+\S*$/,'')+'…':plain,clipped};
}
module.exports={normandyProgress,completedReply};