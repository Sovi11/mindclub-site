-- Warm-up: Mindclub's own 15-second game. Scores are tenths of a second (24.0s = 240), lower is better.
-- Also lets the visit counter record how many guests get a first score.
-- Apply BEFORE the site goes live: without it, saving a warm-up fails with "unknown game" and the new counts are dropped.

create or replace function private.check_result()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
declare lo integer; hi integer;
begin
  if tg_op = 'UPDATE' and new.game = old.game and new.day = old.day and new.score is not distinct from old.score then
    return new;
  end if;
  if new.game not in ('wordle','connections','strands','mini','queens','tango','zip','pips','pinpoint','crossclimb',
                      'minisudoku','krillion','quordle','octordle','waffle','worldle','globle','framed','nerdle','hollowchess',
                      'puzzlerush','zetamac','warmup') then
    raise exception 'unknown game';
  end if;
  if new.day not between current_date - 9 and current_date + 1 then raise exception 'day out of range'; end if;
  if new.score is null or new.score = 1000000000 then return new; end if;
  select r.lo, r.hi into lo, hi from (values
    ('wordle', 1, 6), ('worldle', 1, 6), ('nerdle', 1, 6), ('framed', 1, 6),
    ('connections', 0, 3), ('strands', 0, 50), ('pinpoint', 1, 5),
    ('quordle', 4, 40), ('octordle', 8, 200), ('waffle', -5, 0), ('globle', 1, 1000),
    ('mini', 1, 86400), ('queens', 1, 86400), ('tango', 1, 86400), ('zip', 1, 86400),
    ('crossclimb', 1, 86400), ('minisudoku', 1, 86400),
    ('pips', 0, 286400),
    ('hollowchess', 0, 186400),
    ('krillion', -1000000, 0),
    ('puzzlerush', -999, 0),
    ('zetamac', -999, 0),
    ('warmup', 1, 36000)
  ) as r(game, lo, hi) where r.game = new.game;
  if new.score not between lo and hi then raise exception 'score out of range'; end if;
  return new;
end $function$;

create or replace function public.count_visit(p_path text, p_source text default ''::text, p_event text default 'view'::text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  ev text := lower(coalesce(p_event, ''));
  pa text := left(regexp_replace(coalesce(p_path, '/'), '[^A-Za-z0-9/_.-]', '', 'g'), 60);
  so text := left(regexp_replace(lower(coalesce(p_source, '')), '[^a-z0-9._-]', '', 'g'), 60);
begin
  -- guest_first: a guest's first ever score. guest_play: a guest with no score left for another site's game.
  if ev not in ('view', 'return', 'try_guest', 'google', 'email', 'cta', 'extension',
                'log', 'nudge_remind', 'nudge_keep', 'nudge_home', 'nudge_play', 'feedback', 'back_skip', 'demo_try', 'demo_save',
                'guest_first', 'guest_play', 'warm_start', 'warm_done', 'warm_skip', 'warm_share') then return; end if;
  if pa = '' then pa := '/'; end if;
  insert into private.visit_counts (day, path, source, event, n) values (current_date, pa, so, ev, 1)
  on conflict (day, path, source, event) do update set n = private.visit_counts.n + 1;
end $function$;
