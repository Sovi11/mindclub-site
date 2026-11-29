-- Badges and best streak, worked out from all of a player's history (the site only loads ~20 weeks).
-- Returns {best_streak, badges: [{id, earned_on, progress, goal}]}; the site names and draws them.
create or replace function public.my_badges()
returns json language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); out json;
begin
  if uid is null then raise exception 'not signed in'; end if;
  with days as (select distinct r.day from public.results r where r.user_id = uid),
  isl as (select min(d.day) as s, count(*)::int as len
            from (select day, day - (row_number() over (order by day))::int as grp from days) d group by d.grp),
  firsts as (select r.game, min(r.day) as f from public.results r where r.user_id = uid group by r.game),
  nth_game as (select f, row_number() over (order by f, game) as n from firsts),
  nth_res as (select r.day, row_number() over (order by r.day, r.created_at) as n from public.results r where r.user_id = uid),
  best as (select coalesce(max(len), 0) as b from isl),
  b(id, earned_on, progress, goal) as (
    select 'first', (select min(day) from days), (select count(*)::int from days), 1
    union all select 'streak3',  (select min(s + 2)  from isl where len >= 3),   (select b from best), 3
    union all select 'streak7',  (select min(s + 6)  from isl where len >= 7),   (select b from best), 7
    union all select 'streak30', (select min(s + 29) from isl where len >= 30),  (select b from best), 30
    union all select 'streak100',(select min(s + 99) from isl where len >= 100), (select b from best), 100
    union all select 'games5',   (select f from nth_game where n = 5),  (select count(*)::int from firsts), 5
    union all select 'games10',  (select f from nth_game where n = 10), (select count(*)::int from firsts), 10
    union all select 'results50',  (select day from nth_res where n = 50),  (select count(*)::int from nth_res), 50
    union all select 'results250', (select day from nth_res where n = 250), (select count(*)::int from nth_res), 250
    union all select 'wordle2', (select min(day) from public.results where user_id = uid and game = 'wordle' and score between 1 and 2), null, 1
    union all select 'perfectconn', (select min(day) from public.results where user_id = uid and game = 'connections' and score = 0), null, 1
    union all select 'nohints', (select min(day) from public.results where user_id = uid and game = 'strands' and score = 0), null, 1
    union all select 'squad', (select (f.created_at at time zone 'utc')::date from public.follows f where f.follower_id = uid
                                order by f.created_at offset 2 limit 1),
                              (select count(*)::int from public.follows where follower_id = uid), 3
    union all select 'challenger', (select min(c.created_at at time zone 'utc')::date from public.challenges c where c.from_user = uid), null, 1
  )
  select json_build_object('best_streak', (select b from best),
           'badges', coalesce(json_agg(json_build_object('id', b.id, 'earned_on', b.earned_on,
                                                         'progress', least(coalesce(b.progress, 0), b.goal), 'goal', b.goal)), '[]'::json))
    into out from b;
  return out;
end $$;
revoke all on function public.my_badges() from public, anon;
grant execute on function public.my_badges() to authenticated;
