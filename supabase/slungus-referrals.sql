-- Slungus referral rewards. Run once in Supabase SQL Editor.
alter table public.profiles
  add column if not exists referral_code text,
  add column if not exists vip_until timestamptz;

update public.profiles
set referral_code = upper(substr(encode(gen_random_bytes(6),'hex'),1,10))
where referral_code is null;

create unique index if not exists profiles_referral_code_unique
  on public.profiles (referral_code);

create table if not exists public.slungus_referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  referred_id uuid not null unique references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint slungus_referrals_no_self check (referrer_id <> referred_id)
);

create table if not exists public.slungus_referral_rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  referral_id uuid not null references public.slungus_referrals(id) on delete cascade,
  reward_type text not null check (reward_type in ('vip_1_day','vip_3_days','vip_7_days','skin','mudwater_cash','polydash_cosmetic')),
  created_at timestamptz not null default now(),
  unique(user_id, referral_id, reward_type)
);

-- Upgrade existing installations: referrer receives 3 VIP days; referred friend receives 1 VIP day.
alter table public.slungus_referral_rewards
  drop constraint if exists slungus_referral_rewards_reward_type_check;
alter table public.slungus_referral_rewards
  add constraint slungus_referral_rewards_reward_type_check
  check (reward_type in ('vip_1_day','vip_3_days','vip_7_days','skin','mudwater_cash','polydash_cosmetic'));

alter table public.profiles enable row level security;
alter table public.slungus_referrals enable row level security;
alter table public.slungus_referral_rewards enable row level security;

drop policy if exists "Users can read own referral rows" on public.slungus_referrals;
create policy "Users can read own referral rows" on public.slungus_referrals
for select to authenticated using (referrer_id = auth.uid() or referred_id = auth.uid());

drop policy if exists "Users can read own referral rewards" on public.slungus_referral_rewards;
create policy "Users can read own referral rewards" on public.slungus_referral_rewards
for select to authenticated using (user_id = auth.uid());

create or replace function public.ensure_sl_slug_referral_code()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.referral_code is null or length(new.referral_code)<6 then
    new.referral_code := upper(substr(encode(gen_random_bytes(6),'hex'),1,10));
  end if;
  return new;
end; $$;

drop trigger if exists ensure_sl_slug_referral_code on public.profiles;
create trigger ensure_sl_slug_referral_code before insert on public.profiles
for each row execute function public.ensure_sl_slug_referral_code();

create or replace function public.award_sl_slug_referral()
returns trigger language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare code text; referrer uuid; new_ref uuid; begin
  if new.email_confirmed_at is null or old.email_confirmed_at is not null then return new; end if;
  code := upper(coalesce(new.raw_user_meta_data->>'referral_code',''));
  if code='' then return new; end if;
  select id into referrer from public.profiles where referral_code=code limit 1;
  if referrer is null or referrer=new.id then return new; end if;
  insert into public.slungus_referrals(referrer_id,referred_id)
  values(referrer,new.id) on conflict(referred_id) do nothing returning id into new_ref;
  if new_ref is null then return new; end if;
  insert into public.slungus_referral_rewards(user_id,referral_id,reward_type) values
    (referrer,new_ref,'vip_3_days'),(referrer,new_ref,'skin'),
    (new.id,new_ref,'vip_1_day'),(new.id,new_ref,'mudwater_cash'),
    (new.id,new_ref,'polydash_cosmetic');
  update public.profiles
  set vip_until = greatest(coalesce(vip_until,now()),now()) +
    case when id=referrer then interval '3 days' else interval '1 day' end
  where id in (referrer,new.id);
  return new;
end; $$;

drop trigger if exists award_sl_slug_referral on auth.users;
create trigger award_sl_slug_referral after update of email_confirmed_at on auth.users
for each row execute function public.award_sl_slug_referral();

grant select on public.slungus_referrals, public.slungus_referral_rewards to authenticated;
