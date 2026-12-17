-- Applied to the haggle-house Supabase project on 17 Dec 2026 (kept here as a record).
-- Every game event the server reports: players starting, days ending, games ending, feedback, AI decisions.
create table public.events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null,
  player text,
  session_id text,
  data jsonb not null default '{}'::jsonb
);
create index events_kind_time on public.events (kind, created_at desc);
comment on table public.events is 'Haggle House usage log. Written only by the game server (secret key). No public access.';

-- Lock it: Row Level Security on and no policies, so the public (publishable) key can neither read nor write.
alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;

-- Easy-to-read views for Milestone 3 proof (India time). security_invoker keeps the same lock.
create view public.m3_players with (security_invoker = true) as
select to_char(created_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH24:MI') as time_ist,
       player, data->>'mode' as mode, data->>'device' as device, data->>'screen' as screen,
       (data->>'returning')::boolean as returning_player, session_id
from public.events where kind = 'session_start' order by created_at desc;

create view public.m3_feedback with (security_invoker = true) as
select to_char(created_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH24:MI') as time_ist,
       player, (data->>'rating')::int as stars, data->>'fun' as most_fun, data->>'issue' as confusing_or_broken,
       data->>'where' as asked_at, session_id
from public.events where kind = 'feedback' order by created_at desc;

create view public.m3_progress with (security_invoker = true) as
select to_char(created_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH24:MI') as time_ist,
       player, kind, coalesce(data->>'day', data->>'dayReached') as day,
       (data->>'won')::boolean as won, data->>'score' as score, data->>'deals' as deals, data->>'auctionsWon' as auctions_won,
       session_id
from public.events where kind in ('day_end', 'session_end') order by created_at desc;

revoke all on public.m3_players, public.m3_feedback, public.m3_progress from anon, authenticated;

grant usage on schema public to service_role;
grant insert, select on public.events to service_role;
grant select on public.m3_players, public.m3_feedback, public.m3_progress to service_role;
