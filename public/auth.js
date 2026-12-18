(() => {
  const URL='https://kwhadnipnjgbakurwzix.supabase.co';
  const KEY='sb_publishable_nLvNRmAgpoZ29WzW7oiJ8A_0NObZ5Ya';
  const CURRENT='currentUser', GUEST_ID='slungusGuestId';
  const pattern=/^[A-Za-z0-9_-]{3,24}$/;
  const $=s=>document.querySelector(s);
  const authPanel=$('[data-auth-panel]'),profilePanel=$('[data-profile]'),guestPanel=$('[data-guest-panel]'),nav=$('[data-auth-nav]');
  const client=window.supabase?.createClient(URL,KEY);
  let currentName='';
  const msg=(s,t)=>{const e=$(s);if(e)e.textContent=t||''};
  function guestName(){let n=localStorage.getItem(GUEST_ID);if(!/^guest\d{9}$/.test(n||'')){n='guest'+Math.floor(100000000+Math.random()*900000000);localStorage.setItem(GUEST_ID,n)}return n}
  function view(v){document.querySelectorAll('[data-auth-form]').forEach(f=>f.hidden=f.dataset.authForm!==v);document.querySelectorAll('[data-select-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.selectView===v)));msg('[data-auth-message]','')}
  function render(name,guest=false){
    currentName=name||'';
    if(name)localStorage.setItem(CURRENT,name);else localStorage.removeItem(CURRENT);
    if(authPanel)authPanel.hidden=!!name;
    if(profilePanel)profilePanel.hidden=!name||guest;
    if(guestPanel)guestPanel.hidden=!guest;
    const heading=$('[data-auth-heading]');if(heading)heading.textContent=guest?'Playing as Guest':name?'Your arcade account':'Log in or create an account';
    if(guestPanel){const h=guestPanel.querySelector('h2');if(h)h.textContent='Playing as '+name}
    if(profilePanel){const u=$('[data-profile-username]');if(u)u.textContent=name}
    if(nav){nav.replaceChildren();if(name){const s=document.createElement('span');s.className='nav-greeting';s.textContent='Hey, '+name;const b=document.createElement('button');b.type='button';b.className='nav-link nav-button';b.dataset.logout='';b.textContent=guest?'Switch account':'Log out';nav.append(s,b)}else{const l=document.createElement('a');l.className='button button-small button-primary';l.href='#account-area';l.textContent='Log in';nav.append(l)}}
  }
  async function getProfile(user){const {data,error}=await client.from('profiles').select('username').eq('id',user.id).single();if(error)throw error;return data.username}
  async function refresh(){if(!client){msg('[data-auth-message]','Account service unavailable. Please reload.');return}const {data:{session}}=await client.auth.getSession();if(session){try{render(await getProfile(session.user))}catch(e){render(session.user.email||'Player')}}else{const n=localStorage.getItem(CURRENT);if(n&&n.startsWith('guest'))render(n,true);else render('')}}
  document.querySelectorAll('[data-select-view]').forEach(b=>b.addEventListener('click',()=>view(b.dataset.selectView)));
  document.querySelectorAll('[data-auth-form]').forEach(form=>form.addEventListener('submit',async e=>{
    e.preventDefault();if(!client){msg('[data-auth-message]','Account service unavailable.');return}
    const fd=new FormData(form),username=String(fd.get('username')||'').trim(),password=String(fd.get('password')||''),email=String(fd.get('email')||'').trim().toLowerCase();
    const button=form.querySelector('[type=submit]');if(button)button.disabled=true;
    try{
      if(form.dataset.authForm==='signup'){
        if(!pattern.test(username)||username.toLowerCase()==='guest')throw Error('Username must be 3–24 characters using letters, numbers, _ or -.');
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email address.');
        if(password.length<10||password.length>128)throw Error('Password must be 10–128 characters.');
        const {data,error}=await client.auth.signUp({email,password,options:{data:{username}}});if(error)throw error;
        if(data.session){render(username);msg('[data-profile-message]','Account created. Your profile is now saved online.')}
        else msg('[data-auth-message]','Account created! Check your email to confirm, then log in.');
      }else{
        let loginEmail=username;
        if(!username.includes('@')){const {data,error}=await client.from('profiles').select('id,username').ilike('username',username).limit(1).maybeSingle();if(error)throw error;if(!data)throw Error('Username not found. You can also log in with your email.');const {data:u,error:ue}=await client.auth.admin?.getUserById?.(data.id)||{};if(ue)throw ue;throw Error('Please log in using the email address linked to this username.')}
        const {data,error}=await client.auth.signInWithPassword({email:loginEmail,password});if(error)throw error;const name=await getProfile(data.user);render(name);
      }
    }catch(err){msg('[data-auth-message]',err.message||'Something went wrong.')}
    finally{if(button)button.disabled=false}
  }));
  const signup=$('[data-auth-form="signup"]');if(signup&&!signup.querySelector('[name=email]')){const label=document.createElement('label');label.htmlFor='signup-email';label.textContent='Email';const input=document.createElement('input');input.id='signup-email';input.name='email';input.type='email';input.autocomplete='email';input.required=true;input.placeholder='you@example.com';const pass=signup.querySelector('[name=password]');signup.insertBefore(input,pass);signup.insertBefore(label,input)}
  const guest=$('[data-play-guest]');if(guest)guest.addEventListener('click',()=>render(guestName(),true));
  document.addEventListener('click',async e=>{if(!e.target.closest('[data-logout]'))return;try{if(client)await client.auth.signOut();render('')}catch(err){msg('[data-profile-message]',err.message)}});
  const exp=$('[data-export]');if(exp)exp.addEventListener('click',()=>{const data={username:currentName,exportedAt:new Date().toISOString(),note:'Online account profile. Game progress migration is not yet supported.'};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=currentName+'-slungus-profile.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)});
  const imp=$('[data-import]');if(imp)imp.addEventListener('click',()=>msg('[data-auth-message]','Local save import is being updated for online accounts. Existing browser saves are not deleted.'));
  if(client)client.auth.onAuthStateChange(()=>{setTimeout(refresh,0)});
  refresh().catch(e=>msg('[data-auth-message]',e.message));
})();