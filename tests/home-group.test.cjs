const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve, dirname } = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const ts = require('typescript');

// Mirror the existing admin tests without a live database or session.
function routes({ enabled = true, admin = false, data = true } = {}) {
  const calls = [];
  const overrides = {
    'server-only': {},
    './enabled': { homeGroupEnabled: () => enabled },
    '@/lib/admin-auth': { getAdminAuthStatus: () => admin ? 'authenticated' : 'unauthenticated' },
    '@/lib/supabase': { supabaseAdmin: { rpc(name, args) {
      calls.push({ name, args });
      return { data, error: null };
    } } },
  };
  const root = resolve(__dirname, '..');
  function load(path) {
    const file = path + '.ts';
    const mod = { exports: {} };
    const source = ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    function importModule(name) {
      if (Object.hasOwn(overrides, name)) return overrides[name];
      if (name.startsWith('@/')) return load(resolve(root, name.slice(2)));
      if (name.startsWith('.')) return load(resolve(dirname(file), name));
      return require(name);
    }
    new Function('require', 'module', 'exports', source)(importModule, mod, mod.exports);
    return mod.exports;
  }
  return {
    calls, form: load(resolve(root, 'app/api/questions/route')),
    admin: load(resolve(root, 'app/api/admin/home-group/route')),
    display: load(resolve(root, 'app/api/questions/display/route')),
  };
}

function post(body) {
  return new Request('https://localhost/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

test('disabled module and unauthorized operations stop before accessing storage', async () => {
  for (const enabled of [false, true]) {
    const env = routes({ enabled });
    const expected = enabled ? 401 : 404;
    assert.equal((await env.admin.GET()).status, expected);
    assert.equal((await env.admin.POST(post({ type: 'issue' }))).status, expected);
    assert.equal((await env.display.GET(new Request('https://localhost/'))).status, expected);
    if (!enabled) assert.equal((await env.form.POST(post({}))).status, 404);
    assert.equal(env.calls.length, 0);
  }
});

test('public endpoint validates, normalizes, accepts only the submission and returns no question data', async () => {
  const env = routes();
  const requestId = randomUUID();
  for (const question of ['', ' \u200b ', '\u0000', 'a'.repeat(2001)]) {
    assert.equal((await env.form.POST(post({ requestId, question }))).status, 400);
  }
  assert.equal(env.calls.length, 0);
  const input = post({ requestId, question: '  Почему?\r\nКак?  ' });
  const result = await env.form.POST(input.clone());
  assert.deepEqual(await result.json(), { ok: true });
  assert.deepEqual(env.calls, [{ name: 'home_group_submit', args: { p_request: requestId, p_text: 'Почему?\nКак?' } }]);
  assert.equal((await routes({ data: false }).form.POST(input)).status, 429);
});

test('category pool and publication default come from the server', async () => {
  const env = routes({ admin: true, data: { screen: { mode: 'welcome' } } });
  await env.admin.POST(post({ type: 'draw', category: 'faith', eligible: [42] }));
  const { eligible, publish } = env.calls[0].args.p_action;
  assert.deepEqual(eligible, [1,2,3,4,5,6,7,8,9,10]);
  assert.equal(publish, false);
  assert.equal((await env.admin.POST(post({ type: 'discussion', id: 51 }))).status, 400);
});

test('admin display checks the session on every read and never falls back from an invalid TV credential', async () => {
  const display = 'https://localhost/api/questions/display';
  const env = routes({ admin: true, data: { mode: 'qr', inbox: ['Скрыто'] } });
  const result = await env.display.GET(new Request(display));
  assert.equal(result.status, 200);
  assert.match(result.headers.get('Cache-Control'), /no-store/);
  assert.deepEqual(await result.json(), { mode: 'qr' });
  assert.deepEqual(env.calls, [{ name: 'home_group_display', args: { p_hash: null } }]);
  const revoked = new Request(display, { headers: { authorization: 'Bearer invalid' } });
  assert.equal((await env.display.GET(revoked)).status, 401);
  assert.equal(env.calls.length, 1);
  assert.equal((await routes().display.GET(new Request(display))).status, 401);
});

test('TV gets a projection of the published question and sends only a digest to storage', async () => {
  const env = routes({ admin: true, data: { screen: { mode: 'welcome' } } });
  const { link } = await (await env.admin.POST(post({ type: 'issue' }))).json();
  const token = new URL(link).hash.slice(1);
  assert.match(token, /^[\w-]{43}$/);
  const hash = createHash('sha256').update(token).digest('hex');
  assert.equal(env.calls[0].args.p_action.hash, hash);
  const request = new Request('https://localhost/', { headers: { authorization: 'Bearer ' + token } });
  const tv = routes({ data: { mode: 'anonymous', text: 'Вопрос', inbox: ['Скрыто'], created: 3 } });
  const result = await tv.display.GET(request);
  assert.deepEqual(tv.calls, [{ name: 'home_group_display', args: { p_hash: hash } }]);
  assert.deepEqual(await result.json(), { mode: 'anonymous', text: 'Вопрос' });
  assert.equal((await tv.admin.GET()).status, 401);
  assert.equal((await routes({ data: null, admin: true }).display.GET(request)).status, 401);
});
