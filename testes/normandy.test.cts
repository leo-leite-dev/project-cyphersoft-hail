'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {normandyProgress:n}=require('../servidor/normandy.cts');
const row={type:'assistant',content:[{type:'reasoning',text:'private'},{type:'text',text:'secret'},{type:'tool',name:'shell',time:{created:12,completed:13},state:{status:'completed',input:'secret token',output:'secret output'}}]};
test('timeline only emits observed bounded events, with no private data',()=>{
  const result=n([row,{type:'user',text:'secret user'}],10,16);
  a.deepEqual(result.map(x=>x.kind),['start','step','done']);
  a.doesNotMatch(JSON.stringify(result),/private|secret|shell/);
});
test('ignores tools from a prior round and respects failures and cancellation',()=>{
  a.deepEqual(n([row],20,15).map(x=>x.kind),['start']);
  a.equal(n([{type:'idle',time:{created:16},outcome:'cancelled'}],10,16).at(-1).kind,'pause');
  a.equal(n([],0,0).length,0);
});
test('voice only reads completed assistant text in the successful current round',()=>{
 const {completedReply}=require('../servidor/normandy.cts');
 const idle={type:'idle',time:{created:16},outcome:'succeeded'};
 const reply={type:'assistant',time:{completed:15},content:[{type:'reasoning',text:'private'},{type:'text',text:'**Azul**'},{type:'tool',text:'secret'}]};
 a.deepEqual(completedReply([idle,reply,{type:'user',content:[{type:'text',text:'user'}]}],10,16),{text:'Azul',clipped:false});
 a.equal(completedReply([{...idle,outcome:'failed'},reply],10,16),null);
 a.equal(completedReply([idle,reply],17,16),null);
 a.equal(completedReply([idle,reply],16,16),null);
});
