(() => {
  const SUPABASE_URL='https://kwhadnipnjgbakurwzix.supabase.co';
  const KEY='sb_publishable_nLvNRmAgpoZ29WzW7oiJ8A_0NObZ5Ya';
  const CURRENT='currentUser', GUEST_ID='slungusGuestId';
  const referralCode=new URLSearchParams(location.search).get('ref')||new URLSearchParams(location.search).get('referral')||'';
  const pattern=/^[A-Za-z0-9_-]{3,24}$/;
  const $=s=>document.querySelector(s);
  const authPanel=$('[data-auth-panel]'),profilePanel=$('[data-profile]'),guestPanel=$('[data-guest-panel]'),nav=$('[data-auth-nav]');
  const client=window.supabase?.createClient(SUPABASE_URL,KEY);
  let currentName='';
  function publishVIP(until){const vip=!!until&&new Date(until).getTime()>Date.now();window.dispatchEvent(new CustomEvent('slungus-account-status',{detail:{vip,vipUntil:until||null}}));}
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
  async function getProfile(user){const {data,error}=await client.from('profiles').select('username,vip_until').eq('id',user.id).single();if(error)throw error;publishVIP(data.vip_until);return data.username}
  async function refresh(){if(!client){msg('[data-auth-message]','Account service unavailable. Please reload.');return}const {data:{session}}=await client.auth.getSession();if(session){try{render(await getProfile(session.user))}catch(e){render(session.user.email||'Player')}}else{publishVIP(null);const n=localStorage.getItem(CURRENT);if(n&&n.startsWith('guest'))render(n,true);else render('')}}
  document.querySelectorAll('[data-select-view]').forEach(b=>b.addEventListener('click',()=>view(b.dataset.selectView)));
  document.querySelectorAll('[data-auth-form]').forEach(form=>{form.noValidate=true;form.addEventListener('submit',async e=>{
    e.preventDefault();if(!client){msg('[data-auth-message]','Account service unavailable.');return}
    const fd=new FormData(form),username=String(fd.get('username')||'').trim(),password=String(fd.get('password')||''),email=String(fd.get('email')||'').trim().toLowerCase();
    const button=form.querySelector('[type=submit]');if(button)button.disabled=true;
    try{
      if(form.dataset.authForm==='signup'){
        if(!pattern.test(username)||username.toLowerCase()==='guest')throw Error('Username must be 3–24 characters using letters, numbers, _ or -.');
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email address.');
        if(password.length<10||password.length>128)throw Error('Password must be 10–128 characters.');
        const {data,error}=await client.auth.signUp({email,password,options:{data:{username,referral_code:/^[A-Z0-9]{6,12}$/i.test(referralCode)?referralCode.toUpperCase():null}}});if(error)throw error;
        if(data.session){render(username);msg('[data-profile-message]','Account created and email verified. Your profile is saved online.')}
        else msg('[data-auth-message]','ACCOUNT CREATED — NOT READY TO LOG IN YET. Open the confirmation email sent to '+email+' and click CONFIRM YOUR EMAIL. Check Spam/Junk if you cannot find it. After confirming, return here and log in.');
      }else{
        const loginEmail=username.toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail))throw Error('Log in with the email address linked to your account.');
        const {data,error}=await client.auth.signInWithPassword({email:loginEmail,password});if(error){if(error.message?.toLowerCase().includes('email not confirmed'))throw Error('Please verify your email first. Open the confirmation email and click its link, then log in again.');throw error;}const name=await getProfile(data.user);render(name);
      }
    }catch(err){msg('[data-auth-message]',err.message||'Something went wrong.')}
    finally{if(button)button.disabled=false}
  })});
  const signup=$('[data-auth-form="signup"]');if(signup&&!signup.querySelector('[name=email]')){const label=document.createElement('label');label.htmlFor='signup-email';label.textContent='Email';const input=document.createElement('input');input.id='signup-email';input.name='email';input.type='email';input.autocomplete='email';input.required=true;input.placeholder='you@example.com';const pass=signup.querySelector('[name=password]');signup.insertBefore(input,pass);signup.insertBefore(label,input)}
  const guest=$('[data-play-guest]');if(guest)guest.addEventListener('click',async()=>{try{if(client)await client.auth.signOut();render(guestName(),true)}catch(err){msg('[data-auth-message]',err.message)}});
  document.addEventListener('click',async e=>{if(!e.target.closest('[data-logout]'))return;try{if(client)await client.auth.signOut();render('')}catch(err){msg('[data-profile-message]',err.message)}});
  const settingsToggle=$('[data-settings-toggle]'),settingsContent=$('[data-settings-content]');
  if(settingsToggle&&settingsContent)settingsToggle.addEventListener('click',()=>{
    const opening=settingsContent.hidden;
    settingsContent.hidden=!opening;
    settingsToggle.setAttribute('aria-expanded',String(opening));
    settingsToggle.textContent=opening?'Close settings':'Open settings';
    const field=$('[data-username-form] [name=username]');
    if(opening&&field)field.value=currentName;
  });
  const usernameForm=$('[data-username-form]');
  if(usernameForm)usernameForm.addEventListener('submit',async e=>{
    e.preventDefault();
    const username=String(new FormData(usernameForm).get('username')||'').trim();
    const button=usernameForm.querySelector('[type=submit]');
    msg('[data-username-message]','');
    if(!client){msg('[data-username-message]','Account service unavailable.');return}
    if(!pattern.test(username)||username.toLowerCase()==='guest'){msg('[data-username-message]','Username must be 3–24 characters using letters, numbers, _ or -.');return}
    if(username.toLowerCase()===currentName.toLowerCase()){msg('[data-username-message]','That is already your username.');return}
    if(button)button.disabled=true;
    try{
      const {data:{user},error:authError}=await client.auth.getUser();
      if(authError||!user)throw Error('Please log in again to change your username.');
      const {error}=await client.from('profiles').update({username}).eq('id',user.id);
      if(error){if(error.code==='23505')throw Error('That username is already taken.');throw error}
      const {error:metadataError}=await client.auth.updateUser({data:{username}});
      if(metadataError)console.warn('Username metadata update failed',metadataError);
      render(username);
      msg('[data-profile-message]','Username updated successfully.');
      msg('[data-username-message]','Username saved.');
    }catch(err){msg('[data-username-message]',err.message||'Could not update username.')}
    finally{if(button)button.disabled=false}
  });
  const passwordForm=$('[data-password-form]');
  if(passwordForm)passwordForm.addEventListener('submit',async e=>{
    e.preventDefault();
    const fd=new FormData(passwordForm),password=String(fd.get('password')||''),confirm=String(fd.get('confirmPassword')||'');
    const button=passwordForm.querySelector('[type=submit]');
    msg('[data-password-message]','');
    if(password.length<10||password.length>128){msg('[data-password-message]','Password must be 10–128 characters.');return}
    if(password!==confirm){msg('[data-password-message]','The passwords do not match.');return}
    if(!client){msg('[data-password-message]','Account service unavailable.');return}
    if(button)button.disabled=true;
    try{
      const {data:{user},error:sessionError}=await client.auth.getUser();
      if(sessionError||!user)throw Error('Please log in again to change your password.');
      const {error}=await client.auth.updateUser({password});
      if(error)throw error;
      passwordForm.reset();
      msg('[data-password-message]','Password updated successfully.');
    }catch(err){msg('[data-password-message]',err.message||'Could not update password.')}
    finally{if(button)button.disabled=false}
  });
  const exp=$('[data-export]');if(exp)exp.addEventListener('click',()=>{const data={username:currentName,exportedAt:new Date().toISOString(),note:'Online account profile. Game progress migration is not yet supported.'};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=currentName+'-slungus-profile.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)});
  const imp=$('[data-import]');if(imp)imp.addEventListener('click',()=>msg('[data-auth-message]','Local save import is being updated for online accounts. Existing browser saves are not deleted.'));
  if(client)client.auth.onAuthStateChange(()=>{setTimeout(()=>{refresh().then(loadReferralPanel)},0)});
  refresh().then(loadReferralPanel).catch(e=>msg('[data-auth-message]',e.message));
  async function loadReferralPanel(){
    const panel=$('[data-referral-panel]');
    if(!panel||!client)return;
    const {data:{user}}=await client.auth.getUser();
    if(!user){publishVIP(null);return}
    const {data:profile,error}=await client.from('profiles').select('referral_code,vip_until').eq('id',user.id).single();
    if(error||!profile?.referral_code)return;
    publishVIP(profile.vip_until);
    panel.hidden=false;
    const field=$('[data-referral-link]');
    if(field)field.value=location.origin+'/?ref='+encodeURIComponent(profile.referral_code);
    const {count}=await client.from('slungus_referrals').select('id',{count:'exact',head:true}).eq('referrer_id',user.id);
    const total=count||0;
    const rank=currentName.toLowerCase()==='slungus'?'Owner':total>=25?'Legend':total>=10?'Elite':total>=5?'Gold':total>=1?'Rising':'Newcomer';
    const rankEl=document.querySelector('[data-slungus-rank]');if(rankEl)rankEl.textContent='Rank: '+rank;
    const vipEl=document.querySelector('[data-vip-status]');if(vipEl)vipEl.textContent=profile.vip_until&&new Date(profile.vip_until)>new Date()?'VIP until '+new Date(profile.vip_until).toLocaleDateString():'No active VIP';
    const countEl=$('[data-referral-count]');
    if(countEl)countEl.textContent=total+' successful invite'+(total===1?'':'s');
    const {data:rewards}=await client.from('slungus_referral_rewards').select('reward_type,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(20);
    const owned=$('[data-referral-owned]');
    if(owned){
      owned.replaceChildren();
      if(rewards?.length){
        const h=document.createElement('strong');h.textContent='Your unlocked rewards';owned.append(h);
        const ul=document.createElement('ul');
        for(const reward of rewards){const li=document.createElement('li');li.textContent=({vip_1_day:'VIP — 1 day ad-free',vip_3_days:'VIP — 3 days ad-free',vip_7_days:'VIP — 7 days ad-free',skin:'Exclusive Slungus skin',mudwater_cash:'Mudwater cash reward',polydash_cosmetic:'PolyDash cosmetic'}[reward.reward_type]||'Referral reward');ul.append(li)}
        owned.append(ul);
      }else owned.textContent='Your rewards will appear here after a friend verifies their email.';
    }
    const copy=$('[data-copy-referral]');
    if(copy)copy.onclick=async()=>{try{await navigator.clipboard.writeText(field.value);msg('[data-referral-message]','Referral link copied!')}catch{field.select();msg('[data-referral-message]','Select and copy your referral link.')}}
  }

})();