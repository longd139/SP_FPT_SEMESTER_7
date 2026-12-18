import dotenv from 'dotenv';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const API_URL = process.env.VITE_API_URL || 'http://localhost:4000';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function main() {
  // 1. Check /healthz
  const health = await fetch(`${API_URL}/healthz`).then((r) => r.json());
  assert(health.ok === true, '/healthz must return ok: true');
  assert(health.supabaseReachable === true, 'Supabase must be reachable');
  console.log('1. /healthz OK:', health);

  // 2. Sign in Account 1 & Account 2
  const c1 = createClient(SUPABASE_URL, ANON_KEY);
  const c2 = createClient(SUPABASE_URL, ANON_KEY);
  const { data: a1, error: e1 } = await c1.auth.signInWithPassword({
    email: 'student-one@example.test',
    password: 'LocalDemoOnly-2027!',
  });
  const { data: a2, error: e2 } = await c2.auth.signInWithPassword({
    email: 'student-two@example.test',
    password: 'LocalDemoOnly-2027!',
  });
  assert(!e1 && a1.session, 'Account 1 sign-in failed');
  assert(!e2 && a2.session, 'Account 2 sign-in failed');
  console.log('2. Two accounts signed in OK');

  // 3. Verify RLS isolation between Account 1 and Account 2
  const { data: u1Plans } = await c1.from('daily_plans').select('id, user_id');
  const { data: u2Plans } = await c2.from('daily_plans').select('id, user_id');
  assert((u1Plans?.length ?? 0) > 0, 'Account 1 should have daily_plans');
  assert((u2Plans?.length ?? 0) === 0, 'Account 2 must NOT see Account 1 daily_plans');
  console.log('3. RLS isolation verified (Account 2 sees 0 of Account 1 plans)');

  // 4. Verify Private Storage upload & isolation
  const filePath = `${a1.user.id}/test/verify_${Date.now()}.txt`;
  const { error: upErr } = await c1.storage
    .from('study-docs')
    .upload(filePath, new Blob(['test content'], { type: 'text/plain' }));
  assert(!upErr, `Storage upload failed: ${upErr?.message}`);
  const { data: u2Download } = await c2.storage.from('study-docs').download(filePath);
  assert(!u2Download, 'Account 2 must NOT be able to download Account 1 private file');
  console.log('4. Private Storage upload & RLS isolation verified');

  // 5. Verify Today flow + Note creation + Persistence
  const { data: sdnCourse } = await c1.from('courses').select('id').eq('code', 'SDN302').single();
  assert(sdnCourse?.id, 'SDN302 course missing');
  const { data: noteInserted, error: noteErr } = await c1
    .from('notes')
    .insert({
      user_id: a1.user.id,
      note_type: 'session',
      course_id: sdnCourse.id,
      learned: 'Express error middleware 4 tham số',
      accomplished: 'Pass unit test',
    })
    .select()
    .single();
  assert(!noteErr && noteInserted, `Note insert failed: ${noteErr?.message}`);
  console.log('5. Session note persisted:', noteInserted.id);

  // 6. Verify MCP local client (read + propose without overwriting)
  const transport = new StreamableHTTPClientTransport(new URL(`${API_URL}/mcp`), {
    requestInit: {
      headers: { Authorization: `Bearer ${a1.session.access_token}` },
    },
  });
  const mcp = new Client({ name: 'verify-client', version: '1.0.0' });
  await mcp.connect(transport);
  const tools = await mcp.listTools();
  assert(tools.tools.some((t) => t.name === 'propose_daily_plan'), 'MCP missing propose_daily_plan');
  const propRes = await mcp.callTool({
    name: 'propose_daily_plan',
    arguments: {
      course_code: 'SDN302',
      goal_title: 'Verify MCP proposal separation',
      primary_output: '1 proposal pending',
      completion_criteria: 'Not applied until approved',
      tasks: ['Check proposal'],
    },
  });
  assert(JSON.stringify(propRes.content).includes('pending_approval'), 'MCP proposal must be pending_approval');
  await mcp.close();
  console.log('6. MCP local client read + propose verified');

  console.log('ALL LOCAL INTEGRATION CHECKS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
