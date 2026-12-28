(() => {
const SUPABASE_URL='https://kwhadnipnjgbakurwzix.supabase.co';
const KEY='sb_publishable_nLvNRmAgpoZ29WzW7oiJ8A_0NObZ5Ya';
const API=SUPABASE_URL+'/functions/v1/slungus-game-admin';
const $=s=>document.querySelector(s);
let token='',games=[],selectedFiles=[];
const defaultIcon='../slungus-carrot.svg';
const message=(id,value)=>$(id).textContent=value||'';
async function request(action,data={}) {
 const res=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','apikey':KEY,'Authorization':'Bearer '+KEY,...(token?{'x-panel-token':token}:{})},body:JSON.stringify({action,...data})});
 const body=await res.json().catch(()=>({error:'Unexpected server response'}));
 if(!res.ok)throw Error(body.error||'Request failed');return body;
}
async function uploadAsset(path,file){
 const form=new FormData();form.append('action','uploadAsset');form.append('path',path);form.append('file',file,file.name);
 const res=await fetch(API,{method:'POST',headers:{'apikey':KEY,'Authorization':'Bearer '+KEY,'x-panel-token':token},body:form});
 const body=await res.json().catch(()=>({error:'Unexpected upload response'}));if(!res.ok)throw Error(body.error||'Upload failed');return body;
}
function showPanel(on){$('#loginPanel').hidden=on;$('#managePanel').hidden=!on}
function render(){
 $('#gameCount').textContent=games.length+' game'+(games.length===1?'':'s');const list=$('#gameList');list.replaceChildren();
 if(!games.length){const p=document.createElement('p');p.className='hint';p.textContent='No custom games yet.';list.append(p);return}
 for(const game of games){const row=document.createElement('div');row.className='game-row';const img=document.createElement('img');img.src=game.icon_url||defaultIcon;img.alt='';const info=document.createElement('div');const title=document.createElement('strong');title.textContent=game.name;const sub=document.createElement('small');sub.textContent=game.category||'Game';info.append(title,sub);const del=document.createElement('button');del.className='delete';del.type='button';del.textContent='Remove';del.addEventListener('click',async()=>{if(!confirm('Remove '+game.name+' from the arcade?'))return;del.disabled=true;try{await request('delete',{id:game.id});games=games.filter(g=>g.id!==game.id);render()}catch(e){alert(e.message);del.disabled=false}});row.append(img,info,del);list.append(row)}
}
async function load(){const data=await request('list');games=data.games||[];render()}
function setFiles(files){
 selectedFiles=Array.from(files||[]);const summary=$('#fileSummary');
 if(!selectedFiles.length){summary.textContent='No game selected.';return}
 if(selectedFiles.length===1&&/\.html?$/i.test(selectedFiles[0].name)){summary.textContent='HTML game: '+selectedFiles[0].name;return}
 if(selectedFiles.length===1&&/\.zip$/i.test(selectedFiles[0].name)){summary.textContent='ZIP game: '+selectedFiles[0].name;return}
 summary.textContent='Choose one .zip or .html file.';selectedFiles=[];
}
const drop=$('#dropZone'),picker=$('#gameFiles');
drop.addEventListener('click',()=>picker.click());drop.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();picker.click()}});
picker.addEventListener('change',()=>setFiles(picker.files));
['dragenter','dragover'].forEach(type=>drop.addEventListener(type,e=>{e.preventDefault();drop.classList.add('dragover')}));
['dragleave','drop'].forEach(type=>drop.addEventListener(type,e=>{e.preventDefault();drop.classList.remove('dragover')}));
drop.addEventListener('drop',e=>setFiles(e.dataTransfer.files));
$('#loginForm').addEventListener('submit',async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;message('#loginMessage','Checking password…');try{const result=await request('login',{password:$('#adminPassword').value});token=result.token;showPanel(true);$('#adminPassword').value='';message('#loginMessage','');await load()}catch(err){message('#loginMessage',err.message)}finally{button.disabled=false}});
$('#logoutButton').addEventListener('click',()=>{token='';games=[];showPanel(false);render()});
document.querySelectorAll('input[name=iconMode]').forEach(el=>el.addEventListener('change',()=>{$('#iconUpload').hidden=document.querySelector('input[name=iconMode]:checked').value!=='upload';$('#iconPreview').src=defaultIcon}));
$('#gameIcon').addEventListener('change',()=>{const file=$('#gameIcon').files[0];if(!file)return;if(file.size>2*1024*1024){message('#formMessage','Icon must be 2 MB or smaller.');$('#gameIcon').value='';return}$('#iconPreview').src=URL.createObjectURL(file)});
$('#gameForm').addEventListener('submit',async e=>{
 e.preventDefault();const button=$('#saveButton');button.disabled=true;const progress=msg=>message('#formMessage',msg);
 try{
  const name=$('#gameName').value.trim();if(!name)throw Error('Enter a game name.');
  if(selectedFiles.length!==1)throw Error('Drop one ZIP or HTML file first.');
  const description=$('#gameDescription').value.trim(),category=$('#gameCategory').value.trim()||'Arcade',creator=$('#gameCreator').value.trim()||'COMMUNITY GAME';
  const chosen=selectedFiles[0];let entries=[];
  if(/\.html?$/i.test(chosen.name)){entries=[{path:'index.html',file:chosen}]}
  else if(/\.zip$/i.test(chosen.name)){
   if(!window.JSZip)throw Error('ZIP support did not load. Refresh the page and try again.');
   const zip=await JSZip.loadAsync(chosen);const raw=Object.values(zip.files).filter(f=>!f.dir&&!f.name.startsWith('__MACOSX/')&&!f.name.split('/').some(p=>p==='..'||p===''));
   if(!raw.length)throw Error('The ZIP is empty.');
   const index=raw.find(f=>f.name.toLowerCase()==='index.html')||raw.find(f=>f.name.toLowerCase().endsWith('/index.html'));
   if(!index)throw Error('Your ZIP needs an index.html file at its root (or in one top-level folder).');
   let total=0;
   for(const entry of raw){const blob=await entry.async('blob');total+=blob.size;if(blob.size>4*1024*1024)throw Error('Each extracted file must be 4 MB or smaller: '+entry.name);if(total>30*1024*1024)throw Error('The extracted game must be 30 MB or smaller.');const safe=entry.name.replace(/^\.\//,'');if(safe.startsWith('/')||safe.split('/').some(p=>p==='..'))throw Error('Unsafe file path in ZIP.');entries.push({path:safe,file:new File([blob],safe.split('/').pop()||'asset')})}
   const root=index.name.slice(0,index.name.length-'index.html'.length);entries=entries.map(x=>({...x,path:x.path.startsWith(root)?x.path.slice(root.length):x.path}));
   if(!entries.some(x=>x.path==='index.html'))throw Error('Could not locate index.html at the game root.');
  } else throw Error('Choose a .zip or .html file.');
  const gameId=crypto.randomUUID();let gameUrl='';
  for(let i=0;i<entries.length;i++){const entry=entries[i];progress('Uploading '+(i+1)+' of '+entries.length+': '+entry.path);const result=await uploadAsset(gameId+'/'+entry.path,entry.file);if(entry.path==='index.html')gameUrl=result.publicUrl}
  if(!gameUrl)throw Error('Game uploaded, but index.html was not found at the root.');
  const mode=document.querySelector('input[name=iconMode]:checked').value;let icon=null;
  if(mode==='upload'){const file=$('#gameIcon').files[0];if(!file)throw Error('Choose an icon image first.');if(file.size>2*1024*1024)throw Error('Icon must be 2 MB or smaller.');if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type))throw Error('Use PNG, JPG, WEBP or GIF.');icon={name:file.name,type:file.type,base64:await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file)})}}
  await request('create',{game:{name,url:gameUrl,description,category,creator},icon});$('#gameForm').reset();selectedFiles=[];picker.value='';$('#fileSummary').textContent='No game selected.';$('#iconPreview').src=defaultIcon;$('#iconUpload').hidden=true;await load();progress('Game published! It will appear on the homepage after refresh.');
 }catch(err){progress(err.message)}finally{button.disabled=false}
});
})();