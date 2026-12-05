'use strict';
(()=>{
  const dialog=document.getElementById('references-dialog') as HTMLDialogElement;
  const heading=document.getElementById('references-title');
  const list=document.getElementById('references-list');
  const status=document.getElementById('references-status');
  const form=document.getElementById('references-form') as HTMLFormElement & {elements:{current:HTMLInputElement;target:HTMLInputElement;extras:HTMLInputElement;note:HTMLTextAreaElement}};
  let project: {key:string;title:string}|null=null, busy=false;
  const entry=<K extends keyof HTMLElementTagNameMap>(parent:ParentNode,tag:K,text='')=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;};
  const url=()=>'/api/references/'+encodeURIComponent(project.key);
  function removalControl(parent,asset,label){
    const button=entry(parent,'button','Remover');button.type='button';
    button.setAttribute('aria-label','Remover '+label);
    const confirm=entry(parent,'span');confirm.hidden=true;
    entry(confirm,'span','Remover este arquivo? ');
    const yes=entry(confirm,'button','Confirmar remoção');yes.type='button';
    const no=entry(confirm,'button','Cancelar');no.type='button';
    button.onclick=()=>{if(!busy){button.hidden=true;confirm.hidden=false;no.focus();}};
    no.onclick=()=>{confirm.hidden=true;button.hidden=false;button.focus();};
    yes.onclick=async()=>{
      if(busy)return;
      busy=true;yes.disabled=true;no.disabled=true;
      try{
        const res=await fetch(asset,{method:'DELETE',headers:{'X-Monitoramento-Reference':'1'}});
        const data=await res.json();
        if(!res.ok)throw Error(data.error||'Não consegui remover.');
        status.textContent='Arquivo removido das Referências.';
        await load();
      }catch(e){status.textContent=e.message;}
      finally{busy=false;yes.disabled=false;no.disabled=false;}
    };
  }

  async function load(){
    const key=project.key, address=url();
    const res=await fetch(address);
    if(!res.ok)throw Error('Não consegui ler as referências desse projeto.');
    const {references}=await res.json();
    if(!dialog.open||project.key!==key)return;
    list.replaceChildren();
    if(!references.length){entry(list,'p','Nenhuma referência salva.');return;}
    for(const row of references){
      const item=entry(list,'section');item.className='reference-item';
      entry(item,'h3',new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(row.at));
      if(row.note)entry(item,'p',row.note);
      const grid=entry(item,'div');grid.className='reference-grid';
      for(const [role,label] of [['current','Como está agora'],['target','Como deve ficar']]){
        if(!row.images?.[role])continue;
        const figure=entry(grid,'figure');
        const link=entry(figure,'a');link.href=address+'/'+row.id+'/'+role;link.target='_blank';link.rel='noopener';
        const img=entry(link,'img');img.alt=label;img.src=link.href;img.loading='lazy';
        entry(figure,'figcaption',label);
        removalControl(figure,link.href,label);
      }
      if(row.files?.length){
        entry(item,'h4','Arquivos extras');
        const files=entry(item,'ul');files.className='reference-files';
        for(const file of row.files){
          const li=entry(files,'li');
          const asset=address+'/'+row.id+'/'+file.id;
          if(/\.(png|jpe?g)$/i.test(file.name)){
            const open=entry(li,'a');open.href=asset+'/preview';open.target='_blank';open.rel='noopener';
            const img=entry(open,'img');img.className='reference-file-preview';img.alt='Abrir '+file.name;img.loading='lazy';img.src=open.href;
            img.addEventListener('error',()=>open.remove(),{once:true});
          }
          const link=entry(li,'a',file.name);
          link.href=asset;link.download=file.name;
          removalControl(li,asset,file.name);
        }
      }
    }
  }
  function open(key,title){
    if(dialog.open||busy)return;
    project={key,title};form.reset();status.textContent='';list.textContent='Carregando…';
    const site=key==='SiteLayout';
    document.getElementById('reference-comparison-fields').hidden=site;
    document.getElementById('references-help').textContent=site
      ? 'Anexe a referência do layout do Monitoramento. Os arquivos ficam neste PC.'
      : 'Salve dois prints para comparar ou envie só os arquivos extras. Tudo fica neste PC.';
    heading.textContent=site?'Arquivos do layout':'Referências · '+title;
    form.querySelector<HTMLButtonElement>('button[type=submit]').textContent=site?'Salvar arquivos':'Salvar referências';
    dialog.showModal();
    load().catch(e=>{list.textContent=e.message;});
  }
  function encode(file,isImage=false){
    if(!file?.size||file.size>8*1024*1024)throw Error('O arquivo deve ter entre 1 byte e 8 MB.');
    if(isImage&&!['image/png','image/jpeg'].includes(file.type))throw Error('Use PNG ou JPEG nos dois prints.');
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Não consegui ler a imagem.'));
      reader.readAsDataURL(file);
    });
  }
  const pastedPreview=document.getElementById('reference-pasted-preview') as HTMLCanvasElement;
  let pasteVersion=0;
  function clearPastePreview(){
    pasteVersion++; pastedPreview.getContext('2d').clearRect(0,0,pastedPreview.width,pastedPreview.height);
    pastedPreview.hidden=true;
  }
  form.addEventListener('reset',clearPastePreview);
  dialog.addEventListener('close',clearPastePreview);
  dialog.addEventListener('paste',async event=>{
    if(!dialog.open||busy||!project)return;
    const clipboard=event.clipboardData;
    const files=Array.from(clipboard?.files||[]);
    if(!files.length)for(const item of clipboard?.items||[]){
      if(item.kind==='file'){const file=item.getAsFile();if(file)files.push(file);}
    }
    const image=files.find(file=>['image/png','image/jpeg'].includes(file.type));
    if(!image)return;
    event.preventDefault();
    if(!image.size||image.size>8*1024*1024){status.textContent='O print deve ter entre 1 byte e 8 MB.';return;}
    const key=event.target===form.elements.current?'current':event.target===form.elements.target?'target':'extras';
    const input:HTMLInputElement=form.elements[project.key==='SiteLayout'?'extras':key];
    const extras=input===form.elements.extras;
    const keep=extras?Array.from(input.files):[];
    if(keep.length>=8||keep.reduce((sum,f)=>sum+f.size,image.size)>16*1024*1024){
      status.textContent='Limite dos extras: 8 arquivos e 16 MB no total.';return;
    }
    const filename='Print-'+new Date().toISOString().replace(/[:.]/g,'-')+(image.type==='image/png'?'.png':'.jpg');
    const file=new File([image],filename,{type:image.type});
    const transfer=new DataTransfer();
    for(const pending of keep)transfer.items.add(pending);
    transfer.items.add(file);input.files=transfer.files;
    clearPastePreview();const version=pasteVersion;

    const label=extras?'Arquivos extras':key==='current'?'Como está agora':'Como deve ficar';
    status.textContent='Print colado em '+label+'. Clique em Salvar para guardar.';
    try{const bmp=await createImageBitmap(file);if(pasteVersion===version&&dialog.open){const scale=Math.min(1,220/bmp.width,140/bmp.height);pastedPreview.width=Math.max(1,Math.round(bmp.width*scale));pastedPreview.height=Math.max(1,Math.round(bmp.height*scale));pastedPreview.getContext('2d').drawImage(bmp,0,0,pastedPreview.width,pastedPreview.height);pastedPreview.hidden=false;}bmp.close();}catch{}
  });
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||!project)return;
    busy=true;const button=form.querySelector<HTMLButtonElement>('button[type=submit]');button.disabled=true;
    status.textContent='Salvando no PC…';
    try{
      const currentFile=form.elements.current.files[0],targetFile=form.elements.target.files[0];
      const selected=Array.from(form.elements.extras.files);
      if(Boolean(currentFile)!==Boolean(targetFile))throw Error('Selecione os dois prints para comparar, ou só os extras.');
      if(!currentFile&&!selected.length)throw Error('Selecione os dois prints ou pelo menos um arquivo extra.');
      if(selected.length>8||selected.reduce((n,f)=>n+f.size,0)>16*1024*1024)throw Error('Envie até 8 arquivos extras e 16 MB no total.');
      const [current,target,extras]=await Promise.all([
        currentFile?encode(currentFile,true):null,
        targetFile?encode(targetFile,true):null,
        Promise.all(selected.map(async file=>({name:file.name,data:await encode(file)})))
      ]);
      const res=await fetch(url(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({current,target,extras,note:form.elements.note.value})});
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'Não consegui salvar.');
      form.reset();status.textContent=project.key==='SiteLayout'?'Arquivos do layout salvos.':'Referências salvas neste projeto.';
      try{await load();}catch{list.textContent='Salvo, mas não consegui recarregar a lista. Abra o painel de novo para ver.';}
    }catch(e){status.textContent=e.message;}
    finally{busy=false;button.disabled=false;}
  });
  document.getElementById('references-close').onclick=()=>{if(!busy)dialog.close();};
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  document.getElementById('layout-files')?.addEventListener('click',()=>open('SiteLayout','Monitoramento'));
  window.openProjectReferences=open;
})();