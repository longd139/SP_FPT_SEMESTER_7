import dotenv from 'dotenv';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
  const anonKey = process.env.SUPABASE_ANON_KEY || '';
  const apiUrl = process.env.VITE_API_URL || 'http://localhost:4000';

  const supabase = createClient(supabaseUrl, anonKey);
  const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
    email: 'student-one@example.test',
    password: 'LocalDemoOnly-2027!',
  });
  if (authErr || !authData.session) {
    throw new Error(`Auth failed: ${authErr?.message}`);
  }

  const token = authData.session.access_token;
  const transport = new StreamableHTTPClientTransport(new URL(`${apiUrl}/mcp`), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });

  const client = new Client({ name: 'fpt-ky7-local-mcp-test', version: '1.0.0' });
  await client.connect(transport);

  const tools = await client.listTools();
  console.log('MCP Tools:', tools.tools.map((t) => t.name));

  const roadmaps = await client.callTool({ name: 'get_course_roadmaps', arguments: { course_code: 'SDN302' } });
  console.log('get_course_roadmaps(SDN302) ok:', JSON.stringify(roadmaps.content).slice(0, 220) + '...');

  const proposalRes = await client.callTool({
    name: 'propose_daily_plan',
    arguments: {
      course_code: 'SDN302',
      goal_title: 'Ôn tập Express Error Middleware (Đề xuất từ MCP test)',
      primary_output: '1 test suite pass cho error handler',
      completion_criteria: 'Pass toàn bộ unit test và lưu ghi chú',
      tasks: ['Viết test 4xx', 'Viết test 5xx'],
    },
  });
  console.log('propose_daily_plan ok:', JSON.stringify(proposalRes.content).slice(0, 240) + '...');

  await client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
