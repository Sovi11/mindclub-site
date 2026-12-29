-- Fold Call or Jam: foldcalljam.com's hand of the day. Matching the real player's move scores 0; any other move is a miss.
-- Apply BEFORE the site goes live: without it, saving a result fails with "unknown game".

-- 1. Accept the game.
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
                      'puzzlerush','zetamac','warmup','foldcalljam') then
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
    ('foldcalljam', 0, 0),        -- matched the real player; anything else is a miss
    ('krillion', -1000000, 0),
    ('puzzlerush', -999, 0),
    ('zetamac', -999, 0),
    ('warmup', 1, 36000)
  ) as r(game, lo, hi) where r.game = new.game;
  if new.score not between lo and hi then raise exception 'score out of range'; end if;
  return new;
end $function$;

-- 2. Challenge emails name the game properly.
create or replace function private.notify_challenge()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  key text; addr text; wants boolean; from_name text; from_handle text; gname text; link text; html text;
begin
  select ds.decrypted_secret into key from vault.decrypted_secrets ds where ds.name = 'resend_api_key';
  if key is null then return new; end if;

  select u.email, p.email_challenges into addr, wants
    from auth.users u join public.profiles p on p.id = u.id
   where u.id = new.to_user and not coalesce(u.is_anonymous, false);
  if addr is null or not wants then return new; end if;
  if exists (select 1 from private.email_log l where l.user_id = new.to_user and l.sent_at > now() - interval '6 hours') then return new; end if;
  if (select count(*) from private.email_log l where l.sent_at > now() - interval '1 day') >= 60 then return new; end if;

  select p.display_name, p.handle into from_name, from_handle from public.profiles p where p.id = new.from_user;
  gname := case new.game
    when 'mini' then 'Mini Crossword' when 'minisudoku' then 'Mini Sudoku' when 'hollowchess' then 'Hollow Chess'
    when 'puzzlerush' then 'Puzzle Rush' when 'foldcalljam' then 'Fold Call or Jam'
    else initcap(new.game) end;
  link := 'https://mindclub.in/?u=' || from_handle || '&g=' || new.game;

  html := '<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0d1b2a">'
    || '<p style="font-size:22px;font-weight:700;margin:0 0 12px">⚔️ ' || private.html(from_name) || ' challenged you</p>'
    || '<p style="font-size:16px;line-height:1.5;margin:0 0 8px">Beat their score on today''s <b>' || private.html(gname) || '</b>. '
    || 'You''ll see their result once you''ve played, so nothing gets spoiled.</p>'
    || case when coalesce(new.note, '') <> '' then '<p style="font-size:15px;color:#64748b;margin:0 0 8px">"' || private.html(new.note) || '"</p>' else '' end
    || '<p style="margin:20px 0"><a href="' || link || '" style="background:#0891b2;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Take the challenge</a></p>'
    || '<p style="font-size:12px;color:#94a3b8;margin-top:28px">You get this because ' || private.html(from_name) || ' (@' || private.html(from_handle)
    || ') challenged you on Mindclub. <a href="https://mindclub.in/?emails=off" style="color:#94a3b8">Turn off challenge emails</a>.</p></div>';

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || key, 'Content-Type', 'application/json'),
    body := jsonb_build_object(
      'from', 'Mindclub <noreply@mindclub.in>',
      'to', jsonb_build_array(addr),
      'subject', from_name || ' challenged you to today''s ' || gname,
      'html', html,
      'headers', jsonb_build_object('List-Unsubscribe', '<https://mindclub.in/?emails=off>')));
  insert into private.email_log (user_id, kind) values (new.to_user, 'challenge');
  return new;
exception when others then
  return new;
end $$;
