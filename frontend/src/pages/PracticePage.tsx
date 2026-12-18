import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { getSignedStudyFileUrl, supabase, uploadPrivateStudyFile } from '../lib/supabase';
import { getTodayHoChiMinh } from '../lib/timezone';
import type { Course, PracticeExam, WrongQuestion } from '../types/database';

export function PracticePage() {
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [exams, setExams] = useState<PracticeExam[]>([]);
  const [filterCode, setFilterCode] = useState('ALL');
  const [showAdd, setShowAdd] = useState(false);

  // Add exam state
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [examFormat, setExamFormat] = useState<'pdf' | 'image' | 'link' | 'text'>('text');
  const [exeType, setExeType] = useState<'' | 'case_study' | 'checkpoint' | 'pitch_critique'>('');
  const [contentText, setContentText] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [answerKey, setAnswerKey] = useState('');
  const [file, setFile] = useState<File | null>(null);

  // Answer visibility per exam
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, boolean>>({});

  // Attempt form per exam
  const [attemptExamId, setAttemptExamId] = useState<string | null>(null);
  const [attemptScore, setAttemptScore] = useState('8.0');
  const [attemptDuration, setAttemptDuration] = useState('45');
  const [wrongText, setWrongText] = useState('');
  const [weakTopic, setWeakTopic] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    const [{ data: cs }, { data: ex }] = await Promise.all([
      supabase.from('courses').select('*').order('sort_order'),
      supabase
        .from('practice_exams')
        .select('*, courses(code, name), practice_attempts(*)')
        .order('created_at', { ascending: false }),
    ]);
    const list = (cs as Course[]) ?? [];
    setCourses(list);
    if (list.length > 0 && !courseId) setCourseId(list[0].id);
    setExams((ex as PracticeExam[]) ?? []);
  }, [user, courseId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedCourse = courses.find((c) => c.id === courseId);

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !courseId || !title.trim()) return;
    let storagePath: string | null = null;
    if (file) {
      storagePath = await uploadPrivateStudyFile(user.id, 'practice', file);
    }
    await supabase.from('practice_exams').insert({
      user_id: user.id,
      course_id: courseId,
      title: title.trim(),
      exam_format: examFormat,
      exe_type: selectedCourse?.code === 'EXE101' && exeType ? exeType : null,
      content_text: contentText.trim() || null,
      resource_url: resourceUrl.trim() || null,
      storage_path: storagePath,
      answer_key: answerKey.trim() || null,
    });
    setTitle('');
    setContentText('');
    setResourceUrl('');
    setAnswerKey('');
    setFile(null);
    setShowAdd(false);
    await loadData();
  };

  const handleAddAttempt = async (e: React.FormEvent, exam: PracticeExam) => {
    e.preventDefault();
    if (!user) return;
    const prevCount = exam.practice_attempts?.length ?? 0;
    const wrongQuestions: WrongQuestion[] = wrongText.trim()
      ? [
          {
            id: `wq-${Date.now()}`,
            question: wrongText.trim(),
            weak_topic: weakTopic.trim() || undefined,
            added_to_plan: false,
          },
        ]
      : [];

    await supabase.from('practice_attempts').insert({
      user_id: user.id,
      exam_id: exam.id,
      attempt_number: prevCount + 1,
      score: attemptScore ? Number(attemptScore) : null,
      duration_minutes: attemptDuration ? Number(attemptDuration) : null,
      wrong_questions: wrongQuestions,
      weak_topics: weakTopic.trim() ? [weakTopic.trim()] : [],
    });
    setAttemptExamId(null);
    setWrongText('');
    setWeakTopic('');
    await loadData();
  };

  const handleWrongToPlan = async (exam: PracticeExam, attemptId: string, wq: WrongQuestion) => {
    await apiFetch('/api/practice/wrong-to-plan', {
      method: 'POST',
      body: JSON.stringify({
        course_id: exam.course_id,
        attempt_id: attemptId,
        question_id: wq.id,
        title: `Ôn câu sai (${exam.courses?.code || 'Luyện đề'}): ${wq.weak_topic || wq.question}`,
        event_date: getTodayHoChiMinh(),
        start_time: '20:00',
        end_time: '21:00',
        description: `Từ đề: ${exam.title} — ${wq.question}`,
      }),
    });
    await loadData();
  };

  const filteredExams = exams.filter((e) => filterCode === 'ALL' || e.courses?.code === filterCode);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-light-outline-variant pb-5">
        <div>
          <p className="font-mono text-mono-sm text-light-on-surface-variant">
            Kho đề cá nhân (khởi tạo trống để bạn tự bổ sung đề các kỳ trước)
          </p>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
            Luyện đề
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="px-4 py-2 rounded bg-light-secondary text-light-on-secondary font-label text-label-md"
        >
          + Thêm đề
        </button>
      </header>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilterCode('ALL')}
          className={`px-3.5 py-1.5 rounded font-label text-label-md border ${
            filterCode === 'ALL'
              ? 'bg-light-primary text-light-on-primary border-light-primary'
              : 'bg-white border-light-outline-variant text-light-on-surface-variant'
          }`}
        >
          Tất cả môn
        </button>
        {courses.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFilterCode(c.code)}
            className={`px-3.5 py-1.5 rounded font-label text-label-md border ${
              filterCode === c.code
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'bg-white border-light-outline-variant text-light-on-surface-variant'
            }`}
          >
            {c.code}
          </button>
        ))}
      </div>

      {showAdd && (
        <form
          onSubmit={handleAddExam}
          className="p-5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Môn học</span>
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="rounded border border-light-outline-variant px-3 py-2 bg-white"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Định dạng</span>
            <select
              value={examFormat}
              onChange={(e) => setExamFormat(e.target.value as typeof examFormat)}
              className="rounded border border-light-outline-variant px-3 py-2 bg-white"
            >
              <option value="text">Văn bản</option>
              <option value="link">Link</option>
              <option value="pdf">PDF</option>
              <option value="image">Ảnh</option>
            </select>
          </label>
          {selectedCourse?.code === 'EXE101' && (
            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="font-label text-label-md">Loại bài EXE101</span>
              <select
                value={exeType}
                onChange={(e) => setExeType(e.target.value as typeof exeType)}
                className="rounded border border-light-outline-variant px-3 py-2 bg-white"
              >
                <option value="">Chọn loại...</option>
                <option value="case_study">Case study</option>
                <option value="checkpoint">Checkpoint</option>
                <option value="pitch_critique">Phản biện pitch</option>
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1 md:col-span-2">
            <span className="font-label text-label-md">Tên đề / Bộ câu hỏi</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Đề PE SDN302 — Fall 2025"
              className="rounded border border-light-outline-variant px-3 py-2 bg-white"
            />
          </label>
          {(examFormat === 'pdf' || examFormat === 'image') && (
            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="font-label text-label-md">Tải tệp lên Storage riêng tư</span>
              <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
          )}
          {examFormat === 'link' && (
            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="font-label text-label-md">URL đề</span>
              <input
                type="url"
                value={resourceUrl}
                onChange={(e) => setResourceUrl(e.target.value)}
                className="rounded border border-light-outline-variant px-3 py-2 bg-white"
              />
            </label>
          )}
          <label className="flex flex-col gap-1 md:col-span-2">
            <span className="font-label text-label-md">Nội dung / Đề bài</span>
            <textarea
              rows={3}
              value={contentText}
              onChange={(e) => setContentText(e.target.value)}
              className="rounded border border-light-outline-variant px-3 py-2 bg-white"
            />
          </label>
          <label className="flex flex-col gap-1 md:col-span-2">
            <span className="font-label text-label-md">Lời giải (ẩn cho tới khi bạn mở)</span>
            <textarea
              rows={2}
              value={answerKey}
              onChange={(e) => setAnswerKey(e.target.value)}
              className="rounded border border-light-outline-variant px-3 py-2 bg-white"
            />
          </label>
          <div className="md:col-span-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3.5 py-2 rounded border border-light-outline-variant"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
            >
              Lưu đề
            </button>
          </div>
        </form>
      )}

      {filteredExams.length === 0 ? (
        <div className="p-10 rounded-lg border border-dashed border-light-outline text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant">quiz</span>
          <h2 className="font-headline text-headline-md text-light-on-surface">Chưa có đề luyện</h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Kho đề bắt đầu trống để bạn tự bổ sung đề PDF, ảnh, link hoặc văn bản của các kỳ trước.
          </p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="px-4 py-2 rounded bg-light-secondary text-light-on-secondary font-label text-label-md"
          >
            + Thêm đề đầu tiên
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {filteredExams.map((exam) => (
            <article
              key={exam.id}
              className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4"
            >
              <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-mono-sm text-light-secondary">
                      {exam.courses?.code} · {exam.exam_format.toUpperCase()}
                    </span>
                    {exam.exe_type && (
                      <span className="px-2 py-0.5 rounded bg-light-primary-container text-light-on-primary-container font-label text-[11px]">
                        {exam.exe_type}
                      </span>
                    )}
                  </div>
                  <h2 className="font-headline text-headline-md text-light-on-surface">{exam.title}</h2>
                </div>
                <div className="flex items-center gap-2">
                  {exam.storage_path && (
                    <button
                      type="button"
                      onClick={async () => {
                        const url = await getSignedStudyFileUrl(exam.storage_path!);
                        window.open(url, '_blank', 'noopener,noreferrer');
                      }}
                      className="px-3 py-1.5 rounded border border-light-outline-variant font-label text-label-md text-light-primary"
                    >
                      Mở tệp đề
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAttemptExamId(attemptExamId === exam.id ? null : exam.id)}
                    className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                  >
                    + Ghi lượt làm
                  </button>
                </div>
              </header>

              {exam.content_text && (
                <p className="font-body text-body-md text-light-on-surface whitespace-pre-line">
                  {exam.content_text}
                </p>
              )}

              {exam.answer_key && (
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedAnswers((prev) => ({ ...prev, [exam.id]: !prev[exam.id] }))
                    }
                    className="font-label text-label-md text-light-secondary hover:underline"
                  >
                    {revealedAnswers[exam.id] ? 'Ẩn lời giải' : 'Hiện lời giải'}
                  </button>
                  {revealedAnswers[exam.id] && (
                    <div className="mt-2 p-3.5 rounded bg-light-surface-container-low border border-light-outline-variant text-body-sm whitespace-pre-line">
                      {exam.answer_key}
                    </div>
                  )}
                </div>
              )}

              {attemptExamId === exam.id && (
                <form
                  onSubmit={(e) => handleAddAttempt(e, exam)}
                  className="p-4 rounded bg-light-surface-container-low border border-light-outline-variant grid grid-cols-1 md:grid-cols-2 gap-3"
                >
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Điểm (0–10)</span>
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      max={10}
                      value={attemptScore}
                      onChange={(e) => setAttemptScore(e.target.value)}
                      className="rounded border border-light-outline-variant px-3 py-1.5 bg-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Thời gian làm (phút)</span>
                    <input
                      type="number"
                      value={attemptDuration}
                      onChange={(e) => setAttemptDuration(e.target.value)}
                      className="rounded border border-light-outline-variant px-3 py-1.5 bg-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Câu sai / Cần chú ý</span>
                    <input
                      type="text"
                      value={wrongText}
                      onChange={(e) => setWrongText(e.target.value)}
                      placeholder="Ví dụ: Câu 4 sai thứ tự middleware"
                      className="rounded border border-light-outline-variant px-3 py-1.5 bg-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Chủ đề yếu cần ôn</span>
                    <input
                      type="text"
                      value={weakTopic}
                      onChange={(e) => setWeakTopic(e.target.value)}
                      placeholder="Ví dụ: Error Middleware Express"
                      className="rounded border border-light-outline-variant px-3 py-1.5 bg-white"
                    />
                  </label>
                  <div className="md:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAttemptExamId(null)}
                      className="px-3 py-1.5 rounded border border-light-outline-variant bg-white"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded bg-light-secondary text-light-on-secondary font-label text-label-md"
                    >
                      Lưu lượt làm
                    </button>
                  </div>
                </form>
              )}

              {exam.practice_attempts && exam.practice_attempts.length > 0 && (
                <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant">
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    Lịch sử lượt làm ({exam.practice_attempts.length})
                  </span>
                  {exam.practice_attempts.map((att) => (
                    <div
                      key={att.id}
                      className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between text-body-sm">
                        <span className="font-mono">
                          Lượt {att.attempt_number} · Điểm: <strong>{att.score ?? '—'}</strong> ·{' '}
                          {att.duration_minutes ?? '—'} phút
                        </span>
                      </div>
                      {Array.isArray(att.wrong_questions) &&
                        att.wrong_questions.map((wq) => (
                          <div
                            key={wq.id}
                            className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded border border-light-outline-variant"
                          >
                            <span className="text-body-sm">
                              <strong>Câu sai:</strong> {wq.question}{' '}
                              {wq.weak_topic && <em>({wq.weak_topic})</em>}
                            </span>
                            <button
                              type="button"
                              disabled={Boolean(wq.added_to_plan)}
                              onClick={() => handleWrongToPlan(exam, att.id, wq)}
                              className="px-3 py-1 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-md disabled:opacity-60"
                            >
                              {wq.added_to_plan ? 'Đã đưa vào kế hoạch' : '+ Đưa vào kế hoạch ôn'}
                            </button>
                          </div>
                        ))}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
