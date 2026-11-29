-- Pre-launch bug test fixes.

-- 1. Profiles: the site only edits display_name, games and on_global. Handles go through set_handle
--    (format, reserved names, races); a direct PATCH could otherwise take @admin or @mindclub.
revoke insert, update on public.profiles from anon, authenticated;
grant update (display_name, games, on_global) on public.profiles to authenticated;

-- 2. Results: each game's score must be one parser.js can produce, so a hand-made API call
--    can't put a fake score at the top of the Everyone board. NULL means "played, no score";
--    1000000000 is a failed puzzle. Add new games here and in the list below.
create or replace function private.check_result()
returns trigger language plpgsql set search_path = '' as $$
declare lo integer; hi integer;
begin
  if tg_op = 'UPDATE' and new.game = old.game and new.day = old.day and new.score is not distinct from old.score then
    return new;   -- stars, label or puzzle changes on an existing result
  end if;
  if new.game not in ('wordle','connections','strands','mini','queens','tango','zip','pips','pinpoint','crossclimb',
                      'minisudoku','krillion','quordle','octordle','waffle','worldle','globle','framed','nerdle','hollowchess') then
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
    ('pips', 0, 286400),          -- level * 100000 + seconds
    ('hollowchess', 0, 186400),   -- 100000 unless solved first try, + seconds
    ('krillion', -1000000, 0)     -- points, stored negative
  ) as r(game, lo, hi) where r.game = new.game;
  if new.score not between lo and hi then raise exception 'score out of range'; end if;
  return new;
end $$;
