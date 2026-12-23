-- Run only against an isolated, empty test database after migrations 002 and 003, with safeupdate enabled where available.
begin;
do $$
declare
  role_name text;
  relation text;
  fn text;
begin
  foreach role_name in array array['anon', 'authenticated'] loop
    foreach relation in array array['home_group_questions', 'home_group_state', 'home_group_display_sessions'] loop
      assert (select relrowsecurity from pg_class where oid = ('public.' || relation)::regclass);
      assert not has_table_privilege(role_name, 'public.' || relation, 'select, insert, update, delete');
    end loop;
    foreach fn in array array['home_group_admin(jsonb)', 'home_group_submit(uuid,text)', 'home_group_display(text)'] loop
      assert not has_function_privilege(role_name, 'public.' || fn, 'execute');
    end loop;
  end loop;
end;
$$;
set local role service_role;
do $$
declare
  request_id uuid := gen_random_uuid();
  qid uuid;
  snapshot jsonb;
  pool jsonb := (select jsonb_agg(i) from generate_series(1,50) i);
  hash text := repeat('a',64);
begin
  assert (select count(*) from public.home_group_state where id = true) = 1;
  assert public.home_group_admin('{"type":"qr"}')->'screen' = '{"mode":"qr"}'::jsonb;
  assert public.home_group_display(null) = '{"mode":"qr"}'::jsonb;
  assert public.home_group_admin('{"type":"welcome"}')->'screen' = '{"mode":"welcome"}'::jsonb;
  assert public.home_group_submit(request_id, 'Вопрос');
  assert public.home_group_submit(request_id, 'Вопрос');
  assert (select count(*) from public.home_group_questions) = 1;
  select id into qid from public.home_group_questions;
  assert public.home_group_display(hash) is null;
  perform public.home_group_admin(jsonb_build_object('type','issue','hash',hash));
  assert public.home_group_display(hash) = '{"mode":"welcome"}'::jsonb;
  perform public.home_group_admin(jsonb_build_object('type','anonymous','id',qid));
  assert public.home_group_display(hash) = '{"mode":"anonymous","text":"Вопрос"}'::jsonb;
  perform public.home_group_admin(jsonb_build_object('type','delete','id',qid));
  assert public.home_group_display(hash) = '{"mode":"welcome"}'::jsonb;
  for i in 1..50 loop
    snapshot := public.home_group_admin(jsonb_build_object('type','draw','eligible',pool));
    assert jsonb_array_length(snapshot->'history') = i;
    assert (select count(distinct value) from jsonb_array_elements(snapshot->'history')) = i;
  end loop;
  assert public.home_group_admin(jsonb_build_object('type','draw','eligible',pool)) = '{"exhausted":true}'::jsonb;
  assert public.home_group_display(hash) = '{"mode":"welcome"}'::jsonb;
  assert public.home_group_admin('{"type":"previous","publish":true}')->>'position' = '49';
  assert public.home_group_display(hash)->>'mode' = 'discussion';
  assert public.home_group_admin('{"type":"reset"}')->'history' = '[]'::jsonb;
  perform public.home_group_admin('{"type":"revoke"}');
  assert public.home_group_display(hash) is null;
  perform public.home_group_admin(jsonb_build_object('type','issue','hash',hash));
  update public.home_group_display_sessions set expires_at = now() - interval '1 minute' where id = true;
  assert public.home_group_display(hash) is null;
  for i in 1..120 loop
    assert public.home_group_submit(gen_random_uuid(), 'Вопрос');
  end loop;
  assert not public.home_group_submit(gen_random_uuid(), 'Вопрос');
end;
$$;
rollback;
