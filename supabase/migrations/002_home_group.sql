begin;

create table public.home_group_questions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  question text not null check (char_length(btrim(question)) between 1 and 2000),
  created_at timestamptz not null default now(),
  discussed boolean not null default false
);
create index home_group_received on public.home_group_questions (created_at desc);

-- A single row serializes all changes by competing controllers. The distinct
-- entries in history are the used set, including skipped and manual draws.
create table public.home_group_state (
  id boolean primary key default true check (id),
  mode text not null default 'welcome' check (mode in ('welcome','qr','anonymous','discussion')),
  anonymous_id uuid references public.home_group_questions(id),
  discussion_id integer check (discussion_id between 1 and 50),
  history integer[] not null default '{}',
  position integer not null default 0 check (position between 0 and cardinality(history)),
  check ((mode = 'anonymous') = (anonymous_id is not null)),
  check ((mode = 'discussion') = (discussion_id is not null))
);
insert into public.home_group_state default values;

create table public.home_group_display_sessions (
  id boolean primary key default true check (id),
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null
);

alter table public.home_group_questions enable row level security;
alter table public.home_group_state enable row level security;
alter table public.home_group_display_sessions enable row level security;
revoke all on public.home_group_questions, public.home_group_state, public.home_group_display_sessions
  from public, anon, authenticated;
grant select, insert, update, delete on public.home_group_questions, public.home_group_state,
  public.home_group_display_sessions to service_role;

-- Cross-instance rolling cap, with no tracking identifiers. A retry of the
-- same form submission succeeds even when the response was lost.
create function public.home_group_submit(p_request uuid, p_text text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(802126, 1);
  if exists (select from public.home_group_questions where request_id = p_request) then
    return true;
  end if;
  if (select count(*) from public.home_group_questions
      where created_at > clock_timestamp() - interval '1 minute') >= 120 then
    return false;
  end if;
  insert into public.home_group_questions(request_id, question) values (p_request, p_text);
  return true;
end;
$$;

-- A null hash is passed ONLY by the server after checking the admin cookie.
-- Authorization and projection of the published row share one snapshot.
create function public.home_group_display(p_hash text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'mode', s.mode, 'text', q.question, 'discussion', s.discussion_id
  ))
  from public.home_group_state s
  left join public.home_group_questions q on q.id = s.anonymous_id
  where p_hash is null or exists (
    select from public.home_group_display_sessions where token_hash = p_hash and expires_at > now()
  );
$$;

create function public.home_group_admin(p_action jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  op text := p_action->>'type';
  s public.home_group_state;
  selected integer;
  idx integer;
  qid uuid;
begin
  if op <> 'read' then
    select * into strict s from public.home_group_state for update;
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
          update public.home_group_state set mode = 'welcome', anonymous_id = null;
        end if;
        delete from public.home_group_questions where id = qid;
      end if;
      if not found then return '{"conflict":true}'; end if;
    elsif op = 'issue' then
      insert into public.home_group_display_sessions(token_hash, expires_at)
        values (p_action->>'hash', now() + interval '8 hours')
        on conflict (id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at;
    elsif op = 'revoke' then
      delete from public.home_group_display_sessions;
    else
      raise exception 'Invalid home group action';
    end if;
    update public.home_group_state set mode = s.mode, discussion_id = s.discussion_id,
      anonymous_id = s.anonymous_id, history = s.history, position = s.position;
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

revoke all on function public.home_group_submit(uuid,text), public.home_group_display(text),
  public.home_group_admin(jsonb) from public, anon, authenticated;
grant execute on function public.home_group_submit(uuid,text), public.home_group_display(text),
  public.home_group_admin(jsonb) to service_role;
commit;
