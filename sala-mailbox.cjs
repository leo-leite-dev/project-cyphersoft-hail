'use strict';
const impl=require('./sala/sala-mailbox.cts');
module.exports=impl;
if(require.main===module)impl.runCli();
