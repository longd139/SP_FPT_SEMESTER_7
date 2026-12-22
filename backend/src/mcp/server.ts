import { workflowTable } from '../lib/workflowStore.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { getTodayHoChiMinh } from '../lib/timezone.js';

export const MCP_TOOLS_CATALOG = [
  { name: 'get_today_plan', scope: 'read', description: 'Đọc mục tiêu và lịch hôm nay (Asia/Ho_Chi_Minh)' },
  { name: 'get_weekly_schedule', scope: 'read', description: 'Đọc lịch tuần và các mốc thi (kể cả Chưa công bố)' },
  { name: 'get_course_roadmaps', scope: 'read', description: 'Đọc lộ trình và các mục còn dở của 5 môn' },
  { name: 'get_recent_notes', scope: 'read', description: 'Đọc ghi chú Buổi học và Khám phá gần đây' },
  { name: 'get_practice_results', scope: 'read', description: 'Đọc kết quả luyện đề, câu sai và chủ đề yếu' },
  { name: 'propose_daily_plan', scope: 'propose', description: 'Tạo bản đề xuất mục tiêu hôm nay (chờ người dùng duyệt)' },
  { name: 'propose_schedule_update', scope: 'propose', description: 'Đề xuất thêm/dời lịch tự học hoặc ôn tập (chờ người dùng duyệt)' },
  { name: 'propose_roadmap_update', scope: 'propose', description: 'Đề xuất cập nhật tuần/mục lộ trình (chờ người dùng duyệt)' },
] as const;

