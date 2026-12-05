'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {workDirectory,parseGitContext}=require('../servidor/git-context.cts');
test('distinguishes main, other branches and linked worktrees',()=>{
 const root='D:/project/.git';
 a.deepEqual(parseGitContext('main\r\n'+root+'\r\n'+root),{kind:'main',branch:'main'});
 a.deepEqual(parseGitContext('develop\n'+root+'\n'+root),{kind:'branch',branch:'develop'});
 a.deepEqual(parseGitContext('feature/race-hub\n'+root+'/worktrees/hub\n'+root),{kind:'worktree',branch:'feature/race-hub'});
 a.deepEqual(parseGitContext('HEAD\n'+root+'\n'+root),{kind:'branch',branch:null});
 a.equal(parseGitContext(''),null);
});
test('Mixer shows its working checkout instead of the session root',()=>{
 a.equal(workDirectory('UDJ',String.raw`D:\Web\project-youdj`),String.raw`D:\Web\project-youdj-playback-mode`);
});