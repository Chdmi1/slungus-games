(() => {
  const URL='https://kwhadnipnjgbakurwzix.supabase.co';
  const KEY='sb_publishable_nLvNRmAgpoZ29WzW7oiJ8A_0NObZ5Ya';
  const sb=window.supabase?.createClient(URL,KEY);
  const labels={polydash:'PolyDash',mudwater_money:'Mudwater money',mudwater_xp:'Mudwater XP'};
  async function load(game){
    const el=document.querySelector('[data-board="'+game+'"]');if(!el)return;
    if(!sb){el.textContent='Leaderboards unavailable.';return}
    try{
      const {data,error}=await sb.from('leaderboard_scores').select('user_id,score').eq('game_key',game).order('score',{ascending:game==='polydash'}).limit(10);
      if(error)throw error;
      if(!data||!data.length){el.replaceChildren();const li=document.createElement('li');li.textContent='No personal bests yet — be the first!';el.append(li);return}
      const ids=[...new Set(data.map(x=>x.user_id))];
      let names=new Map();
      const {data:profiles,error:pe}=await sb.from('profiles').select('id,username').in('id',ids);
      if(!pe) names=new Map((profiles||[]).map(p=>[p.id,p.username]));
      el.replaceChildren(...data.map((row,i)=>{const li=document.createElement('li');const n=Number(row.score)||0;const score=game==='polydash'?(n/1000).toFixed(3)+' s':game==='mudwater_money'?'$'+n.toLocaleString():n.toLocaleString()+' XP';li.textContent=(i+1)+'. '+(names.get(row.user_id)||'Player')+' — '+score;return li}));
    }catch(e){el.textContent='Could not load leaderboard.';console.warn(labels[game]+' leaderboard:',e)}
  }
  load('polydash');load('mudwater_money');load('mudwater_xp');
})();