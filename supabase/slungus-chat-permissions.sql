-- Slungus Chat: authenticated table permissions and row-level security.
-- Run this AFTER the main Slungus Chat table schema and slungus-chat-setup.sql.
-- Safe to re-run: policies are dropped/recreated; existing chat rows are not changed.

begin;

-- A SECURITY DEFINER membership check avoids recursive RLS on room_members.
create or replace function public.is_slungus_chat_room_member(target_room uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.slungus_chat_room_members m
      where m.room_id = target_room
        and m.user_id = auth.uid()
    );
$$;

revoke all on function public.is_slungus_chat_room_member(uuid) from public;
grant execute on function public.is_slungus_chat_room_member(uuid) to authenticated;

-- Profiles are readable by signed-in users so chat can display usernames.
alter table public.profiles enable row level security;
drop policy if exists "Slungus Chat: signed-in users read profiles" on public.profiles;
create policy "Slungus Chat: signed-in users read profiles"
  on public.profiles for select to authenticated
  using (true);

-- Friend requests: only either participant can read; the sender creates requests.
alter table public.slungus_friend_requests enable row level security;
drop policy if exists "Slungus Chat: participants read friend requests" on public.slungus_friend_requests;
create policy "Slungus Chat: participants read friend requests"
  on public.slungus_friend_requests for select to authenticated
  using (auth.uid() = from_user or auth.uid() = to_user);

drop policy if exists "Slungus Chat: sender creates friend requests" on public.slungus_friend_requests;
create policy "Slungus Chat: sender creates friend requests"
  on public.slungus_friend_requests for insert to authenticated
  with check (auth.uid() = from_user and to_user <> auth.uid());

-- Room metadata and membership are visible only to members of that room.
alter table public.slungus_chat_rooms enable row level security;
drop policy if exists "Slungus Chat: members read rooms" on public.slungus_chat_rooms;
create policy "Slungus Chat: members read rooms"
  on public.slungus_chat_rooms for select to authenticated
  using (public.is_slungus_chat_room_member(id));

alter table public.slungus_chat_room_members enable row level security;
drop policy if exists "Slungus Chat: members read room membership" on public.slungus_chat_room_members;
create policy "Slungus Chat: members read room membership"
  on public.slungus_chat_room_members for select to authenticated
  using (public.is_slungus_chat_room_member(room_id));

-- Messages are readable by room members and can only be sent as the current user.
alter table public.slungus_chat_messages enable row level security;
drop policy if exists "Slungus Chat: members read messages" on public.slungus_chat_messages;
create policy "Slungus Chat: members read messages"
  on public.slungus_chat_messages for select to authenticated
  using (public.is_slungus_chat_room_member(room_id));

drop policy if exists "Slungus Chat: members send messages" on public.slungus_chat_messages;
create policy "Slungus Chat: members send messages"
  on public.slungus_chat_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_slungus_chat_room_member(room_id)
  );

-- Explicit table grants are still required in addition to RLS policies.
grant select on public.profiles to authenticated;
grant select, insert on public.slungus_friend_requests to authenticated;
grant select on public.slungus_chat_rooms to authenticated;
grant select on public.slungus_chat_room_members to authenticated;
grant select, insert on public.slungus_chat_messages to authenticated;

-- The app uses private Realtime broadcast channels for voice-call signaling.
-- Authorize only authenticated members of the room named by the channel topic.
create or replace function public.can_access_slungus_chat_topic(topic text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
    and topic ~ '^slungus-room:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and public.is_slungus_chat_room_member(
      substring(topic from '^slungus-room:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$')::uuid
    );
$$;

revoke all on function public.can_access_slungus_chat_topic(text) from public;
grant execute on function public.can_access_slungus_chat_topic(text) to authenticated;

drop policy if exists "Slungus Chat: room members receive private broadcasts" on realtime.messages;
create policy "Slungus Chat: room members receive private broadcasts"
  on realtime.messages for select to authenticated
  using (public.can_access_slungus_chat_topic(realtime.topic()));

drop policy if exists "Slungus Chat: room members send private broadcasts" on realtime.messages;
create policy "Slungus Chat: room members send private broadcasts"
  on realtime.messages for insert to authenticated
  with check (public.can_access_slungus_chat_topic(realtime.topic()));

commit;