export function createUserMcpServer(userId: string, supabase: SupabaseClient): McpServer {
  const server = new McpServer({
    name: 'fpt-ky7-study-mcp',
    version: '1.0.0',
  });

  server.tool(
    'get_today_plan',
    'Đọc mục tiêu chính, tối đa 3 việc hôm nay và lịch trong ngày theo Asia/Ho_Chi_Minh',
    {},
    async () => {
      const today = getTodayHoChiMinh();
      const [{ data: plan }, { data: events }] = await Promise.all([
        supabase.from('daily_plans').select('*').eq('plan_date', today).maybeSingle(),
        supabase.from('schedule_events').select('*, courses(code, name)').eq('event_date', today).order('start_time'),
      ]);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ date: today, timezone: 'Asia/Ho_Chi_Minh', daily_plan: plan, schedule: events ?? [] }, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    'get_weekly_schedule',
    'Đọc toàn bộ lịch học, hạn nộp, tự học, luyện đề và các mốc thi (kể cả Chưa công bố)',
    {},
    async () => {
      const { data, error } = await supabase
        .from('schedule_events')
        .select('*, courses(code, name)')
        .order('event_date', { ascending: true, nullsFirst: false });
      if (error) throw new Error(error.message);
      return {
        content: [{ type: 'text', text: JSON.stringify({ events: data ?? [] }, null, 2) }],
      };
    }
  );

  server.tool(
    'get_course_roadmaps',
    'Đọc lộ trình và các đầu việc còn dở theo từng môn EXE101, MMA301, PMG201c, SDN302, SWD392',
    { course_code: z.string().optional().describe('Mã môn tùy chọn, ví dụ SDN302') },
    async ({ course_code }) => {
      let query = supabase
        .from('courses')
        .select('id, code, name, roadmap_items(*)')
        .order('sort_order');
      if (course_code) {
        query = query.eq('code', course_code.toUpperCase());
      }
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return {
        content: [{ type: 'text', text: JSON.stringify({ courses: data ?? [] }, null, 2) }],
      };
    }
  );

  server.tool(
    'get_recent_notes',
    'Đọc danh sách ghi chú Buổi học và Khám phá gần đây',
    { limit: z.number().int().min(1).max(30).default(10) },
    async ({ limit }) => {
      const { data, error } = await supabase
        .from('notes')
        .select('*, courses(code, name)')
        .order('note_date', { ascending: false })
        .limit(limit);
      if (error) throw new Error(error.message);
      return {
        content: [{ type: 'text', text: JSON.stringify({ notes: data ?? [] }, null, 2) }],
      };
    }
  );

  server.tool(
    'get_practice_results',
    'Đọc kết quả luyện đề, điểm số, câu sai và các chủ đề cần ôn',
    {},
    async () => {
      const { data, error } = await supabase
        .from('practice_exams')
        .select('id, title, exam_format, exe_type, courses(code, name), practice_attempts(*)')
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return {
        content: [{ type: 'text', text: JSON.stringify({ practice_exams: data ?? [] }, null, 2) }],
      };
    }
  );

  server.tool(
    'propose_daily_plan',
    'Tạo bản đề xuất mục tiêu buổi học (KHÔNG ghi đè kế hoạch chính thức cho tới khi người dùng duyệt)',
    {
      plan_date: z.string().optional().describe('YYYY-MM-DD, mặc định hôm nay Asia/Ho_Chi_Minh'),
      course_code: z.string().optional(),
      goal_title: z.string().min(3),
      primary_output: z.string().min(3),
      completion_criteria: z.string().min(3),
      estimated_minutes: z.number().int().min(15).max(360).default(90),
      tasks: z.array(z.string().min(2)).min(1).max(3),
      summary: z.string().optional(),
    },
    async (args) => {
      const targetDate = args.plan_date || getTodayHoChiMinh();
      let courseId: string | null = null;
      if (args.course_code) {
        const { data: course } = await supabase
          .from('courses')
          .select('id')
          .eq('code', args.course_code.toUpperCase())
          .maybeSingle();
        courseId = course?.id ?? null;
      }

      const payload = {
        plan_date: targetDate,
        course_id: courseId,
        goal_title: args.goal_title,
        primary_output: args.primary_output,
        completion_criteria: args.completion_criteria,
        estimated_minutes: args.estimated_minutes,
        tasks: args.tasks.slice(0, 3).map((title, idx) => ({ id: `mcp-${idx + 1}`, title, done: false })),
      };

      const { data: proposal, error } = await workflowTable(userId, 'mcp_proposals')
        .insert({
          user_id: userId,
          proposal_type: 'daily_plan',
          title: `Đề xuất mục tiêu ngày ${targetDate}: ${args.goal_title}`,
          summary: args.summary ?? `Đầu ra: ${args.primary_output}`,
          payload,
          status: 'pending',
          created_by: 'chatgpt_mcp',
        })
        .select()
        .single();

      if (error) throw new Error(error.message);

      const { error: auditError } = await workflowTable(userId, 'mcp_audit_logs').insert({
        user_id: userId,
        action: 'proposal_created',
        entity_type: 'mcp_proposals',
        entity_id: proposal.id,
        changes: payload,
        actor: 'chatgpt_mcp',
      });
      if (auditError) throw new Error(auditError.message);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                status: 'pending_approval',
                message: 'Đã tạo bản đề xuất. Kế hoạch chính thức chưa thay đổi cho tới khi người dùng duyệt.',
                proposal,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.tool(
    'propose_schedule_update',
    'Đề xuất thêm buổi tự học hoặc ôn tập vào lịch (chờ người dùng duyệt)',
    {
      course_code: z.string().optional(),
      title: z.string().min(3),
      event_type: z.enum(['self_study', 'exam_prep', 'deadline']),
      event_date: z.string().describe('YYYY-MM-DD'),
      start_time: z.string().default('19:30'),
      end_time: z.string().default('21:00'),
      description: z.string().optional(),
    },
    async (args) => {
      let courseId: string | null = null;
      if (args.course_code) {
        const { data: course } = await supabase
          .from('courses')
          .select('id')
          .eq('code', args.course_code.toUpperCase())
          .maybeSingle();
        courseId = course?.id ?? null;
      }

      const payload = {
        course_id: courseId,
        title: args.title,
        event_type: args.event_type,
        event_date: args.event_date,
        start_time: args.start_time,
        end_time: args.end_time,
        description: args.description ?? '',
      };

      const { data: proposal, error } = await workflowTable(userId, 'mcp_proposals')
        .insert({
          user_id: userId,
          proposal_type: 'schedule_update',
          title: `Đề xuất lịch: ${args.title} (${args.event_date})`,
          summary: `${args.start_time}–${args.end_time}`,
          payload,
          status: 'pending',
          created_by: 'chatgpt_mcp',
        })
        .select()
        .single();

      if (error) throw new Error(error.message);

      const { error: auditError } = await workflowTable(userId, 'mcp_audit_logs').insert({
        user_id: userId,
        action: 'proposal_created',
        entity_type: 'mcp_proposals',
        entity_id: proposal.id,
        changes: payload,
        actor: 'chatgpt_mcp',
      });
      if (auditError) throw new Error(auditError.message);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ status: 'pending_approval', proposal }, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    'propose_roadmap_update',
    'Đề xuất dời tuần hoặc thêm mục vào lộ trình môn học (chờ người dùng duyệt)',
    {
      course_code: z.string(),
      roadmap_item_id: z.string().uuid().optional(),
      week_number: z.number().int().min(1).max(20),
      topic: z.string().min(2),
      todo: z.string().default(''),
      deliverable: z.string().default(''),
    },
    async (args) => {
      const { data: course } = await supabase
        .from('courses')
        .select('id')
        .eq('code', args.course_code.toUpperCase())
        .maybeSingle();

      if (!course) throw new Error(`Không tìm thấy môn ${args.course_code}`);

      const payload = {
        course_id: course.id,
        roadmap_item_id: args.roadmap_item_id ?? null,
        week_number: args.week_number,
        topic: args.topic,
        todo: args.todo,
        deliverable: args.deliverable,
      };

      const { data: proposal, error } = await workflowTable(userId, 'mcp_proposals')
        .insert({
          user_id: userId,
          proposal_type: 'roadmap_update',
          title: `Đề xuất lộ trình ${args.course_code.toUpperCase()} · Tuần ${args.week_number}: ${args.topic}`,
          summary: args.deliverable || args.todo,
          payload,
          status: 'pending',
          created_by: 'chatgpt_mcp',
        })
        .select()
        .single();

      if (error) throw new Error(error.message);

      const { error: auditError } = await workflowTable(userId, 'mcp_audit_logs').insert({
        user_id: userId,
        action: 'proposal_created',
        entity_type: 'mcp_proposals',
        entity_id: proposal.id,
        changes: payload,
        actor: 'chatgpt_mcp',
      });
      if (auditError) throw new Error(auditError.message);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ status: 'pending_approval', proposal }, null, 2),
          },
        ],
      };
    }
  );

  return server;
}
