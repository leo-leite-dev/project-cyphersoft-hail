const t=require('node:test'),a=require('node:assert/strict'),{projectState:s}=require('../servidor/state.cts');
t('sessão ociosa inicial não vira aviso',()=>a.equal(s({}, {busy:20,idle:30},40).completion,undefined));
t('nova rodada ocupa, termina uma vez e deduplica',()=>{let x=s({}, {busy:20,idle:30},40);x=s(x,{busy:45,idle:30},50);a.equal(x.state,'busy');x=s(x,{busy:45,idle:55},60);a.equal(x.completion,55);a.equal(s(x,{busy:45,idle:55},70).completion,55);});
t('sem sinal não é ocioso',()=>a.equal(s({state:'busy'},null,4).state,'offline'));