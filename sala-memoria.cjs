'use strict';
const impl=require('./sala/sala-memoria.cjs');
module.exports=impl;
if(require.main===module)impl.runCli();
