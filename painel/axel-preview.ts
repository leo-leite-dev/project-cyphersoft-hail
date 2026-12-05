'use strict';
(()=>{
const dialog=document.querySelector<HTMLDialogElement>('#axel-3d-dialog'), host=document.querySelector('#axel-3d-views'), status=document.querySelector('#axel-3d-status');
const content=document.querySelector('#axel-3d-content');
let inlineHost=null;
const visible=()=>dialog.open||Boolean(inlineHost?.isConnected&&inlineHost.getClientRects().length&&content.parentElement===inlineHost);
const start=document.querySelector<HTMLButtonElement>('#axel-3d-play'), stop=document.querySelector<HTMLButtonElement>('#axel-3d-close');
const speed=document.querySelector<HTMLInputElement>('#axel-3d-speed'), bodyToggle=document.querySelector<HTMLInputElement>('#axel-3d-body');
const titles={'frente-a':'Dianteira direita','frente-b':'Dianteira esquerda','tras-a':'Traseira direita','tras-b':'Traseira esquerda'};
const vs=`#version 300 es
in vec3 p; uniform float wheel; uniform float yaw; uniform float pitch; uniform vec2 scale; out vec3 pos;
void main(){
 vec3 q=vec3(p.x,p.y*cos(wheel)-p.z*sin(wheel),p.y*sin(wheel)+p.z*cos(wheel));
 float D=q.x*cos(yaw)+q.y*sin(yaw);
 float X=q.x*sin(yaw)-q.y*cos(yaw);
 pos=vec3(X,q.z*cos(pitch)-D*sin(pitch),q.z*sin(pitch)+D*cos(pitch));
 gl_Position=vec4(pos.xy*scale,-pos.z*2.,1.);
}`;
const fs=`#version 300 es
precision highp float; in vec3 pos; uniform vec3 tint; out vec4 color;
void main(){
 vec3 norm=normalize(cross(dFdx(pos),dFdy(pos)));
 float light=.36+.64*abs(dot(norm,normalize(vec3(-.35,.55,.72))));
 color=vec4(tint*light,1.);
}`;
let views=[], loading=null, playing=false, raf=0, last=0;
function program(g){
 function shader(kind,code){const s=g.createShader(kind);g.shaderSource(s,code);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error('Falha ao preparar o visor 3D.');return s;}
 const p=g.createProgram(), a=shader(g.VERTEX_SHADER,vs), b=shader(g.FRAGMENT_SHADER,fs);
 g.attachShader(p,a);g.attachShader(p,b);g.linkProgram(p);g.deleteShader(a);g.deleteShader(b);
 if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error('Falha ao iniciar o visor 3D.');return p;
}
function view(row){
 const el=document.createElement('section');el.className='axel-3d-view';el.dataset.wheel=row.id;el.dataset.angle='0';
 const h=document.createElement('h3');h.textContent=titles[row.id];
 const tag=document.createElement('span');tag.className='axel-3d-tag'+(row.id==='tras-b'?' experimental':'');tag.textContent=row.status;
 const cv=document.createElement('canvas');cv.setAttribute('aria-label','Prévia de '+titles[row.id]);cv.title='Arraste para mudar o ângulo';
 const button=document.createElement('button');button.type='button';button.textContent='Girar esta roda';
 el.append(h,tag,cv,button);host.append(el);
 const g=cv.getContext('webgl2',{antialias:true,alpha:false});
 if(!g)throw Error('WebGL 2 não está disponível neste navegador.');
 const pr=program(g), loc=g.getAttribLocation(pr,'p');
 const un=Object.fromEntries(['wheel','yaw','pitch','scale','tint'].map(k=>[k,g.getUniformLocation(pr,k)]));
 function geometry(mesh:{v:number[];f:number[];grid:number}){
  const vao=g.createVertexArray();g.bindVertexArray(vao);
  const v=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,v);g.bufferData(g.ARRAY_BUFFER,Float32Array.from(mesh.v,x=>x*mesh.grid),g.STATIC_DRAW);g.vertexAttribPointer(loc,3,g.FLOAT,false,0,0);g.enableVertexAttribArray(loc);
  const f=g.createBuffer();g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,f);g.bufferData(g.ELEMENT_ARRAY_BUFFER,Uint32Array.from(mesh.f),g.STATIC_DRAW);
  return {vao,size:mesh.f.length};
 }
 const fixed=geometry(row.fixed), moving=row.moving.map(geometry);
 const state={angle:0,active:false,yaw:row.side===1?.45:Math.PI-.45,pitch:.25,button,draw(){
  const dpr=Math.min(1.5,window.devicePixelRatio||1), width=Math.max(1,Math.round(cv.clientWidth*dpr)),height=Math.max(1,Math.round(cv.clientHeight*dpr));
  if(cv.width!==width||cv.height!==height){cv.width=width;cv.height=height;}
  g.viewport(0,0,width,height);g.clearColor(.047,.095,.15,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.enable(g.DEPTH_TEST);
  g.useProgram(pr);g.uniform2f(un.scale,6*Math.min(1,height/width),6*Math.min(1,width/height));
  g.uniform1f(un.yaw,state.yaw);g.uniform1f(un.pitch,state.pitch);
  function draw(shape,angle,col){g.bindVertexArray(shape.vao);g.uniform1f(un.wheel,angle);g.uniform3fv(un.tint,col);g.drawElements(g.TRIANGLES,shape.size,g.UNSIGNED_INT,0);}
  if(bodyToggle.checked)draw(fixed,0,[.29,.45,.62]);
  for(const shape of moving)draw(shape,state.angle,[1,.66,.31]);
  el.dataset.angle=state.angle.toFixed(3);
 }};
 button.onclick=()=>{
  if(playing)setAll(false);
  state.active=!state.active;syncButtons();
 };
 let drag=null;
 cv.onpointerdown=e=>{drag=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId);};
 cv.onpointermove=e=>{if(!drag)return;state.yaw+=(e.clientX-drag[0])*.014;state.pitch=Math.max(-.9,Math.min(.9,state.pitch+(e.clientY-drag[1])*.014));drag=[e.clientX,e.clientY];state.draw();};
 cv.onpointerup=cv.onpointercancel=()=>{drag=null;};
 return state;
}
function setAll(value){playing=value;for(const v of views)v.active=value;syncButtons();}
function syncButtons(){
 start.textContent=playing?'Pausar todas':'Girar todas';start.setAttribute('aria-pressed',String(playing));
 for(const v of views){v.button.textContent=v.active?'Pausar esta roda':'Girar esta roda';v.button.setAttribute('aria-pressed',String(v.active));}
 if(!raf&&visible()&&views.some(v=>v.active))raf=requestAnimationFrame(frame);
}
function frame(now){
 if(!visible()){raf=0;last=0;return;}
 const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
 for(const v of views){if(v.active)v.angle=(v.angle+dt*Number(speed.value)*2.5)%(2*Math.PI);v.draw();}
 raf=views.some(v=>v.active)?requestAnimationFrame(frame):0;if(!raf)last=0;
}
start.onclick=()=>setAll(!playing);
stop.onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{cancelAnimationFrame(raf);raf=0;last=0;setAll(false);if(inlineHost?.isConnected){inlineHost.append(content);void loadPreview();}});
document.querySelector<HTMLButtonElement>('#axel-3d-reset').onclick=()=>{setAll(false);for(const v of views){v.angle=0;v.draw();}};
function drawOnce(){if(visible())requestAnimationFrame(()=>{if(visible())for(const v of views)v.draw();});}
bodyToggle.addEventListener('change',drawOnce);
const resize=new ResizeObserver(drawOnce);resize.observe(host);
async function loadPreview(){
 if(!views.length){
  status.textContent='Carregando os modelos de teste…';
  start.disabled=true;
  try{
   loading??=fetch('/axel-preview.json').then(r=>{if(!r.ok)throw Error('Prévia 3D indisponível.');return r.json();});
   const rows=await loading;
   if(!visible()||views.length)return;
   host.replaceChildren();
   views=rows.map(view);
   status.textContent='Arrasta uma roda para mudar a vista. O paralama fica fixo durante o giro.';
   start.disabled=false;
  }catch(e){loading=null;host.replaceChildren();views=[];status.textContent=e.message;return;}
 }
 drawOnce();
}
window.detachAxelInline=()=>{inlineHost=null;if(!dialog.open){if(content.parentElement!==dialog)dialog.append(content);cancelAnimationFrame(raf);raf=0;last=0;setAll(false);}};
window.mountAxelInline=async target=>{inlineHost=target;if(dialog.open)return;target.append(content);await loadPreview();};
window.openAxelPreview=async()=>{if(dialog.open)return;dialog.append(content);dialog.showModal();await loadPreview();};
})();
