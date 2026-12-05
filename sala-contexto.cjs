'use strict';
const impl=require('./sala/sala-contexto.cjs');
module.exports=impl;
if(require.main===module)impl.runCli();
