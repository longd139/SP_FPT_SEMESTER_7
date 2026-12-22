// Exercises the built Express backend against production using only labelled
// accounts created by verify-production-rls.mjs. No privileged keys are logged.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.join(root, '.env') });
assert.equal(new URL(process.env.SUPABASE_URL).hostname, 'kktbggtksdulwgemmccp.supabase.co');
assert(process.env.SUPABASE_SERVICE_ROLE_KEY, 'Server key required.');
const credentials = dotenv.parse(fs.readFileSync(path.join(root, '.env.rls-test.local')));
const { createApp } = await import('../dist/app.js');
const { workflowTable } = await import('../dist/lib/workflowStore.js');
const clients = [];
const checks = [];
let server;
const must = async (query) => { const { data, error } = await query; assert(!error, error?.message); return data; };
try {
  for (const label of ['A', 'B']) {
    const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.signInWithPassword({ email: credentials[`RLS_TEST_${label}_EMAIL`], password: credentials[`RLS_TEST_${label}_PASSWORD`] });
    assert(!error && data.user?.id === credentials[`RLS_TEST_${label}_ID`]);
    clients.push({ client, id: data.user.id, token: data.session.access_token });
  }
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(account, route, body, expected = 200) {
    const res = await fetch(base + route, { method: 'POST', headers: { Authorization: `Bearer ${account.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json();
    assert.equal(res.status, expected, `${route}: ${JSON.stringify(json)}`);
    checks.push({ route, expected, passed: true });
    console.log(`PASS ${expected} ${route}`);
    return json;
  }
  for (const a of clients) {
    const b = clients.find(x => x !== a);
    const deadlines = await must(a.client.from('deadlines').select('id,course_id').eq('title', 'RLS test').order('created_at', { ascending: false }).limit(1));
    assert.equal(deadlines.length, 1);
    const deadline = deadlines[0];
    const payload = {
      phases: [{ clientId: 'p', phaseOrder: 1, title: 'RLS API phase' }],
      tasks: [{ clientId: 't', phaseClientId: 'p', taskOrder: 1, title: 'RLS API task', estimatedMinutes: 60 }],
      sessions: [],
    };
    await request(b, `/api/deadlines/${deadline.id}/plan/draft`, { draft_payload: payload }, 404);
    const saved = await request(a, `/api/deadlines/${deadline.id}/plan/draft`, { draft_payload: payload });
    assert.equal(saved.draft.user_id, a.id);
    const idempotency = `rls-api-${randomUUID()}`;
    await request(a, `/api/deadlines/${deadline.id}/plan/apply`, { draft_payload: payload, idempotency_key: idempotency });
    const applied = await must(a.client.from('deadline_plan_drafts').select('status').eq('id', saved.draft.id).single());
    assert.equal(applied.status, 'applied');
    const again = await request(a, `/api/deadlines/${deadline.id}/plan/apply`, { draft_payload: payload, idempotency_key: idempotency });
    assert.equal(again.idempotent, true);
    const proposal = await must(workflowTable(a.id, 'mcp_proposals').insert({
      title: 'RLS API proposal', proposal_type: 'schedule_update',
      payload: { title: 'RLS API event', event_type: 'self_study', event_date: '2098-01-02', course_id: deadline.course_id },
    }).select().single());
    await request(b, `/api/mcp/proposals/${proposal.id}/approve`, {}, 404);
    await request(b, `/api/mcp/proposals/${proposal.id}/reject`, {}, 404);
    const approval = await request(a, `/api/mcp/proposals/${proposal.id}/approve`, {});
    const changed = await must(a.client.from('mcp_proposals').select('status').eq('id', proposal.id).single());
    assert.equal(changed.status, 'approved');
    const logs = await must(a.client.from('mcp_audit_logs').select('user_id,action').eq('entity_id', approval.appliedEntityId));
    assert(logs.some(x => x.user_id === a.id && x.action === 'proposal_approved'));
    checks.push({ name: 'Server persisted approval and audit with correct owner', passed: true });
    await request(a, `/api/mcp/proposals/${proposal.id}/approve`, {}, 400);
    const rejectable = await must(workflowTable(a.id, 'mcp_proposals').insert({ title: 'RLS API reject', proposal_type: 'daily_plan', payload: {} }).select().single());
    await request(a, `/api/mcp/proposals/${rejectable.id}/reject`, {});
    const rejected = await must(a.client.from('mcp_proposals').select('status').eq('id', rejectable.id).single());
    assert.equal(rejected.status, 'rejected');

    // Enable only this localhost test process; Render's setting is untouched.
    process.env.MCP_LOCAL_ENABLED = 'true';
    const course = await must(a.client.from('courses').select('code').eq('id', deadline.course_id).single());
    const upperCode = course.code.toUpperCase();
    await must(a.client.from('courses').update({ code: upperCode }).eq('id', deadline.course_id));
    const mcp = new Client({ name: 'rls-workflow-check', version: '1.0.0' });
    try {
      await mcp.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${a.token}` } },
      }));
      for (const [name, args] of [
        ['propose_daily_plan', { goal_title: 'RLS MCP test', primary_output: 'Test proposal', completion_criteria: 'Recorded', tasks: ['Test'] }],
        ['propose_schedule_update', { title: 'RLS MCP test', event_type: 'self_study', event_date: '2098-01-03' }],
        ['propose_roadmap_update', { course_code: upperCode, week_number: 1, topic: 'RLS MCP test' }],
      ]) {
        const result = await mcp.callTool({ name, arguments: args });
        assert(!result.isError, `${name}: ${JSON.stringify(result.content)}`);
        const text = result.content.find(x => x.type === 'text')?.text;
        const response = JSON.parse(text);
        assert.equal(response.proposal.user_id, a.id);
        assert.equal(response.proposal.status, 'pending');
        const audit = await must(a.client.from('mcp_audit_logs').select('id').eq('entity_id', response.proposal.id).eq('action', 'proposal_created'));
        assert.equal(audit.length, 1);
        checks.push({ name: `MCP ${name} persisted server proposal and audit`, passed: true });
        console.log(`PASS MCP ${name}`);
      }
    } finally { await mcp.close(); }
  }
  console.log(`All ${checks.length} backend workflow checks passed.`);
} catch (error) {
  checks.push({ name: error.message, passed: false });
  console.error(`FAIL ${error.message}`); process.exitCode = 1;
} finally {
  if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  for (const { client } of clients) await client.auth.signOut();
  fs.writeFileSync(path.join(root, 'supabase/workflow-api-test-results.json'), JSON.stringify({ project: 'kktbggtksdulwgemmccp', checkedAt: new Date().toISOString(), checks }, null, 2) + '\n');
}
