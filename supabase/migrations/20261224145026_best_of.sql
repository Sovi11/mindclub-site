-- "Best of" on the Leaderboard: each person's best result ever in a game, e.g. Best of Krillion.
-- The Everyone board promises totals only, so this one is opt-in: nobody's score shows until they join.
-- Today's results stay out until the day is over everywhere, so nothing is spoiled.
alter table public.profiles add column if not exists on_best boolean not null default false;
grant update (on_best) on public.profiles to authenticated;

create or replace function public.best_of()
returns table (game text, mode text, rank integer, user_id uuid, display_name text, handle text, label text, times integer)
language plpgsql stable security definer set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  return query
  with res as (
    select r.user_id, r.game, r.score, r.label,
           case when r.game in ('puzzlerush', 'zetamac') then split_part(coalesce(r.puzzle, ''), ' ', 2)
                when r.game = 'pips' then split_part(r.label, ' ', 1) else '' end as md
      from public.results r
      join public.profiles pr on pr.id = r.user_id and (pr.on_best or pr.id = auth.uid())
      join auth.users u on u.id = r.user_id and not coalesce(u.is_anonymous, false)
     where r.score is not null and r.score < 1000000000            -- solved, with a score
       and r.day < (now() at time zone 'UTC' - interval '12 hours')::date
  ),
  best as (
    select distinct on (s.user_id, s.game, s.md) s.user_id, s.game, s.md, s.score, s.label,
           (count(*) over (partition by s.user_id, s.game, s.md, s.score))::int as hits
      from res s order by s.user_id, s.game, s.md, s.score
  ),
  ranked as (
    select b.*, (rank() over (partition by b.game, b.md order by b.score, b.hits desc))::int as rk from best b
  )
  select k.game, k.md, k.rk, k.user_id, pr.display_name, pr.handle, k.label, k.hits
    from ranked k join public.profiles pr on pr.id = k.user_id
   where k.rk <= 20 or k.user_id = auth.uid()
   order by k.game, k.md, k.rk, pr.display_name;
end $function$;

revoke all on function public.best_of() from public, anon;
grant execute on function public.best_of() to authenticated;
