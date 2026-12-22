// Explicit production integration check. Creates only labelled test users/data.
// Credentials stay in an ignored local file; tokens/keys are never printed.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.join(root, '.env') });
const url = process.env.SUPABASE_URL;
assert.equal(new URL(url).hostname, 'kktbggtksdulwgemmccp.supabase.co', 'Unexpected project; stop.');
assert(process.env.SUPABASE_SERVICE_ROLE_KEY, 'Set SUPABASE_SERVICE_ROLE_KEY in the root .env first.');
const key = process.env.SUPABASE_ANON_KEY;
assert(key, 'SUPABASE_ANON_KEY is required.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, options);
const anon = createClient(url, key, options);
const credentialsPath = path.join(root, '.env.rls-test.local');
const credentials = fs.existsSync(credentialsPath) ? dotenv.parse(fs.readFileSync(credentialsPath)) : {};
const resume = process.argv.includes('--resume');
const reportPath = path.join(root, 'supabase/rls-test-results.json');
const previous = resume ? JSON.parse(fs.readFileSync(reportPath, 'utf8')) : null;
assert(!previous || previous.project === 'kktbggtksdulwgemmccp');
const results = previous ? previous.results.filter(x => x.passed) : [];
const completed = name => results.some(x => x.name === name && x.passed);
const accounts = [];
const run = previous?.run || randomUUID();
const protectedTables = new Set(['mcp_proposals', 'mcp_audit_logs', 'deadline_plan_drafts']);
const insertOnly = new Set(['daily_motivation_quotes']);
const uploads = [];
const ok = (name) => { if (!completed(name)) { results.push({ name, passed: true }); console.log(`PASS ${name}`); } };
const saveCredentials = () => fs.writeFileSync(credentialsPath,
  '# Production RLS test accounts only. Do not commit or share.\n' +
  Object.entries(credentials).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 });
const must = async (query, label) => {
  const { data, error } = await query;
  assert(!error, `${label}: ${error?.code} ${error?.message}`);
  return data;
};
const denied = async (query, label, code = '42501') => {
  if (completed(label)) return;
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    response = await query;
    if (response.error?.code || !response.error?.message?.includes('fetch failed')) break;
  }
  const { error } = response;
  assert(error, `${label}: unexpectedly allowed`);
  assert.equal(error.code, code, `${label}: unexpected error ${error.code}: ${error.message}`);
  ok(label);
};
const hidden = async (query, label) => {
  if (completed(label)) return;
  const data = await must(query, label);
  assert.deepEqual(data, [], label);
  ok(label);
};

