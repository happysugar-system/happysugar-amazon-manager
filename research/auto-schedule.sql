-- Run once per day at 08:15 JST (23:15 UTC). No existing jobs are edited.
select cron.schedule('hs-research-auto-daily','15 23 * * *',$job$
 select net.http_post(
  url:='https://osldblrpjmcpmxmucqwo.supabase.co/functions/v1/hs-research-auto',
  headers:=jsonb_build_object('Content-Type','application/json','x-research-cron',(select decrypted_secret from vault.decrypted_secrets where name='hs_research_auto_cron_token')),
  body:='{}'::jsonb,timeout_milliseconds:=100000
 ) where exists(select 1 from public.hs_research_auto_settings where id=1 and enabled);
$job$);
