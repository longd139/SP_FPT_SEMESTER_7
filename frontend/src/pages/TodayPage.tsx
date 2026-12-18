import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { apiFetch } from '../lib/api';
import { formatDateVi, formatShortDateVi, getTodayHoChiMinh } from '../lib/timezone';
import type { Course, DailyPlan, DailyTask, McpProposal, ScheduleEvent } from '../types/database';

export function TodayPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const today = getTodayHoChiMinh();

  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [todayEvents, setTodayEvents] = useState<ScheduleEvent[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<ScheduleEvent[]>([]);
  const [pendingProposals, setPendingProposals] = useState<McpProposal[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState(false);
  const [editGoal, setEditGoal] = useState('');
  const [editOutput, setEditOutput] = useState('');
  const [editCriteria, setEditCriteria] = useState('');
  const [editCourseId, setEditCourseId] = useState<string>('');
  const [editTasks, setEditTasks] = useState<string[]>(['', '', '']);

  const [quickNoteOpen, setQuickNoteOpen] = useState(false);
  const [quickNoteText, setQuickNoteText] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [{ data: planData }, { data: eventsData }, { data: coursesData }, { data: proposalsData }] =
        await Promise.all([
          supabase.from('daily_plans').select('*').eq('plan_date', today).maybeSingle(),
          supabase
            .from('schedule_events')
            .select('*, courses(code, name)')
            .order('event_date', { ascending: true, nullsFirst: false })
            .order('start_time', { ascending: true }),
          supabase.from('courses').select('*').order('sort_order'),
          supabase
            .from('mcp_proposals')
            .select('*')
            .eq('status', 'pending')
            .order('created_at', { ascending: false }),
        ]);

      const dp = (planData as DailyPlan) ?? null;
      setPlan(dp);
      if (dp) {
        setQuickNoteText(dp.quick_note ?? '');
      }

      const allEvents = (eventsData as ScheduleEvent[]) ?? [];
      setTodayEvents(allEvents.filter((e) => e.event_date === today));
      setUpcomingEvents(
        allEvents
          .filter((e) => e.is_date_tbd || (e.event_date && e.event_date > today))
          .slice(0, 5)
      );
      setCourses((coursesData as Course[]) ?? []);
      setPendingProposals((proposalsData as McpProposal[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, [user, today]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const startEdit = () => {
    setEditGoal(plan?.goal_title ?? '');
    setEditOutput(plan?.primary_output ?? '');
    setEditCriteria(plan?.completion_criteria ?? '');
    setEditCourseId(plan?.course_id ?? '');
    const t = plan?.tasks ?? [];
    setEditTasks([t[0]?.title ?? '', t[1]?.title ?? '', t[2]?.title ?? '']);
    setEditing(true);
  };

  const handleSavePlan = async () => {
    if (!user || !editGoal.trim()) return;
    setSaving(true);
    try {
      const tasks: DailyTask[] = editTasks
        .map((title) => title.trim())
        .filter(Boolean)
        .slice(0, 3)
        .map((title, idx) => ({
          id: plan?.tasks?.[idx]?.id || `t-${idx + 1}`,
          title,
          done: plan?.tasks?.[idx]?.done ?? false,
        }));

      const { data, error } = await supabase
        .from('daily_plans')
        .upsert(
          {
            user_id: user.id,
            plan_date: today,
            course_id: editCourseId || null,
            goal_title: editGoal.trim(),
            primary_output: editOutput.trim(),
            completion_criteria: editCriteria.trim(),
            estimated_minutes: plan?.estimated_minutes ?? 90,
            tasks,
            status: plan?.status ?? 'proposed',
            source: plan?.source ?? 'user',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,plan_date' }
        )
        .select()
        .single();

      if (!error && data) {
        setPlan(data as DailyPlan);
        setEditing(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!plan) return;
    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('daily_plans')
        .update({ status: 'approved', updated_at: new Date().toISOString() })
        .eq('id', plan.id)
        .select()
        .single();
      if (!error && data) setPlan(data as DailyPlan);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTask = async (taskId: string) => {
    if (!plan || plan.status === 'proposed') return;
    const nextTasks = plan.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t));
    setPlan({ ...plan, tasks: nextTasks });
    await supabase
      .from('daily_plans')
      .update({ tasks: nextTasks, updated_at: new Date().toISOString() })
      .eq('id', plan.id);
  };

  const handleSaveQuickNote = async () => {
    if (!plan) return;
    setSaving(true);
    try {
      const { data } = await supabase
        .from('daily_plans')
        .update({ quick_note: quickNoteText, updated_at: new Date().toISOString() })
        .eq('id', plan.id)
        .select()
        .single();
      if (data) setPlan(data as DailyPlan);
      setQuickNoteOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleProposalAction = async (id: string, action: 'approve' | 'reject') => {
    await apiFetch(`/api/mcp/proposals/${id}/${action}`, { method: 'POST' });
    await loadData();
  };

  const doneCount = plan?.tasks?.filter((t) => t.done).length ?? 0;
  const totalTasks = plan?.tasks?.length ?? 0;

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      {/* Page Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-light-outline-variant pb-5">
        <div className="flex flex-col gap-1">
          <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
            {formatDateVi(today)} · Asia/Ho_Chi_Minh
          </p>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
            Hôm nay
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/ghi-chu/moi?type=discovery"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-[18px]">lightbulb</span>
            <span>Ghi chú Khám phá</span>
          </Link>
        </div>
      </header>

      {/* Pending MCP Proposals Banner */}
      {pendingProposals.length > 0 && (
        <section className="rounded-lg border border-light-primary/30 bg-light-primary-container p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-lg text-light-on-primary-container flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px]">smart_toy</span>
              Có {pendingProposals.length} đề xuất từ ChatGPT MCP đang chờ bạn duyệt
            </span>
            <Link to="/ket-noi-chatgpt" className="font-label text-label-md text-light-primary hover:underline">
              Xem chi tiết MCP
            </Link>
          </div>
          {pendingProposals.slice(0, 2).map((p) => (
            <div
              key={p.id}
              className="rounded bg-light-surface-container-lowest border border-light-outline-variant p-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <p className="font-label text-label-md text-light-on-surface">{p.title}</p>
                {p.summary && <p className="font-body text-body-sm text-light-on-surface-variant">{p.summary}</p>}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleProposalAction(p.id, 'reject')}
                  className="px-3 py-1.5 rounded border border-light-outline-variant text-light-on-surface-variant font-label text-label-md"
                >
                  Từ chối
                </button>
                <button
                  type="button"
                  onClick={() => handleProposalAction(p.id, 'approve')}
                  className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                >
                  Duyệt & áp dụng
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {loading ? (
        <p className="font-body text-body-md text-light-on-surface-variant">Đang tải dữ liệu hôm nay...</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Mục tiêu hôm nay */}
          <section className="lg:col-span-8 flex flex-col gap-6">
            <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-5 md:p-8 flex flex-col gap-6">
              <header className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    Mục tiêu hôm nay
                  </h2>
                  {plan && (
                    <span
                      className={`px-2.5 py-1 rounded-sm font-label text-label-md ${
                        plan.status === 'completed'
                          ? 'bg-light-tertiary-container text-light-on-tertiary-container'
                          : plan.status === 'approved'
                          ? 'bg-light-secondary-container text-light-on-secondary-container'
                          : 'bg-light-primary-container text-light-on-primary-container'
                      }`}
                    >
                      {plan.status === 'completed'
                        ? 'Đã hoàn thành buổi học'
                        : plan.status === 'approved'
                        ? 'Đã duyệt'
                        : plan.source === 'chatgpt_mcp'
                        ? 'Đề xuất từ ChatGPT'
                        : 'Chờ duyệt'}
                    </span>
                  )}
                </div>
                {plan && (
                  <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                    Dự kiến {plan.estimated_minutes} phút
                  </span>
                )}
              </header>

              {!plan && !editing ? (
                <div className="rounded-lg border border-dashed border-light-outline p-6 text-center flex flex-col items-center gap-3">
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Hôm nay chưa có mục tiêu. Hãy đặt một đầu ra cụ thể và tối đa 3 việc cần làm.
                  </p>
                  <button
                    type="button"
                    onClick={startEdit}
                    className="px-4 py-2 rounded bg-light-secondary text-light-on-secondary font-label text-label-lg"
                  >
                    Tạo mục tiêu hôm nay
                  </button>
                </div>
              ) : editing ? (
                <div className="flex flex-col gap-4 p-4 rounded bg-light-surface-container-low border border-light-outline-variant">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">Môn học liên quan</span>
                    <select
                      value={editCourseId}
                      onChange={(e) => setEditCourseId(e.target.value)}
                      className="w-full rounded bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md"
                    >
                      <option value="">Chung / Không gắn môn</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">Mục tiêu chính</span>
                    <input
                      type="text"
                      value={editGoal}
                      onChange={(e) => setEditGoal(e.target.value)}
                      placeholder="Ví dụ: Hoàn thành Lab 4 Express Middleware"
                      className="w-full rounded bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">Đầu ra cụ thể (1 đầu ra)</span>
                    <input
                      type="text"
                      value={editOutput}
                      onChange={(e) => setEditOutput(e.target.value)}
                      placeholder="Ví dụ: 1 middleware JWT chạy pass test"
                      className="w-full rounded bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">Hoàn thành khi</span>
                    <input
                      type="text"
                      value={editCriteria}
                      onChange={(e) => setEditCriteria(e.target.value)}
                      placeholder="Ví dụ: API trả 401 khi thiếu token và pass test"
                      className="w-full rounded bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md"
                    />
                  </label>
                  <div className="flex flex-col gap-2">
                    <span className="font-label text-label-md text-light-on-surface">
                      Việc cần làm (tối đa 3 việc)
                    </span>
                    {editTasks.map((t, idx) => (
                      <input
                        key={idx}
                        type="text"
                        value={t}
                        onChange={(e) => {
                          const next = [...editTasks];
                          next[idx] = e.target.value;
                          setEditTasks(next);
                        }}
                        placeholder={`Việc ${idx + 1}`}
                        className="w-full rounded bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md"
                      />
                    ))}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="px-3.5 py-1.5 rounded border border-light-outline-variant text-light-primary font-label text-label-md"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSavePlan}
                      className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                    >
                      {saving ? 'Đang lưu...' : 'Lưu mục tiêu'}
                    </button>
                  </div>
                </div>
              ) : plan ? (
                <>
                  <div className="flex flex-col gap-2">
                    <p className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-primary">
                      {plan.goal_title}
                    </p>
                    {plan.primary_output && (
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        <strong className="text-light-on-surface">Đầu ra:</strong> {plan.primary_output}
                      </p>
                    )}
                  </div>

                  {/* Hoàn thành khi */}
                  <div className="rounded bg-light-surface-container-low border border-light-outline-variant px-4 py-3.5 flex items-start gap-3">
                    <span className="material-symbols-outlined text-[20px] text-light-tertiary mt-0.5">
                      verified
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Hoàn thành khi
                      </span>
                      <p className="font-body text-body-md text-light-on-surface font-medium">
                        {plan.completion_criteria}
                      </p>
                    </div>
                  </div>

                  {/* Checklist tối đa 3 việc */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-title text-title-md text-light-on-surface">Việc cần làm</h3>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {doneCount}/{totalTasks} việc
                      </span>
                    </div>
                    <ul className="flex flex-col gap-2.5">
                      {plan.tasks.slice(0, 3).map((task) => (
                        <li
                          key={task.id}
                          className="flex items-start gap-3 p-3.5 rounded border border-light-outline-variant bg-light-surface-container-lowest"
                        >
                          <input
                            type="checkbox"
                            id={`task-${task.id}`}
                            checked={task.done}
                            disabled={plan.status === 'proposed'}
                            onChange={() => handleToggleTask(task.id)}
                            className="mt-0.5 w-4 h-4 rounded-sm border-light-outline text-light-tertiary focus:ring-light-tertiary cursor-pointer disabled:opacity-50"
                          />
                          <label
                            htmlFor={`task-${task.id}`}
                            className={`font-body text-body-md flex-1 cursor-pointer ${
                              task.done ? 'line-through text-light-on-surface-variant' : 'text-light-on-surface'
                            }`}
                          >
                            {task.title}
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Quick Note Inline Box */}
                  {quickNoteOpen && (
                    <div className="p-4 rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-3">
                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-md text-light-on-surface">
                          Ghi nhanh trong lúc học
                        </span>
                        <input
                          type="text"
                          value={quickNoteText}
                          onChange={(e) => setQuickNoteText(e.target.value)}
                          placeholder="Ví dụ: Đã xong middleware 401, chuẩn bị viết test..."
                          className="w-full rounded bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md"
                        />
                      </label>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setQuickNoteOpen(false)}
                          className="px-3 py-1.5 rounded border border-light-outline-variant text-light-primary font-label text-label-md"
                        >
                          Đóng
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveQuickNote}
                          className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                        >
                          Lưu nháp
                        </button>
                      </div>
                    </div>
                  )}

                  {plan.quick_note && !quickNoteOpen && (
                    <div className="rounded bg-light-surface-container-low border border-light-outline-variant px-4 py-3 text-body-sm">
                      <span className="font-label text-label-md text-light-on-surface-variant">Ghi nhanh: </span>
                      <span className="text-light-on-surface">{plan.quick_note}</span>
                    </div>
                  )}

                  {/* Logged Result Box */}
                  {plan.status === 'completed' && (
                    <div className="rounded-lg bg-light-tertiary-container border border-light-outline-variant p-5 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2 text-light-on-tertiary-container">
                        <div className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-[20px]">check_circle</span>
                          <h3 className="font-title text-title-md">Kết quả đã ghi</h3>
                        </div>
                        {plan.logged_at && (
                          <span className="font-mono text-mono-sm tabular-nums">
                            {new Date(plan.logged_at).toLocaleTimeString('vi-VN', {
                              timeZone: 'Asia/Ho_Chi_Minh',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-md text-light-on-tertiary-container">
                        {plan.logged_summary || 'Đã hoàn thành buổi học và lưu ghi chú.'}
                      </p>
                      {plan.evidence_url && (
                        <a
                          href={plan.evidence_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-primary font-label text-label-md w-fit"
                        >
                          <span className="material-symbols-outlined text-[16px]">link</span>
                          <span className="truncate max-w-xs">{plan.evidence_url}</span>
                        </a>
                      )}
                    </div>
                  )}

                  {/* Card Footer Actions */}
                  <footer className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-light-outline-variant">
                    {plan.status === 'proposed' && (
                      <div className="flex flex-wrap items-center gap-3 w-full justify-end">
                        <button
                          type="button"
                          onClick={startEdit}
                          className="px-4 py-2.5 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-primary font-label text-label-lg hover:bg-light-surface-container-low"
                        >
                          Chỉnh kế hoạch
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleApprove}
                          className="px-5 py-2.5 rounded bg-light-secondary text-light-on-secondary font-label text-label-lg hover:opacity-90"
                        >
                          Duyệt kế hoạch
                        </button>
                      </div>
                    )}

                    {plan.status === 'approved' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 w-full">
                        <button
                          type="button"
                          onClick={startEdit}
                          className="font-label text-label-md text-light-primary hover:underline"
                        >
                          Chỉnh mục tiêu
                        </button>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setQuickNoteOpen((v) => !v)}
                            className="px-4 py-2.5 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-primary font-label text-label-lg hover:bg-light-surface-container-low"
                          >
                            Ghi nhanh
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/ghi-chu/moi?type=session&from=today&planId=${plan.id}&courseId=${
                                  plan.course_id || ''
                                }`
                              )
                            }
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-light-secondary text-light-on-secondary font-label text-label-lg hover:opacity-90"
                          >
                            <span className="material-symbols-outlined text-[18px]">edit_note</span>
                            <span>Kết thúc buổi học</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {plan.status === 'completed' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 w-full">
                        <span className="font-body text-body-sm text-light-tertiary font-medium">
                          Đã chốt buổi học hôm nay
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={startEdit}
                            className="px-3.5 py-2 rounded border border-light-outline-variant text-light-primary font-label text-label-md"
                          >
                            Đặt mục tiêu mới
                          </button>
                          <Link
                            to="/nhat-ky"
                            className="px-4 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-primary font-label text-label-lg hover:bg-light-surface-container-low"
                          >
                            Xem lại ghi chú
                          </Link>
                        </div>
                      </div>
                    )}
                  </footer>
                </>
              ) : null}
            </article>
          </section>

          {/* Right Column: Lịch hôm nay & Việc sắp tới */}
          <aside className="lg:col-span-4 flex flex-col gap-6">
            <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
              <header className="flex items-center justify-between gap-2">
                <h2 className="font-title text-title-md text-light-on-surface">Lịch hôm nay</h2>
                <Link
                  to="/ke-hoach-tuan?view=today"
                  className="font-label text-label-md text-light-primary hover:underline"
                >
                  Xem lịch hôm nay
                </Link>
              </header>
              {todayEvents.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Không có lịch cố định trong ngày {formatShortDateVi(today)}.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {todayEvents.map((ev) => (
                    <li
                      key={ev.id}
                      className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                          {ev.start_time || '--:--'} – {ev.end_time || '--:--'}
                        </span>
                        <span className="font-label text-label-md text-light-on-surface-variant">
                          {ev.event_type === 'class'
                            ? 'Lịch lớp'
                            : ev.event_type === 'exam_prep'
                            ? 'Luyện đề'
                            : 'Tự học'}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-light-on-surface font-medium">{ev.title}</p>
                      {(ev.location || ev.lecturer) && (
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {[ev.location, ev.lecturer].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </article>

            <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
              <header className="flex items-center justify-between gap-2">
                <h2 className="font-title text-title-md text-light-on-surface">Việc sắp tới</h2>
                <Link to="/ke-hoach-tuan" className="font-label text-label-md text-light-primary hover:underline">
                  Xem tuần
                </Link>
              </header>
              <ul className="flex flex-col divide-y divide-light-outline-variant">
                {upcomingEvents.map((ev) => (
                  <li key={ev.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-mono-sm text-light-secondary">
                        {ev.courses?.code || 'CHUNG'}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {ev.is_date_tbd || !ev.event_date ? 'Chưa công bố' : formatShortDateVi(ev.event_date)}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface">{ev.title}</p>
                  </li>
                ))}
              </ul>
            </article>
          </aside>
        </div>
      )}
    </div>
  );
}