try {
  for (const label of ['A', 'B']) {
    const prefix = `RLS_TEST_${label}`;
    if (!credentials[`${prefix}_ID`]) {
      const email = `rls-${label.toLowerCase()}-${randomBytes(6).toString('hex')}@example.com`;
      const password = randomBytes(30).toString('base64url') + '!aA9';
      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
        app_metadata: { rls_test_suite: 'owner-hardening-v1' },
        user_metadata: { full_name: `RLS test ${label}` },
      });
      assert(!error && data.user, `Create test user ${label}: ${error?.message}`);
      Object.assign(credentials, { [`${prefix}_ID`]: data.user.id, [`${prefix}_EMAIL`]: email, [`${prefix}_PASSWORD`]: password });
      saveCredentials();
    }
    const id = credentials[`${prefix}_ID`];
    const lookup = await admin.auth.admin.getUserById(id);
    assert.equal(lookup.data.user?.app_metadata.rls_test_suite, 'owner-hardening-v1', 'Refuse to reuse a non-test user.');
    const client = createClient(url, key, options);
    const login = await client.auth.signInWithPassword({
      email: credentials[`${prefix}_EMAIL`], password: credentials[`${prefix}_PASSWORD`],
    });
    assert(!login.error && login.data.user?.id === id, `Sign in ${label}: ${login.error?.message}`);
    accounts.push({ label, id, client, email: credentials[`${prefix}_EMAIL`], fixtures: {} });
    ok(`Auth API login ${label}`);
  }

  for (const a of accounts) {
    const ids = Object.fromEntries(['courses', 'daily_plans', 'roadmap_items', 'deadlines', 'deadline_phases', 'deadline_tasks', 'schedule_events', 'practice_exams'].map(t => [t, randomUUID()]));
    const specs = [
      ['profiles', { id: a.id, email: a.email, full_name: `RLS test ${a.label}` }],
      ['courses', { code: `RLS-${run.slice(0, 8)}`, name: `RLS test ${a.label}` }],
      ['daily_plans', { plan_date: '2098-01-01', goal_title: 'RLS test', course_id: ids.courses }],
      ['roadmap_items', { topic: 'RLS test', course_id: ids.courses }],
      ['materials', { title: 'RLS test', course_id: ids.courses }],
      ['grade_items', { name: 'RLS test', weight: 10, course_id: ids.courses }],
      ['deadlines', { title: 'RLS test', due_at: '2098-02-01T12:00:00Z', course_id: ids.courses }],
      ['deadline_phases', { title: 'RLS test', deadline_id: ids.deadlines }],
      ['deadline_tasks', { title: 'RLS test', deadline_id: ids.deadlines, phase_id: ids.deadline_phases }],
      ['schedule_events', { title: 'RLS test', event_type: 'self_study', course_id: ids.courses, deadline_id: ids.deadlines, deadline_task_id: ids.deadline_tasks }],
      ['roadmap_sessions', { title: 'RLS test', roadmap_item_id: ids.roadmap_items, course_id: ids.courses, schedule_event_id: ids.schedule_events }],
      ['notes', { title: 'RLS test', note_type: 'session', course_id: ids.courses, daily_plan_id: ids.daily_plans }],
      ['practice_exams', { title: 'RLS test', exam_format: 'text', course_id: ids.courses }],
      ['practice_attempts', { exam_id: ids.practice_exams }],
      ['daily_motivation_quotes', { quote_date: '2098-01-01', quote_id: `rls-${run}` }],
      ['mcp_proposals', { title: 'RLS test', proposal_type: 'daily_plan', payload: {} }],
      ['mcp_audit_logs', { action: 'rls_test', entity_type: 'test', actor: 'server' }],
      ['deadline_plan_drafts', { deadline_id: ids.deadlines, draft_payload: {} }],
    ];
    if (resume) {
      assert(previous.accounts.some(x => x.id === a.id && x.label === a.label), 'Resume account mismatch.');
      for (const [table] of specs) {
        const rows = await must(a.client.from(table).select('*').eq(table === 'profiles' ? 'id' : 'user_id', a.id).limit(2), `resume ${table}`);
        assert.equal(rows.length, 1, `Resume requires exactly one existing fixture in ${table}; use a fresh run otherwise.`);
        a.fixtures[table] = rows[0];
      }
      continue;
    }
    // Unique dates belong only to these labelled accounts, allowing safe reruns.
    await must(admin.from('daily_motivation_quotes').delete().eq('user_id', a.id).eq('quote_date', '2098-01-01'), 'reset test quote');
    await must(admin.from('daily_plans').delete().eq('user_id', a.id).eq('plan_date', '2098-01-01'), 'reset test date');
    for (const [table, fields] of specs) {
      const row = table === 'profiles' ? fields : { id: ids[table] || randomUUID(), user_id: a.id, ...fields };
      if (table === 'profiles') await must(a.client.from(table).upsert(row), `${a.label} profile`);
      else await must((protectedTables.has(table) ? admin : a.client).from(table).insert(row), `${a.label} insert ${table}`);
      a.fixtures[table] = row;
    }
    ok(`${a.label}: created fixtures for all 18 tables`);
  }

  for (const a of accounts) {
    const b = accounts.find(x => x !== a);
    if (completed(`${a.label}: own delete and SET NULL retain ownership`)) continue;
    const tableChecksComplete = completed(`anon cannot read deadline_plan_drafts (${a.label})`);
    for (const [table, row] of tableChecksComplete ? [] : Object.entries(a.fixtures)) {
      const own = await must(a.client.from(table).select('id').eq('id', row.id), `${table} own read`);
      assert.equal(own.length, 1);
      ok(`${a.label}: own read ${table}`);
      await hidden(b.client.from(table).select('id').eq('id', row.id), `${b.label}: cross read ${table}`);
      if (protectedTables.has(table)) {
        const copy = { ...row, id: randomUUID() };
        await denied(a.client.from(table).insert(copy), `${a.label}: cannot forge ${table}`);
        await denied(a.client.from(table).update({ [table === 'mcp_audit_logs' ? 'action' : 'status']: table === 'mcp_audit_logs' ? 'fake' : table === 'mcp_proposals' ? 'approved' : 'applied' }).eq('id', row.id), `${a.label}: cannot change protected state ${table}`);
        await denied(a.client.from(table).delete().eq('id', row.id), `${a.label}: cannot delete ${table}`);
        await denied(anon.from(table).select('id'), `anon cannot read ${table} (${a.label})`);
        continue;
      }
      await hidden(anon.from(table).select('id').eq('id', row.id), `anon read blocked ${table} (${a.label})`);
      const ownerCol = table === 'profiles' ? 'id' : 'user_id';
      const unchanged = table === 'profiles' ? { full_name: row.full_name } : { user_id: a.id };
      await hidden(b.client.from(table).update(unchanged).eq('id', row.id).select('id'), `${b.label}: cross update ${table}`);
      await hidden(b.client.from(table).delete().eq('id', row.id).select('id'), `${b.label}: cross delete ${table}`);
      if (!insertOnly.has(table)) {
        const updated = await must(a.client.from(table).update(unchanged).eq('id', row.id).select('id'), `${table} own update`);
        assert.equal(updated.length, 1);
        ok(`${a.label}: own update ${table}`);
        await denied(a.client.from(table).update({ [ownerCol]: b.id }).eq('id', row.id), `${a.label}: cannot reassign ${table}`);
      }
      if (table !== 'profiles') await denied(a.client.from(table).insert({ ...row, id: randomUUID(), user_id: b.id }), `${a.label}: cannot insert as ${b.label} ${table}`);
    }

    const links = [
      ['roadmap_items', 'course_id', 'courses'], ['materials', 'course_id', 'courses'],
      ['schedule_events', 'course_id', 'courses'], ['daily_plans', 'course_id', 'courses'],
      ['notes', 'course_id', 'courses'], ['notes', 'daily_plan_id', 'daily_plans'],
      ['grade_items', 'course_id', 'courses'], ['practice_exams', 'course_id', 'courses'],
      ['practice_attempts', 'exam_id', 'practice_exams'], ['roadmap_sessions', 'roadmap_item_id', 'roadmap_items'],
      ['roadmap_sessions', 'course_id', 'courses'], ['roadmap_sessions', 'schedule_event_id', 'schedule_events'],
      ['deadlines', 'course_id', 'courses'], ['deadline_phases', 'deadline_id', 'deadlines'],
      ['deadline_tasks', 'deadline_id', 'deadlines'], ['deadline_tasks', 'phase_id', 'deadline_phases'],
      ['deadline_plan_drafts', 'deadline_id', 'deadlines'], ['schedule_events', 'deadline_id', 'deadlines'],
      ['schedule_events', 'deadline_task_id', 'deadline_tasks'],
    ];
    for (const [child, column, parent] of links) {
      // Admin also must obey FK ownership, covering privileged backend writes.
      const writer = protectedTables.has(child) ? admin : a.client;
      await denied(writer.from(child).update({ [column]: b.fixtures[parent].id }).eq('id', a.fixtures[child].id), `${a.label}: FK ${child}.${column} rejects other owner`, '23503');
    }

    // Check PostgREST embedding after replacing single-column foreign keys.
    await must(a.client.from('notes').select('id,courses(code),daily_plans(goal_title)').eq('id', a.fixtures.notes.id), 'embedded relationships');
    ok(`${a.label}: PostgREST embedded relationships`);
    const file = `${a.id}/rls-tests/${run}.txt`;
    await must(a.client.storage.from('study-docs').upload(file, new Blob(['RLS test'], { type: 'text/plain' })), 'own upload');
    uploads.push({ client: a.client, file });
    const ownDownload = await a.client.storage.from('study-docs').download(file);
    assert(!ownDownload.error && ownDownload.data);
    const otherDownload = await b.client.storage.from('study-docs').download(file);
    assert(otherDownload.error && !otherDownload.data);
    const otherSign = await b.client.storage.from('study-docs').createSignedUrl(file, 60);
    assert(otherSign.error && !otherSign.data);
    const otherUpload = await b.client.storage.from('study-docs').upload(`${a.id}/rls-tests/forged-${run}.txt`, new Blob(['fake']));
    assert(otherUpload.error);
    ok(`${a.label}: Storage own access / cross download, sign and upload blocked`);

    // Delete-action regression: null only the link, retain the owner's UID.
    const tempCourse = { id: randomUUID(), user_id: a.id, code: `DEL-${run.slice(0, 8)}`, name: 'RLS delete fixture' };
    const tempNote = { id: randomUUID(), user_id: a.id, note_type: 'session', course_id: tempCourse.id, title: 'RLS delete fixture' };
    const tempMaterial = { id: randomUUID(), user_id: a.id, course_id: tempCourse.id, title: 'RLS cascade fixture' };
    await must(a.client.from('courses').insert(tempCourse), 'temporary course');
    await must(a.client.from('notes').insert(tempNote), 'temporary note');
    await must(a.client.from('materials').insert(tempMaterial), 'temporary material');
    await must(a.client.from('courses').delete().eq('id', tempCourse.id), 'own delete');
    const note = await must(a.client.from('notes').select('user_id,course_id').eq('id', tempNote.id).single(), 'SET NULL');
    assert.equal(note.user_id, a.id); assert.equal(note.course_id, null);
    await hidden(a.client.from('materials').select('id').eq('id', tempMaterial.id), `${a.label}: CASCADE preserved`);
    await must(a.client.from('notes').delete().eq('id', tempNote.id), 'cleanup temporary note');
    ok(`${a.label}: own delete and SET NULL retain ownership`);
  }
  console.log(`All ${results.length} checks passed. Credentials: .env.rls-test.local (ignored by Git).`);
} catch (error) {
  results.push({ name: error.message, passed: false });
  console.error(`FAIL ${error.message}`);
  process.exitCode = 1;
} finally {
  for (const { client, file } of uploads) {
    const cleanup = await client.storage.from('study-docs').remove([file]);
    if (cleanup.error) { results.push({ name: `Storage cleanup: ${cleanup.error.message}`, passed: false }); process.exitCode = 1; }
  }
  for (const { client } of accounts) await client.auth.signOut();
  fs.writeFileSync(reportPath, JSON.stringify({
    project: 'kktbggtksdulwgemmccp', run, checkedAt: new Date().toISOString(),
    accounts: accounts.map(({ label, id }) => ({ label, id })),
    priorInterruptedChecks: previous ? [...(previous.priorInterruptedChecks || []), ...previous.results.filter(x => !x.passed)] : [], results,
  }, null, 2) + '\n');
}
