import { requireWorkflowStorage } from './middleware/workflow.js';
import { workflowTable } from './lib/workflowStore.js';
import express from 'express';
import cors from 'cors';
import { z } from 'zod';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { requireAuth, type AuthenticatedRequest } from './middleware/auth.js';
import { calculateCourseGrades } from './lib/gradeCalculator.js';
import { createUserMcpServer, MCP_TOOLS_CATALOG } from './mcp/server.js';
import { createDeadlinesRouter } from './routes/deadlines.js';

function parseAllowedOrigins(): string[] {
  const raw = process.env.CORS_ORIGIN?.trim();
  if (raw) {
    return raw
      .split(',')
      .map((origin) => origin.trim().replace(/\/+$/, ''))
      .filter((origin) => origin.length > 0 && origin !== '*');
  }
  return process.env.NODE_ENV === 'production' ? [] : ['http://localhost:5173'];
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = new Set(parseAllowedOrigins());

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.trim().replace(/\/+$/, '');
        if (allowedOrigins.has(normalized)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.use('/api/deadlines', createDeadlinesRouter());

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ ok: true, status: 'healthy' });
  });

  app.get('/api/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    const { data: profile, error } = await req.supabase!
      .from('profiles')
      .select('*')
      .eq('id', req.user!.id)
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json({ user: req.user, profile });
  });

  const gradeCalcSchema = z.object({
    passingTotal: z.number().min(0).max(10).default(5.0),
    finalExamMin: z.number().min(0).max(10).nullable().default(null),
    items: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        weight: z.number().positive().max(100),
        actual_score: z.number().min(0).max(10).nullable(),
        simulated_score: z.number().min(0).max(10).nullable(),
        min_required: z.number().min(0).max(10).nullable(),
        exam_group: z.string().nullable(),
      })
    ),
  });

  app.post('/api/grades/calculate', (req, res) => {
    const parsed = gradeCalcSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dữ liệu tính điểm không hợp lệ.', details: parsed.error.flatten() });
      return;
    }
    const summary = calculateCourseGrades(
      parsed.data.items,
      parsed.data.passingTotal,
      parsed.data.finalExamMin
    );
    res.json(summary);
  });

  const wrongToPlanSchema = z.object({
    course_id: z.string().uuid().nullable().optional(),
    attempt_id: z.string().uuid().optional(),
    question_id: z.string().optional(),
    title: z.string().min(2),
    event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    start_time: z.string().default('20:00'),
    end_time: z.string().default('21:00'),
    description: z.string().optional(),
  });

  app.post('/api/practice/wrong-to-plan', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = wrongToPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dữ liệu không hợp lệ.', details: parsed.error.flatten() });
      return;
    }

    const { course_id, attempt_id, question_id, title, event_date, start_time, end_time, description } =
      parsed.data;

    const { data: event, error: insertError } = await req.supabase!
      .from('schedule_events')
      .insert({
        user_id: req.user!.id,
        course_id: course_id ?? null,
        title,
        event_type: 'exam_prep',
        event_date,
        start_time,
        end_time,
        location: 'Tự ôn từ luyện đề',
        description: description ?? 'Tạo từ câu sai trong Luyện đề',
        is_date_tbd: false,
        is_sample: false,
        status: 'planned',
      })
      .select()
      .single();

    if (insertError) {
      res.status(500).json({ error: insertError.message });
      return;
    }

    if (attempt_id && question_id) {
      const { data: attempt } = await req.supabase!
        .from('practice_attempts')
        .select('wrong_questions')
        .eq('id', attempt_id)
        .maybeSingle();

      if (attempt && Array.isArray(attempt.wrong_questions)) {
        const updated = attempt.wrong_questions.map((q: Record<string, unknown>) =>
          q.id === question_id ? { ...q, added_to_plan: true } : q
        );
        await req.supabase!
          .from('practice_attempts')
          .update({ wrong_questions: updated })
          .eq('id', attempt_id);
      }
    }

    res.status(201).json({ event });
  });

  app.get('/api/mcp/status', requireAuth, async (req: AuthenticatedRequest, res) => {
    const enabled = process.env.MCP_LOCAL_ENABLED !== 'false';
    const [{ data: proposals }, { data: logs }] = await Promise.all([
      req.supabase!
        .from('mcp_proposals')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20),
      req.supabase!
        .from('mcp_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    const publicBaseUrl =
      process.env.PUBLIC_API_URL?.trim().replace(/\/+$/, '') ||
      `${req.protocol}://${req.get('host') || `localhost:${process.env.PORT || 4000}`}`;

    res.json({
      enabled,
      mode: process.env.NODE_ENV === 'production' ? 'production' : 'local',
      chatgptWebConnected: false,
      endpoint: `${publicBaseUrl}/mcp`,
      tools: MCP_TOOLS_CATALOG,
      proposals: proposals ?? [],
      auditLogs: logs ?? [],
    });
  });

  app.post('/api/mcp/proposals/:id/approve', requireAuth, requireWorkflowStorage, async (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const { data: proposal, error } = await req.supabase!
      .from('mcp_proposals')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error || !proposal) {
      res.status(404).json({ error: 'Không tìm thấy bản đề xuất.' });
      return;
    }
    if (proposal.status !== 'pending') {
      res.status(400).json({ error: 'Bản đề xuất này đã được xử lý trước đó.' });
      return;
    }

    const payload = proposal.payload as Record<string, unknown>;
    let appliedEntityId: string | null = null;

    if (proposal.proposal_type === 'daily_plan') {
      const { data: plan, error: planErr } = await req.supabase!
        .from('daily_plans')
        .upsert(
          {
            user_id: req.user!.id,
            plan_date: payload.plan_date as string,
            course_id: (payload.course_id as string | null) ?? null,
            goal_title: payload.goal_title as string,
            primary_output: (payload.primary_output as string) ?? '',
            completion_criteria: (payload.completion_criteria as string) ?? '',
            estimated_minutes: (payload.estimated_minutes as number) ?? 90,
            tasks: (payload.tasks as unknown[]) ?? [],
            status: 'approved',
            source: 'chatgpt_mcp',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,plan_date' }
        )
        .select()
        .single();
      if (planErr) {
        res.status(500).json({ error: planErr.message });
        return;
      }
      appliedEntityId = plan.id;
    } else if (proposal.proposal_type === 'schedule_update') {
      const { data: ev, error: evErr } = await req.supabase!
        .from('schedule_events')
        .insert({
          user_id: req.user!.id,
          course_id: (payload.course_id as string | null) ?? null,
          title: payload.title as string,
          event_type: payload.event_type as string,
          event_date: payload.event_date as string,
          start_time: (payload.start_time as string) ?? '19:30',
          end_time: (payload.end_time as string) ?? '21:00',
          description: (payload.description as string) ?? '',
          is_date_tbd: false,
          is_sample: false,
          status: 'planned',
        })
        .select()
        .single();
      if (evErr) {
        res.status(500).json({ error: evErr.message });
        return;
      }
      appliedEntityId = ev.id;
    } else if (proposal.proposal_type === 'roadmap_update') {
      if (payload.roadmap_item_id) {
        const { data: rm, error: rmErr } = await req.supabase!
          .from('roadmap_items')
          .update({
            week_number: payload.week_number as number,
            topic: payload.topic as string,
            todo: (payload.todo as string) ?? '',
            deliverable: (payload.deliverable as string) ?? '',
            updated_at: new Date().toISOString(),
          })
          .eq('id', payload.roadmap_item_id as string)
          .select()
          .single();
        if (rmErr) {
          res.status(500).json({ error: rmErr.message });
          return;
        }
        appliedEntityId = rm.id;
      } else {
        const { data: rm, error: rmErr } = await req.supabase!
          .from('roadmap_items')
          .insert({
            user_id: req.user!.id,
            course_id: payload.course_id as string,
            week_number: payload.week_number as number,
            topic: payload.topic as string,
            todo: (payload.todo as string) ?? '',
            deliverable: (payload.deliverable as string) ?? '',
            source: 'self_study',
          })
          .select()
          .single();
        if (rmErr) {
          res.status(500).json({ error: rmErr.message });
          return;
        }
        appliedEntityId = rm.id;
      }
    }

    const reviewedAt = new Date().toISOString();
    const { error: reviewError } = await workflowTable(req.user!.id, 'mcp_proposals')
      .update({ status: 'approved', reviewed_at: reviewedAt })
      .eq('id', id)
      .eq('status', 'pending');
    if (reviewError) {
      res.status(500).json({ error: reviewError.message });
      return;
    }

    const { error: auditError } = await workflowTable(req.user!.id, 'mcp_audit_logs').insert({
      user_id: req.user!.id,
      action: 'proposal_approved',
      entity_type: proposal.proposal_type,
      entity_id: appliedEntityId,
      changes: payload,
      actor: 'user',
    });
    if (auditError) {
      res.status(500).json({ error: auditError.message });
      return;
    }

    res.json({ ok: true, reviewedAt, appliedEntityId });
  });

  app.post('/api/mcp/proposals/:id/reject', requireAuth, requireWorkflowStorage, async (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const reviewedAt = new Date().toISOString();
    const { data, error } = await workflowTable(req.user!.id, 'mcp_proposals')
      .update({ status: 'rejected', reviewed_at: reviewedAt })
      .eq('id', id)
      .eq('status', 'pending')
      .select()
      .maybeSingle();

    if (error || !data) {
      res.status(404).json({ error: 'Không tìm thấy đề xuất đang chờ duyệt.' });
      return;
    }

    const { error: auditError } = await workflowTable(req.user!.id, 'mcp_audit_logs').insert({
      user_id: req.user!.id,
      action: 'proposal_rejected',
      entity_type: data.proposal_type,
      entity_id: data.id,
      changes: { title: data.title },
      actor: 'user',
    });
    if (auditError) {
      res.status(500).json({ error: auditError.message });
      return;
    }

    res.json({ ok: true, reviewedAt });
  });

  // Streamable HTTP MCP Endpoint (Local-only for ChatGPT / local MCP clients)
  app.post('/mcp', requireAuth, requireWorkflowStorage, async (req: AuthenticatedRequest, res) => {
    if (process.env.MCP_LOCAL_ENABLED === 'false') {
      res.status(503).json({ error: 'MCP local đang tạm tắt.' });
      return;
    }
    const server = createUserMcpServer(req.user!.id, req.supabase!);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  return app;
}
