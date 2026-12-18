import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getSignedStudyFileUrl, supabase, uploadPrivateStudyFile } from '../lib/supabase';
import { getTodayHoChiMinh } from '../lib/timezone';
import { RichTextEditor } from '../components/RichTextEditor';
import { DatePicker } from '../components/DatePicker';
import type { Course, DailyPlan, StudyNote } from '../types/database';

type NoteType = 'session' | 'discovery' | 'free';

const NOTE_TYPE_CARDS: {
  type: NoteType;
  icon: string;
  label: string;
  description: string;
}[] = [
  {
    type: 'session',
    icon: 'menu_book',
    label: 'Buổi học',
    description: 'Tổng kết kiến thức, đầu ra và vướng mắc sau buổi học',
  },
  {
    type: 'discovery',
    icon: 'explore',
    label: 'Khám phá',
    description: 'Lưu tài liệu hay, insight và cách áp dụng vào môn',
  },
  {
    type: 'free',
    icon: 'edit_note',
    label: 'Tự do',
    description: 'Soạn thảo tự do với tiêu đề, checklist và khối code',
  },
];

export function NoteEditorPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const rawType = searchParams.get('type');
  const initialType: NoteType =
    rawType === 'discovery' || rawType === 'free' || rawType === 'session' ? rawType : 'session';
  const initialCourseId = searchParams.get('courseId') || '';
  const planId = searchParams.get('planId') || '';

  const [courses, setCourses] = useState<Course[]>([]);
  const [noteType, setNoteType] = useState<NoteType>(planId && !rawType ? 'session' : initialType);
  const [courseId, setCourseId] = useState(initialCourseId);
  const [noteDate, setNoteDate] = useState(getTodayHoChiMinh());
  const [goalContext, setGoalContext] = useState('');

  // Session 5+1 fields
  const [learned, setLearned] = useState('');
  const [accomplished, setAccomplished] = useState('');
  const [blockers, setBlockers] = useState('');
  const [lecturerNotes, setLecturerNotes] = useState('');
  const [selfCheckQuestion, setSelfCheckQuestion] = useState('');
  const [selfCheckAnswer, setSelfCheckAnswer] = useState('');
  const [nextStep, setNextStep] = useState('');

  // Discovery fields
  const [discoveryTitle, setDiscoveryTitle] = useState('');
  const [discoveryUrl, setDiscoveryUrl] = useState('');
  const [whyGood, setWhyGood] = useState('');
  const [howToApply, setHowToApply] = useState('');

  // Free note fields
  const [freeTitle, setFreeTitle] = useState('');
  const [freeContent, setFreeContent] = useState<Record<string, unknown> | null>(null);

  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentStoragePath, setAttachmentStoragePath] = useState<string | null>(null);
  const [signedAttachmentUrl, setSignedAttachmentUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('courses')
      .select('*')
      .order('sort_order')
      .then(({ data }) => setCourses((data as Course[]) ?? []));

    if (id && id !== 'moi') {
      supabase
        .from('notes')
        .select('*')
        .eq('id', id)
        .maybeSingle()
        .then(async ({ data }) => {
          const n = data as StudyNote | null;
          if (!n) return;
          setNoteType(n.note_type);
          setCourseId(n.course_id || '');
          setNoteDate(n.note_date);
          setGoalContext(n.goal_context || '');
          setLearned(n.learned || '');
          setAccomplished(n.accomplished || '');
          setBlockers(n.blockers || '');
          setLecturerNotes(n.lecturer_notes || '');
          setSelfCheckQuestion(n.self_check_question || '');
          setSelfCheckAnswer(n.self_check_answer || '');
          setNextStep(n.next_step || '');
          setDiscoveryTitle(n.note_type === 'discovery' ? n.title || '' : '');
          setDiscoveryUrl(n.discovery_url || '');
          setWhyGood(n.why_good || '');
          setHowToApply(n.how_to_apply || '');
          setFreeTitle(n.note_type === 'free' ? n.title || '' : '');
          setFreeContent(n.content || null);
          setAttachmentUrl(n.attachment_url || '');
          setAttachmentStoragePath(n.attachment_storage_path || null);
          if (n.attachment_storage_path) {
            getSignedStudyFileUrl(n.attachment_storage_path)
              .then(setSignedAttachmentUrl)
              .catch(() => {});
          }
        });
    } else if (planId) {
      supabase
        .from('daily_plans')
        .select('*')
        .eq('id', planId)
        .maybeSingle()
        .then(({ data }) => {
          const p = data as DailyPlan | null;
          if (!p) return;
          setGoalContext(p.goal_title);
          setNoteDate(p.plan_date);
          if (p.course_id && !initialCourseId) setCourseId(p.course_id);
        });
    }
  }, [user, id, planId, initialCourseId]);

  const handleUploadImage = async (file: File) => {
    if (!user) return;
    setUploading(true);
    try {
      const path = await uploadPrivateStudyFile(user.id, 'notes', file);
      setAttachmentStoragePath(path);
      const signed = await getSignedStudyFileUrl(path);
      setSignedAttachmentUrl(signed);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const resolvedTitle =
        noteType === 'free'
          ? freeTitle.trim() || null
          : noteType === 'discovery'
          ? discoveryTitle.trim() || null
          : null;

      const payload = {
        user_id: user.id,
        note_type: noteType,
        course_id: courseId || null,
        daily_plan_id: planId || null,
        note_date: noteDate,
        title: resolvedTitle,
        goal_context: goalContext.trim() || null,
        learned: learned.trim() || null,
        accomplished: accomplished.trim() || null,
        blockers: blockers.trim() || null,
        lecturer_notes: lecturerNotes.trim() || null,
        self_check_question: selfCheckQuestion.trim() || null,
        self_check_answer: selfCheckAnswer.trim() || null,
        next_step: nextStep.trim() || null,
        discovery_url: discoveryUrl.trim() || null,
        why_good: whyGood.trim() || null,
        how_to_apply: howToApply.trim() || null,
        content: noteType === 'free' ? freeContent : null,
        attachment_url: attachmentUrl.trim() || null,
        attachment_storage_path: attachmentStoragePath,
        updated_at: new Date().toISOString(),
      };

      if (id && id !== 'moi') {
        await supabase.from('notes').update(payload).eq('id', id);
      } else {
        await supabase.from('notes').insert(payload);
      }

      if (planId) {
        await supabase
          .from('daily_plans')
          .update({
            status: 'completed',
            logged_summary: accomplished.trim() || learned.trim() || 'Đã hoàn thành buổi học và lưu ghi chú.',
            evidence_url: attachmentUrl.trim() || discoveryUrl.trim() || null,
            evidence_storage_path: attachmentStoragePath,
            logged_at: new Date().toISOString(),
          })
          .eq('id', planId);
      }

      navigate(planId ? '/' : '/nhat-ky');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 border-b border-light-outline-variant pb-5">
        <div>
          <p className="font-mono text-mono-sm text-light-on-surface-variant">{noteDate}</p>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
            {id && id !== 'moi' ? 'Chỉnh sửa ghi chú' : 'Tạo ghi chú'}
          </h1>
        </div>

        {/* 3 thẻ chọn loại ghi chú */}
        <div
          role="radiogroup"
          aria-label="Chọn loại ghi chú"
          className="grid grid-cols-1 md:grid-cols-3 gap-3"
        >
          {NOTE_TYPE_CARDS.map((card) => {
            const selected = noteType === card.type;
            return (
              <button
                key={card.type}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setNoteType(card.type)}
                className={`text-left p-4 rounded-lg border-2 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                  selected
                    ? 'border-light-secondary bg-light-secondary-container text-light-on-secondary-container'
                    : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low text-light-on-surface'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`material-symbols-outlined text-[22px] shrink-0 mt-0.5 ${
                      selected ? 'text-light-secondary' : 'text-light-on-surface-variant'
                    }`}
                    aria-hidden="true"
                  >
                    {card.icon}
                  </span>
                  <div className="min-w-0">
                    <span className="font-title text-title-md block text-light-on-surface">
                      {card.label}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant block mt-0.5">
                      {card.description}
                    </span>
                  </div>
                </div>
                {selected && (
                  <span
                    className="material-symbols-outlined text-[20px] text-light-secondary shrink-0"
                    aria-hidden="true"
                  >
                    check_circle
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {goalContext && (
        <div className="p-4 rounded-lg bg-light-primary-container border border-light-primary/20">
          <span className="font-label text-label-md text-light-on-primary-container">Mục tiêu buổi học:</span>
          <p className="font-body text-body-md text-light-primary font-medium">{goalContext}</p>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md">
              Môn học {noteType === 'discovery' || noteType === 'free' ? '(Tùy chọn)' : ''}
            </span>
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="rounded border border-light-outline-variant px-3 py-2 bg-white"
            >
              <option value="">Chung / Không gắn môn</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md">Ngày</span>
            <DatePicker value={noteDate} onChange={setNoteDate} ariaLabel="Chọn ngày ghi chú" />
          </div>
        </div>

        {noteType === 'session' ? (
          <>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">1. Hôm nay học gì?</span>
              <textarea
                rows={2}
                value={learned}
                onChange={(e) => setLearned(e.target.value)}
                placeholder="Tóm tắt ngắn kiến thức chính (không bắt buộc điền đủ hết các ô)"
                className="rounded border border-light-outline-variant px-3.5 py-2.5"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">2. Tôi đã làm được gì?</span>
              <textarea
                rows={2}
                value={accomplished}
                onChange={(e) => setAccomplished(e.target.value)}
                placeholder="Đầu ra cụ thể đã hoàn thành"
                className="rounded border border-light-outline-variant px-3.5 py-2.5"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">3. Tôi còn vướng ở đâu?</span>
              <textarea
                rows={2}
                value={blockers}
                onChange={(e) => setBlockers(e.target.value)}
                placeholder="Điểm chưa rõ hoặc lỗi còn gặp"
                className="rounded border border-light-outline-variant px-3.5 py-2.5"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">4. Giảng viên dặn gì?</span>
              <input
                type="text"
                value={lecturerNotes}
                onChange={(e) => setLecturerNotes(e.target.value)}
                placeholder="Lưu ý lịch, bài tập, đề thi từ giảng viên"
                className="rounded border border-light-outline-variant px-3.5 py-2.5"
              />
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg">5. Câu tự kiểm tra</span>
                <input
                  type="text"
                  value={selfCheckQuestion}
                  onChange={(e) => setSelfCheckQuestion(e.target.value)}
                  placeholder="Câu hỏi tự kiểm tra kiến thức"
                  className="rounded border border-light-outline-variant px-3.5 py-2.5"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg">Bước tiếp theo</span>
                <input
                  type="text"
                  value={nextStep}
                  onChange={(e) => setNextStep(e.target.value)}
                  placeholder="Việc cần làm ở buổi sau"
                  className="rounded border border-light-outline-variant px-3.5 py-2.5"
                />
              </label>
            </div>
          </>
        ) : noteType === 'discovery' ? (
          <>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">Tên ghi chú khám phá</span>
              <input
                type="text"
                value={discoveryTitle}
                onChange={(e) => setDiscoveryTitle(e.target.value)}
                placeholder="Ví dụ: Kiến trúc Middleware Clean Express"
                className="rounded border border-light-outline-variant px-3.5 py-2.5"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">Link tham khảo</span>
              <input
                type="url"
                value={discoveryUrl}
                onChange={(e) => setDiscoveryUrl(e.target.value)}
                placeholder="https://..."
                className="rounded border border-light-outline-variant px-3.5 py-2.5"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">Hay ở đâu?</span>
              <textarea
                rows={2}
                value={whyGood}
                onChange={(e) => setWhyGood(e.target.value)}
                placeholder="Điểm hay hoặc insight rút ra"
                className="rounded border border-light-outline-variant px-3.5 py-2.5"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">Mình có thể áp dụng gì?</span>
              <textarea
                rows={2}
                value={howToApply}
                onChange={(e) => setHowToApply(e.target.value)}
                placeholder="Cách áp dụng vào đồ án hoặc môn học"
                className="rounded border border-light-outline-variant px-3.5 py-2.5"
              />
            </label>
          </>
        ) : (
          <>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">Tiêu đề</span>
              <input
                type="text"
                value={freeTitle}
                onChange={(e) => setFreeTitle(e.target.value)}
                placeholder="Nhập tiêu đề ghi chú..."
                className="rounded border border-light-outline-variant px-3.5 py-2.5"
              />
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg">Nội dung</span>
              <RichTextEditor
                value={freeContent}
                onChange={setFreeContent}
                placeholder="Viết bất cứ điều gì bạn muốn ghi lại…"
              />
            </div>
          </>
        )}

        {/* Attachment */}
        <div className="pt-3 border-t border-light-outline-variant flex flex-col gap-3">
          <span className="font-label text-label-lg">Đính kèm link hoặc ảnh minh chứng (Storage riêng tư)</span>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="url"
              value={attachmentUrl}
              onChange={(e) => setAttachmentUrl(e.target.value)}
              placeholder="Dán link GitHub, Figma, PR..."
              className="flex-1 min-w-[200px] rounded border border-light-outline-variant px-3.5 py-2"
            />
            <label className="px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-md cursor-pointer">
              {uploading ? 'Đang tải ảnh...' : 'Chọn ảnh / tệp'}
              <input
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadImage(f);
                }}
              />
            </label>
          </div>
          {signedAttachmentUrl && (
            <a
              href={signedAttachmentUrl}
              target="_blank"
              rel="noreferrer"
              className="font-label text-label-md text-light-primary hover:underline"
            >
              Xem tệp đã đính kèm trong Storage riêng tư ↗
            </a>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-light-outline-variant">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-4 py-2.5 rounded border border-light-outline-variant text-light-primary font-label text-label-lg"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded bg-light-secondary text-light-on-secondary font-label text-label-lg"
          >
            {saving ? 'Đang lưu...' : 'Lưu ghi chú'}
          </button>
        </div>
      </form>
    </div>
  );
}
