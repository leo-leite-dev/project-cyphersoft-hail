'use strict';
const impl=require('./sala/sala-memoria.cts');
module.exports=impl;
if(require.main===module)impl.runCli();
