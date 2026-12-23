-- Apply after 002. Keep the current question, history and TV link intact.
begin;
insert into public.home_group_state (id) values (true) on conflict (id) do nothing;

-- Supabase safeupdate requires an explicit filter even on singleton tables.
create or replace function public.home_group_admin(p_action jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  op text := p_action->>'type';
  s public.home_group_state;
  selected integer;
  idx integer;
  qid uuid;
begin
  if op <> 'read' then
    select * into strict s from public.home_group_state where id = true for update;
    if op in ('draw','next','skip','previous','select','visit') then
      if op in ('previous','visit') or (op = 'next' and s.position < cardinality(s.history)) then
        idx := case op when 'previous' then s.position - 1 when 'next' then s.position + 1
                      else (p_action->>'position')::integer end;
        selected := s.history[idx];
        if selected is null or (op = 'visit' and selected <> (p_action->>'id')::integer) then
          return '{"conflict":true}';
        end if;
        s.position := idx;
      else
        if op = 'select' then
          selected := (p_action->>'id')::integer;
        else
          select candidate::integer into selected
          from jsonb_array_elements_text(p_action->'eligible') as pool(candidate)
          where candidate::integer <> all(s.history)
          order by random() limit 1;
          if selected is null then return '{"exhausted":true}'; end if;
        end if;
        s.history := array_append(s.history, selected);
        s.position := cardinality(s.history);
      end if;
      if (p_action->>'publish')::boolean then
        s.mode := 'discussion';
        s.discussion_id := selected;
        s.anonymous_id := null;
      end if;
    elsif op = 'reset' then
      s.history := '{}';
      s.position := 0;
    elsif op in ('welcome','qr','anonymous','discussion') then
      s.mode := op;
      s.discussion_id := null;
      s.anonymous_id := null;
      if op = 'anonymous' then
        s.anonymous_id := (p_action->>'id')::uuid;
        if not exists (select from public.home_group_questions where id = s.anonymous_id) then
          return '{"conflict":true}';
        end if;
      elsif op = 'discussion' then
        s.discussion_id := (p_action->>'id')::integer;
      end if;
    elsif op in ('status','delete') then
      qid := (p_action->>'id')::uuid;
      if op = 'status' then
        update public.home_group_questions set discussed = (p_action->>'discussed')::boolean where id = qid;
      else
        if s.anonymous_id = qid then
          s.mode := 'welcome';
          s.anonymous_id := null;
          update public.home_group_state set mode = 'welcome', anonymous_id = null where id = true;
        end if;
        delete from public.home_group_questions where id = qid;
      end if;
      if not found then return '{"conflict":true}'; end if;
    elsif op = 'issue' then
      insert into public.home_group_display_sessions(token_hash, expires_at)
        values (p_action->>'hash', now() + interval '8 hours')
        on conflict (id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at;
    elsif op = 'revoke' then
      delete from public.home_group_display_sessions where id = true;
    else
      raise exception 'Invalid home group action';
    end if;
    update public.home_group_state set mode = s.mode, discussion_id = s.discussion_id,
      anonymous_id = s.anonymous_id, history = s.history, position = s.position
    where id = true;
  end if;

  return (select jsonb_build_object(
    'screen', public.home_group_display(null),
    'publishedId', st.anonymous_id,
    'history', st.history, 'position', st.position,
    'expires', (select expires_at from public.home_group_display_sessions where expires_at > now()),
    'inbox', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'text', question, 'created', created_at, 'discussed', discussed
    ) order by created_at desc, id) from public.home_group_questions), '[]'::jsonb)
  ) from public.home_group_state st);
end;
$$;

revoke all on function public.home_group_admin(jsonb) from public, anon, authenticated;
grant execute on function public.home_group_admin(jsonb) to service_role;
commit;
