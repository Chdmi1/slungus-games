create or replace function public.search_slungus_profiles(username_query text)
returns table (id uuid, username text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.username
  from public.profiles p
  where auth.uid() is not null
    and username_query is not null
    and length(btrim(username_query)) between 3 and 24
    and btrim(username_query) ~ '^[A-Za-z0-9_-]+$'
    and lower(p.username) = lower(btrim(username_query))
    and p.id <> auth.uid()
  limit 1;
$$;

revoke all on function public.search_slungus_profiles(text) from public;
grant execute on function public.search_slungus_profiles(text) to authenticated;

create or replace function public.create_slungus_group(group_name text, member_user_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  target_room uuid;
begin
  if current_user_id is null then
    raise exception 'Sign in to create a group.';
  end if;

  if group_name is null or length(btrim(group_name)) not between 1 and 80 then
    raise exception 'Group names must be 1-80 characters.';
  end if;

  if exists (
    select 1
    from unnest(coalesce(member_user_ids, '{}'::uuid[])) as requested(user_id)
    where requested.user_id <> current_user_id
      and not exists (
        select 1 from public.slungus_friend_requests f
        where f.status = 'accepted'
          and (
            (f.from_user = current_user_id and f.to_user = requested.user_id)
            or (f.to_user = current_user_id and f.from_user = requested.user_id)
          )
      )
  ) then
    raise exception 'Groups can include friends only.';
  end if;

  insert into public.slungus_chat_rooms (kind, name, owner_id)
  values ('group', btrim(group_name), current_user_id)
  returning id into target_room;

  insert into public.slungus_chat_room_members (room_id, user_id, role)
  values (target_room, current_user_id, 'owner');

  insert into public.slungus_chat_room_members (room_id, user_id, role)
  select target_room, requested.user_id, 'member'
  from unnest(coalesce(member_user_ids, '{}'::uuid[])) as requested(user_id)
  where requested.user_id <> current_user_id
  on conflict (room_id, user_id) do nothing;

  return target_room;
end;
$$;

revoke all on function public.create_slungus_group(text, uuid[]) from public;
grant execute on function public.create_slungus_group(text, uuid[]) to authenticated;

create or replace function public.create_slungus_server(server_name text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  target_room uuid;
begin
  if current_user_id is null then
    raise exception 'Sign in to create a server.';
  end if;

  if server_name is null or length(btrim(server_name)) not between 1 and 80 then
    raise exception 'Server names must be 1-80 characters.';
  end if;

  insert into public.slungus_chat_rooms (kind, name, owner_id)
  values ('server', btrim(server_name), current_user_id)
  returning id into target_room;

  insert into public.slungus_chat_room_members (room_id, user_id, role)
  values (target_room, current_user_id, 'owner');

  return target_room;
end;
$$;

revoke all on function public.create_slungus_server(text) from public;
grant execute on function public.create_slungus_server(text) to authenticated;

-- Open (or reuse) a private direct-message room between accepted friends.
create or replace function public.open_slungus_dm(target_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  target_room uuid;
begin
  if current_user_id is null then
    raise exception 'Sign in to message friends.';
  end if;
  if target_user is null or target_user = current_user_id then
    raise exception 'Choose another Slungus user.';
  end if;
  if not exists (
    select 1 from public.slungus_friend_requests f
    where f.status = 'accepted'
      and ((f.from_user = current_user_id and f.to_user = target_user)
        or (f.to_user = current_user_id and f.from_user = target_user))
  ) then
    raise exception 'You can only message accepted friends.';
  end if;

  select r.id into target_room
  from public.slungus_chat_rooms r
  join public.slungus_chat_room_members a on a.room_id = r.id and a.user_id = current_user_id
  join public.slungus_chat_room_members b on b.room_id = r.id and b.user_id = target_user
  where r.kind = 'dm'
    and (select count(*) from public.slungus_chat_room_members m where m.room_id = r.id) = 2
  order by r.created_at
  limit 1;

  if target_room is null then
    insert into public.slungus_chat_rooms (kind, name, owner_id)
    values ('dm', null, current_user_id)
    returning id into target_room;

    insert into public.slungus_chat_room_members (room_id, user_id, role)
    values (target_room, current_user_id, 'owner'),
           (target_room, target_user, 'member');
  end if;

  return target_room;
end;
$$;

revoke all on function public.open_slungus_dm(uuid) from public;
grant execute on function public.open_slungus_dm(uuid) to authenticated;


-- Only the recipient can accept or decline a pending friend request.
create or replace function public.respond_slungus_friend_request(request_id uuid, should_accept boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  changed_count integer;
begin
  if current_user_id is null then
    raise exception 'Sign in to manage friend requests.';
  end if;

  update public.slungus_friend_requests
  set status = case when should_accept then 'accepted' else 'declined' end
  where id = request_id
    and to_user = current_user_id
    and status = 'pending';

  get diagnostics changed_count = row_count;
  if changed_count = 0 then
    raise exception 'This friend request is no longer available.';
  end if;
end;
$$;

revoke all on function public.respond_slungus_friend_request(uuid, boolean) from public;
grant execute on function public.respond_slungus_friend_request(uuid, boolean) to authenticated;


-- Join a server using its invite code; membership is idempotent.
create or replace function public.join_slungus_server(code text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  target_room uuid;
begin
  if current_user_id is null then
    raise exception 'Sign in to join a server.';
  end if;
  if code is null or length(btrim(code)) < 4 or length(btrim(code)) > 32 then
    raise exception 'Enter a valid server invite code.';
  end if;

  select id into target_room
  from public.slungus_chat_rooms
  where kind = 'server' and lower(invite_code) = lower(btrim(code))
  limit 1;

  if target_room is null then
    raise exception 'That server invite code was not found.';
  end if;

  insert into public.slungus_chat_room_members (room_id, user_id, role)
  values (target_room, current_user_id, 'member')
  on conflict (room_id, user_id) do nothing;

  return target_room;
end;
$$;

revoke all on function public.join_slungus_server(text) from public;
grant execute on function public.join_slungus_server(text) to authenticated;
