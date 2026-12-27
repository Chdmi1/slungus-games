(() => {
const SUPABASE_URL='https://kwhadnipnjgbakurwzix.supabase.co';
const KEY='sb_publishable_nLvNRmAgpoZ29WzW7oiJ8A_0NObZ5Ya';
const API=SUPABASE_URL+'/functions/v1/slungus-game-admin';
const client=window.supabase.createClient(SUPABASE_URL,KEY);
const $=s=>document.querySelector(s);
let token='',games=[];
const defaultIcon='../slungus-carrot.svg';
const message=(id,value)=>$(id).textContent=value||'';
async function request(action,data={}) {
 const res=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','apikey':KEY,'Authorization':'Bearer '+KEY,...(token?{'x-panel-token':token}:{})},body:JSON.stringify({action,...data})});
 const body=await res.json().catch(()=>({error:'Unexpected server response'}));
 if(!res.ok)throw Error(body.error||'Request failed');
 return body;
}
function showPanel(on){$('#loginPanel').hidden=on;$('#managePanel').hidden=!on}
function safeUrl(value){const u=value.trim();if(u.startsWith('./')||u.startsWith('../')||u.startsWith('/'))return u;const parsed=new URL(u);if(parsed.protocol!=='https:')throw Error('Game links must use HTTPS.');return u}
function render(){
 $('#gameCount').textContent=games.length+' game'+(games.length===1?'':'s');
 const list=$('#gameList');list.replaceChildren();
 if(!games.length){const p=document.createElement('p');p.className='hint';p.textContent='No custom games yet.';list.append(p);return}
 for(const game of games){
  const row=document.createElement('div');row.className='game-row';
  const img=document.createElement('img');img.src=game.icon_url||defaultIcon;img.alt='';
  const info=document.createElement('div');const title=document.createElement('strong');title.textContent=game.name;const sub=document.createElement('small');sub.textContent=game.category||'Game';info.append(title,sub);
  const del=document.createElement('button');del.className='delete';del.type='button';del.textContent='Remove';del.addEventListener('click',async()=>{if(!confirm('Remove '+game.name+' from the arcade?'))return;del.disabled=true;try{await request('delete',{id:game.id});games=games.filter(g=>g.id!==game.id);render()}catch(e){alert(e.message);del.disabled=false}});
  row.append(img,info,del);list.append(row);
 }
}
async function load(){const data=await request('list');games=data.games||[];render()}
$('#loginForm').addEventListener('submit',async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;message('#loginMessage','Checking password…');try{const result=await request('login',{password:$('#adminPassword').value});token=result.token;showPanel(true);$('#adminPassword').value='';message('#loginMessage','');await load()}catch(err){message('#loginMessage',err.message)}finally{button.disabled=false}});
$('#logoutButton').addEventListener('click',()=>{token='';games=[];showPanel(false);render()});
document.querySelectorAll('input[name=iconMode]').forEach(el=>el.addEventListener('change',()=>{$('#iconUpload').hidden=document.querySelector('input[name=iconMode]:checked').value!=='upload';$('#iconPreview').src=defaultIcon}));
$('#gameIcon').addEventListener('change',()=>{const file=$('#gameIcon').files[0];if(!file)return;if(file.size>2*1024*1024){message('#formMessage','Icon must be 2 MB or smaller.');$('#gameIcon').value='';return}$('#iconPreview').src=URL.createObjectURL(file)});
$('#gameForm').addEventListener('submit',async e=>{
 e.preventDefault();const button=$('#saveButton');button.disabled=true;message('#formMessage','Saving game…');
 try{
  const name=$('#gameName').value.trim();const url=safeUrl($('#gameUrl').value);const description=$('#gameDescription').value.trim();const category=$('#gameCategory').value.trim()||'Arcade';const creator=$('#gameCreator').value.trim()||'COMMUNITY GAME';
  const mode=document.querySelector('input[name=iconMode]:checked').value;let icon=null;
  if(mode==='upload'){const file=$('#gameIcon').files[0];if(!file)throw Error('Choose an icon image first.');if(file.size>2*1024*1024)throw Error('Icon must be 2 MB or smaller.');if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type))throw Error('Use PNG, JPG, WEBP or GIF.');icon={name:file.name,type:file.type,base64:await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file)})}}
  await request('create',{game:{name,url,description,category,creator},icon});$('#gameForm').reset();$('#iconPreview').src=defaultIcon;$('#iconUpload').hidden=true;await load();message('#formMessage','Game added! It will appear on the homepage when the catalogue refreshes.');
 }catch(err){message('#formMessage',err.message)}finally{button.disabled=false}
});
})();