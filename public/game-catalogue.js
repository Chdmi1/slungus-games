(() => {
 const url='https://kwhadnipnjgbakurwzix.supabase.co';
 const key='sb_publishable_nLvNRmAgpoZ29WzW7oiJ8A_0NObZ5Ya';
 const grid=document.querySelector('#games .game-grid');
 if(!grid)return;
 const fallback='./slungus-carrot.svg';
 const safeHref=value=>{const v=String(value||'');if(v.startsWith('/')||v.startsWith('./')||v.startsWith('../'))return v;try{const u=new URL(v);return u.protocol==='https:'?u.href:'#'}catch{return '#'}};
 fetch(url+'/rest/v1/sl_game_catalogue?select=id,name,url,description,category,creator,icon_url&order=created_at.desc',{headers:{apikey:key,Authorization:'Bearer '+key}})
 .then(r=>{if(!r.ok)throw Error('Catalogue unavailable');return r.json()})
 .then(games=>{
  for(const game of games){
   const card=document.createElement('article');card.className='game-card';
   const art=document.createElement('div');art.className='game-art';
   const img=document.createElement('img');img.className='game-cover';img.src=game.icon_url||fallback;img.alt=game.name+' game icon';img.loading='lazy';img.decoding='async';art.append(img);
   const body=document.createElement('div');body.className='game-card-body';
   const category=document.createElement('span');category.className='game-category';category.textContent=game.category||'Arcade';
   const title=document.createElement('h3');title.textContent=game.name;
   const description=document.createElement('p');description.textContent=game.description||'Play this game on Slungus.';
   const creator=document.createElement('span');creator.className='game-creator';creator.textContent=game.creator||'COMMUNITY GAME';
   const actions=document.createElement('div');actions.className='game-actions';
   const link=document.createElement('a');link.className='button button-primary button-small';link.href=safeHref(game.url);link.textContent='Play';if(/^https:\/\//i.test(game.url)){link.target='_blank';link.rel='noopener noreferrer'}
   actions.append(link);body.append(category,title,description,creator,actions);card.append(art,body);grid.append(card);
  }
  const count=document.querySelector('.game-count');if(count)count.textContent=(15+games.length)+' GAMES';
 })
 .catch(error=>console.warn('Slungus custom games:',error));
})();