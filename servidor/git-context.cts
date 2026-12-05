'use strict';
const path=require('node:path');
const {execFile}=require('node:child_process');
const titles={
  Silent:{displayName:'Silent Castaway'},
  Baita:{displayName:'Baita Hora'},
  UDJ:{displayName:'YouDJ',scope:'Mixer'},
  Axel:{displayName:'Riffshot Racing V2',scope:'Axel Ryder · Car Selection'},
  RaceHub:{displayName:'Riffshot Racing V2',scope:'Race Hub'}
};
function workDirectory(key,dir) {
  return key==='UDJ'?path.win32.join(path.win32.dirname(dir),'project-youdj-playback-mode'):dir;
}
function parseGitContext(output) {
  const [branch,gitDir,commonDir]=output.trim().split(/\r?\n/);
  if(!branch||!gitDir||!commonDir||branch.length>150)return null;
  const normalize=v=>path.win32.normalize(v).toLowerCase();
  return {kind:normalize(gitDir)===normalize(commonDir)?(branch==='main'?'main':'branch'):'worktree',branch:branch==='HEAD'?null:branch};
}
function readContext(key,dir) {
  return new Promise(resolve=>{
    execFile('git',['-C',workDirectory(key,dir),'rev-parse','--abbrev-ref','HEAD','--absolute-git-dir','--path-format=absolute','--git-common-dir'],{timeout:2100,maxBuffer:8192,windowsHide:true},(error,out)=>{
      resolve(error?null:parseGitContext(out));
    });
  });
}
function titleFromPath(value){
  return value.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/[-_]+/g,' ')
    .trim().toLowerCase().replace(/\b[a-z]/g,x=>x.toUpperCase())
    .replace(/\bAi\b/g,'AI').replace(/\bUdj\b/g,'UDJ');
}
function inspectProject(dir){
  return new Promise(resolve=>{
    const fallback={displayName:titleFromPath(path.win32.basename(dir)).slice(0,80)||'Projeto local',scope:null,git:null};
    execFile('git',['-C',dir,'rev-parse','--abbrev-ref','HEAD','--absolute-git-dir','--path-format=absolute','--git-common-dir','--show-toplevel'],
      {timeout:2200,maxBuffer:16384,windowsHide:true},
      (error,out)=>{
        if(error)return resolve(fallback);
        const git=parseGitContext(out);
        if(!git)return resolve(fallback);
        const [, , common, root]=out.trim().split(/\r?\n/);
        if(!path.win32.isAbsolute(root||''))return resolve(fallback);
        const projectBase=path.win32.basename(path.win32.dirname(common));
        const folderBase=path.win32.basename(root);
        const worktree=git.kind==='worktree';
        const sub=worktree && folderBase.toLowerCase().startsWith(projectBase.toLowerCase()+'-')?folderBase.slice(projectBase.length+1):null;
        const scope=worktree?titleFromPath(sub||git.branch?.split('/').at(-1)||folderBase).slice(0,90):null;
        return resolve({displayName:titleFromPath(worktree?projectBase:folderBase).slice(0,80)||fallback.displayName,scope,git});
      });
  });
}
module.exports={titles,workDirectory,parseGitContext,readContext,inspectProject};