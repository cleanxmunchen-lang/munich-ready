-- Permanent deletion of the event, including all questions and the TV session.
begin;
drop function if exists public.home_group_admin(jsonb);
drop function if exists public.home_group_display(text);
drop function if exists public.home_group_submit(uuid,text);
drop table if exists public.home_group_display_sessions;
drop table if exists public.home_group_state;
drop table if exists public.home_group_questions;
commit;
