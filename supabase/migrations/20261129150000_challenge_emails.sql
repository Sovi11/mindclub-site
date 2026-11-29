-- "X challenged you" emails, sent through Resend from the database.
-- Off until a Resend API key is stored in Vault under the name 'resend_api_key'
-- (Supabase dashboard: Project Settings > Vault, or: select vault.create_secret('re_...', 'resend_api_key');).
-- Limits: one email per person per 6 hours, at most 60 a day in total (Resend's free plan sends 100 a day,
-- and sign-in emails need the rest). People turn them off with the link in the email (?emails=off).
create extension if not exists pg_net with schema extensions;

alter table public.profiles add column if not exists email_challenges boolean not null default true;
grant update (email_challenges) on public.profiles to authenticated;

create table if not exists private.email_log (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  kind text not null,
  sent_at timestamptz not null default now()
);
create index if not exists email_log_user_idx on private.email_log (user_id, sent_at desc);

create or replace function private.html(t text) returns text language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;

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
  return new;   -- an email problem must never stop the challenge itself
end $$;

drop trigger if exists challenges_notify on public.challenges;
create trigger challenges_notify after insert on public.challenges
  for each row execute function private.notify_challenge();
