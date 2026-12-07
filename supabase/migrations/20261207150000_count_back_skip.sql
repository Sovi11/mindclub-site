-- Count "Didn't play" on the back-from-a-game banner, so we can see how often people bounce off a game.
create or replace function public.count_visit(p_path text, p_source text default ''::text, p_event text default 'view'::text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  ev text := lower(coalesce(p_event, ''));
  pa text := left(regexp_replace(coalesce(p_path, '/'), '[^A-Za-z0-9/_.-]', '', 'g'), 60);
  so text := left(regexp_replace(lower(coalesce(p_source, '')), '[^a-z0-9._-]', '', 'g'), 60);
begin
  if ev not in ('view', 'return', 'try_guest', 'google', 'email', 'cta', 'extension',
                'log', 'nudge_remind', 'nudge_keep', 'nudge_home', 'nudge_play', 'feedback', 'back_skip') then return; end if;
  if pa = '' then pa := '/'; end if;
  insert into private.visit_counts (day, path, source, event, n) values (current_date, pa, so, ev, 1)
  on conflict (day, path, source, event) do update set n = private.visit_counts.n + 1;
end $$;
