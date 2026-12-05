'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {activeTasks}=require('../servidor/infinity-tasks.cjs');
test('project tasks and standalone tasks appear independently; inactive work is excluded',()=>{
 const labels={Axel:'Axel',RaceHub:'Race Hub',UDJ:'YouDJ'}, ev=(at,message,kind='step')=>({at,message,kind});
 const owners={Axel:{until:400,events:[ev(10,'Rodas')]},RaceHub:{until:500,events:[ev(30,'HUD')]},UDJ:{until:99,events:[ev(25,'Fila')]}};
 const jobs=[{key:'avulsa',title:'Organizar arquivo',detail:'Conferindo',at:20,until:300},{key:'vencida',title:'Antiga',at:40,until:100}];
 const get=()=>activeTasks({owners,labels,jobs,now:100});
 assert.deepEqual(get().map(x=>x.id),['project:RaceHub','task:avulsa','project:Axel']);
 owners.Axel={until:0,events:[ev(50,'Terminou','done')]};
 assert.deepEqual(get().map(x=>x.id),['project:RaceHub','task:avulsa']);
});

test('last confirmed step persists as stale then ages out; explicit completion is not stale',()=>{
 const now=1000000000, labels={Axel:'Axel',RaceHub:'Race Hub'};
 const owners={Axel:{until:now,events:[{kind:'step',at:now-180000,message:'Conferi a roda'}]},
 RaceHub:{until:now,events:[{kind:'done',at:now-1000,message:'Terminou'}]}};
 const mk=(key,at,until)=>({key,title:key,detail:'Ultimo passo',at,until});
 const jobs=[mk('com-sinal',now-600000,now+1),mk('sem-sinal',now-180001,now-1),mk('antiga',now-87000000,now-86400000)];
 const rows=activeTasks({owners,labels,jobs,now,includeStale:true});
 assert.deepEqual(rows.map(x=>[x.id,x.state]),[['task:com-sinal','active'],['project:Axel','stale'],['task:sem-sinal','stale']]);
 assert.equal(rows[1].detail,'Conferi a roda');
 assert.equal(rows[1].at,now-180000);
});
