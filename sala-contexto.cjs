'use strict';
const impl=require('./sala/sala-contexto.cts');
module.exports=impl;
if(require.main===module)impl.runCli();
