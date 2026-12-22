import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { CreateCourseDialog } from '../components/CreateCourseDialog';
import { getSignedStudyFileUrl, supabase, uploadPrivateStudyFile } from '../lib/supabase';
import { calculateCourseGrades } from '../lib/gradeCalculator';
import { extractTextFromRichContent } from '../components/RichTextEditor';
import type { Course, GradeItem, MaterialItem, RoadmapItem, StudyNote } from '../types/database';

type TabKey = 'roadmap' | 'materials' | 'grades' | 'notes';

export function CoursesPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [courses, setCourses] = useState<Course[]>([]);
  const [roadmapStats, setRoadmapStats] = useState<Record<string, { done: number; total: number }>>({});
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<TabKey>('roadmap');

  const [roadmap, setRoadmap] = useState<RoadmapItem[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [grades, setGrades] = useState<GradeItem[]>([]);
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showCreateCourse, setShowCreateCourse] = useState(false);

  // Roadmap form
  const [showAddRoadmap, setShowAddRoadmap] = useState(false);
  const [rmWeek, setRmWeek] = useState(1);
  const [rmTopic, setRmTopic] = useState('');
  const [rmTodo, setRmTodo] = useState('');
  const [rmDeliverable, setRmDeliverable] = useState('');
  const [rmSource, setRmSource] = useState<'syllabus' | 'lecturer' | 'self_study'>('lecturer');

  // Material form
  const [matTitle, setMatTitle] = useState('');
  const [matUrl, setMatUrl] = useState('');
  const [matSource, setMatSource] = useState<'syllabus' | 'lecturer' | 'self_study'>('lecturer');
  const [matFile, setMatFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadCourses = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [{ data, error: coursesError }, { data: roadmapRows, error: roadmapError }] = await Promise.all([
        supabase.from('courses').select('*').order('sort_order'),
        supabase.from('roadmap_items').select('course_id, status'),
      ]);
      if (coursesError) throw coursesError;
      if (roadmapError) throw roadmapError;
      const list = (data as Course[]) ?? [];
      setCourses(list);

      const stats: Record<string, { done: number; total: number }> = {};
      for (const row of (roadmapRows as Pick<RoadmapItem, 'course_id' | 'status'>[]) ?? []) {
        const entry = (stats[row.course_id] ??= { done: 0, total: 0 });
        entry.total += 1;
        if (row.status === 'done') entry.done += 1;
      }
      setRoadmapStats(stats);

      if (list.length > 0 && !selectedCourseId) {
        const sdn = list.find((c) => c.code === 'SDN302') || list[0];
        setSelectedCourseId(sdn.id);
      }
    } catch {
      setLoadError('Không thể tải danh sách môn học. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [user, selectedCourseId]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const loadCourseDetail = useCallback(async () => {
    if (!selectedCourseId) return;
    const [{ data: rm }, { data: mat }, { data: gr }, { data: nt }] = await Promise.all([
      supabase
        .from('roadmap_items')
        .select('*')
        .eq('course_id', selectedCourseId)
        .order('week_number')
        .order('sort_order'),
      supabase.from('materials').select('*').eq('course_id', selectedCourseId).order('created_at', { ascending: false }),
      supabase.from('grade_items').select('*').eq('course_id', selectedCourseId).order('sort_order'),
      supabase.from('notes').select('*').eq('course_id', selectedCourseId).order('note_date', { ascending: false }),
    ]);
    const rmList = (rm as RoadmapItem[]) ?? [];
    setRoadmap(rmList);
    setRoadmapStats((prev) => ({
      ...prev,
      [selectedCourseId]: {
        done: rmList.filter((item) => item.status === 'done').length,
        total: rmList.length,
      },
    }));
    setMaterials((mat as MaterialItem[]) ?? []);
    setGrades((gr as GradeItem[]) ?? []);
    setNotes((nt as StudyNote[]) ?? []);
  }, [selectedCourseId]);

  useEffect(() => {
    loadCourseDetail();
  }, [loadCourseDetail]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId);

  const handleAddRoadmap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedCourseId || !rmTopic.trim()) return;
    await supabase.from('roadmap_items').insert({
      user_id: user.id,
      course_id: selectedCourseId,
      week_number: rmWeek,
      sort_order: roadmap.length + 1,
      topic: rmTopic.trim(),
      todo: rmTodo.trim(),
      deliverable: rmDeliverable.trim(),
      status: 'pending',
      source: rmSource,
    });
    setRmTopic('');
    setRmTodo('');
    setRmDeliverable('');
    setShowAddRoadmap(false);
    await loadCourseDetail();
  };

  const handleShiftWeek = async (item: RoadmapItem, delta: number) => {
    const nextWeek = Math.max(1, Math.min(20, item.week_number + delta));
    await supabase
      .from('roadmap_items')
      .update({ week_number: nextWeek, updated_at: new Date().toISOString() })
      .eq('id', item.id);
    await loadCourseDetail();
  };

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= roadmap.length) return;
    const a = roadmap[index];
    const b = roadmap[targetIdx];
    await Promise.all([
      supabase.from('roadmap_items').update({ sort_order: b.sort_order }).eq('id', a.id),
      supabase.from('roadmap_items').update({ sort_order: a.sort_order }).eq('id', b.id),
    ]);
    await loadCourseDetail();
  };

  const handleCycleStatus = async (item: RoadmapItem) => {
    const next =
      item.status === 'pending' ? 'in_progress' : item.status === 'in_progress' ? 'done' : 'pending';
    await supabase
      .from('roadmap_items')
      .update({ status: next, updated_at: new Date().toISOString() })
      .eq('id', item.id);
    await loadCourseDetail();
  };

  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedCourseId || !matTitle.trim()) return;
    setUploading(true);
    try {
      let storagePath: string | null = null;
      let matType: MaterialItem['material_type'] = 'link';
      if (matFile) {
        storagePath = await uploadPrivateStudyFile(user.id, `materials/${selectedCourse?.code}`, matFile);
        matType = matFile.name.toLowerCase().endsWith('.pdf') ? 'pdf' : 'file';
      }
      await supabase.from('materials').insert({
        user_id: user.id,
        course_id: selectedCourseId,
        title: matTitle.trim(),
        material_type: matType,
        url: matUrl.trim() || null,
        storage_path: storagePath,
        source: matSource,
      });
      setMatTitle('');
      setMatUrl('');
      setMatFile(null);
      await loadCourseDetail();
    } finally {
      setUploading(false);
    }
  };

  const handleOpenStorageFile = async (path: string) => {
    const url = await getSignedStudyFileUrl(path);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleScoreChange = async (
    itemId: string,
    field: 'actual_score' | 'simulated_score',
    rawValue: string
  ) => {
    const trimmed = rawValue.trim();
    const parsed = trimmed === '' ? null : Math.max(0, Math.min(10, Number(trimmed)));
    if (trimmed !== '' && Number.isNaN(parsed)) return;

    setGrades((prev) =>
      prev.map((g) => (g.id === itemId ? { ...g, [field]: parsed } : g))
    );
    await supabase
      .from('grade_items')
      .update({ [field]: parsed, updated_at: new Date().toISOString() })
      .eq('id', itemId);
  };

  const gradeSummary = selectedCourse
    ? calculateCourseGrades(grades, Number(selectedCourse.passing_total), selectedCourse.final_exam_min)
    : null;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1 border-b border-light-outline-variant pb-5">
        <p className="font-mono text-mono-sm text-light-on-surface-variant">{profile?.semester || 'Học kỳ 7'} · {courses.length} môn học</p>
        <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
          Môn học
        </h1>
        <button type="button" onClick={() => setShowCreateCourse(true)} disabled={!user || loading}
          className="self-start mt-3 rounded bg-light-primary px-4 py-2.5 font-label text-label-lg text-light-on-primary disabled:opacity-60">
          + Thêm môn học
        </button>
      </header>

      {loading ? (
        <p className="text-body-md text-light-on-surface-variant">Đang tải danh sách môn...</p>
      ) : loadError ? (
        <div role="alert" className="rounded-lg border border-light-error/30 bg-light-error-container p-5 text-light-on-error-container">
          <p>{loadError}</p>
          <button type="button" onClick={loadCourses} className="mt-3 rounded border border-light-outline-variant px-3 py-2">Thử lại</button>
        </div>
      ) : courses.length === 0 ? (
        <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-6">
          <h2 className="font-headline text-title-lg">Chưa có môn học nào</h2>
          <p className="mt-2 font-body text-body-md text-light-on-surface-variant">Thêm môn học đầu tiên để bắt đầu lập kế hoạch học tập.</p>
          <button type="button" onClick={() => setShowCreateCourse(true)} className="mt-4 rounded bg-light-primary px-4 py-2 font-label text-label-md text-light-on-primary">Tạo môn học đầu tiên</button>
        </div>
      ) : (
        <>
          {/* Course Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {courses.map((c) => {
              const active = c.id === selectedCourseId;
              const stat = roadmapStats[c.id] ?? { done: 0, total: 0 };
              const percent = stat.total > 0 ? Math.round((stat.done / stat.total) * 100) : 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCourseId(c.id)}
                  className={`text-left p-4 rounded-lg border transition-colors flex flex-col justify-between gap-3 ${
                    active
                      ? 'bg-light-primary-container border-light-primary text-light-on-primary-container'
                      : 'bg-light-surface-container-lowest border-light-outline-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <div>
                    <span className="font-mono text-mono-sm text-light-secondary block">{c.code}</span>
                    <h2 className="font-title text-title-md text-light-on-surface mt-1 line-clamp-2">
                      {c.name}
                    </h2>
                  </div>
                  <div className="pt-1 flex flex-col gap-1.5 w-full">
                    <div className="flex items-center justify-end font-mono text-mono-sm">
                      <span className="font-medium text-light-on-surface">{percent}%</span>
                    </div>
                    <progress
                      value={percent}
                      max={100}
                      aria-label={`Tiến độ lộ trình ${c.code}: ${percent}%`}
                      className="course-progress"
                      style={
                        active
                          ? ({ '--progress-bar-track': 'rgba(27, 54, 93, 0.16)' } as React.CSSProperties)
                          : undefined
                      }
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {selectedCourse && (
            <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-5 md:p-6 flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant pb-4">
                <div>
                  <span className="font-mono text-mono-sm text-light-secondary">{selectedCourse.code}</span>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    {selectedCourse.english_name || selectedCourse.name}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2" role="tablist">
                  {(
                    [
                      ['roadmap', 'Lộ trình'],
                      ['materials', 'Học liệu'],
                      ['grades', 'Đánh giá'],
                      ['notes', 'Nhật ký học'],
                    ] as [TabKey, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === key}
                      onClick={() => setActiveTab(key)}
                      className={`px-4 py-2 rounded font-label text-label-md transition-colors ${
                        activeTab === key
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* TAB 1: Lộ trình */}
              {activeTab === 'roadmap' && (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Có thể thêm, đổi thứ tự hoặc dời tuần khi giảng viên thay đổi lịch bài học.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowAddRoadmap((v) => !v)}
                      className="px-3.5 py-2 rounded bg-light-secondary text-light-on-secondary font-label text-label-md"
                    >
                      + Thêm mục lộ trình
                    </button>
                  </div>

                  {showAddRoadmap && (
                    <form
                      onSubmit={handleAddRoadmap}
                      className="p-4 rounded bg-light-surface-container-low border border-light-outline-variant grid grid-cols-1 md:grid-cols-2 gap-3"
                    >
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Tuần</span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={rmWeek}
                          onChange={(e) => setRmWeek(Number(e.target.value))}
                          className="rounded border border-light-outline-variant px-3 py-2 bg-white"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Nguồn</span>
                        <select
                          value={rmSource}
                          onChange={(e) => setRmSource(e.target.value as typeof rmSource)}
                          className="rounded border border-light-outline-variant px-3 py-2 bg-white"
                        >
                          <option value="syllabus">Syllabus</option>
                          <option value="lecturer">Giảng viên</option>
                          <option value="self_study">Tự học</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 md:col-span-2">
                        <span className="font-label text-label-md">Chủ đề</span>
                        <input
                          type="text"
                          required
                          value={rmTopic}
                          onChange={(e) => setRmTopic(e.target.value)}
                          className="rounded border border-light-outline-variant px-3 py-2 bg-white"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Việc cần làm</span>
                        <input
                          type="text"
                          value={rmTodo}
                          onChange={(e) => setRmTodo(e.target.value)}
                          className="rounded border border-light-outline-variant px-3 py-2 bg-white"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Đầu ra</span>
                        <input
                          type="text"
                          value={rmDeliverable}
                          onChange={(e) => setRmDeliverable(e.target.value)}
                          className="rounded border border-light-outline-variant px-3 py-2 bg-white"
                        />
                      </label>
                      <div className="md:col-span-2 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAddRoadmap(false)}
                          className="px-3 py-1.5 rounded border border-light-outline-variant"
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                        >
                          Lưu mục
                        </button>
                      </div>
                    </form>
                  )}

                  <ul className="flex flex-col gap-3">
                    {roadmap.map((item, idx) => (
                      <li
                        key={item.id}
                        className="p-4 rounded-lg border border-light-outline-variant bg-light-surface-container-low/50 flex flex-wrap items-start justify-between gap-4"
                      >
                        <div className="flex flex-col gap-1.5 flex-1 min-w-[240px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-mono-sm px-2 py-0.5 rounded bg-light-primary-container text-light-on-primary-container">
                              Tuần {item.week_number}
                            </span>
                            <span className="font-label text-label-md px-2 py-0.5 rounded border border-light-outline-variant bg-white">
                              {item.source === 'syllabus'
                                ? 'Syllabus'
                                : item.source === 'lecturer'
                                ? 'Giảng viên'
                                : 'Tự học'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCycleStatus(item)}
                              className={`font-label text-label-md px-2.5 py-0.5 rounded ${
                                item.status === 'done'
                                  ? 'bg-light-tertiary-container text-light-on-tertiary-container'
                                  : item.status === 'in_progress'
                                  ? 'bg-light-secondary-container text-light-on-secondary-container'
                                  : 'bg-light-surface-container text-light-on-surface-variant'
                              }`}
                            >
                              {item.status === 'done'
                                ? 'Hoàn thành'
                                : item.status === 'in_progress'
                                ? 'Đang làm'
                                : 'Chưa làm'}
                            </button>
                          </div>
                          <h3 className="font-title text-title-md text-light-on-surface">{item.topic}</h3>
                          {item.todo && (
                            <p className="font-body text-body-sm text-light-on-surface-variant">
                              <strong>Việc:</strong> {item.todo}
                            </p>
                          )}
                          {item.deliverable && (
                            <p className="font-body text-body-sm text-light-primary">
                              <strong>Đầu ra:</strong> {item.deliverable}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            title="Lên"
                            onClick={() => handleMoveOrder(idx, -1)}
                            className="p-1.5 rounded border border-light-outline-variant bg-white hover:bg-light-surface-container"
                          >
                            <span className="material-symbols-outlined text-[18px]">arrow_upward</span>
                          </button>
                          <button
                            type="button"
                            title="Xuống"
                            onClick={() => handleMoveOrder(idx, 1)}
                            className="p-1.5 rounded border border-light-outline-variant bg-white hover:bg-light-surface-container"
                          >
                            <span className="material-symbols-outlined text-[18px]">arrow_downward</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShiftWeek(item, -1)}
                            className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white font-mono text-mono-sm hover:bg-light-surface-container"
                          >
                            -1 tuần
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShiftWeek(item, 1)}
                            className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white font-mono text-mono-sm hover:bg-light-surface-container"
                          >
                            +1 tuần
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* TAB 2: Học liệu */}
              {activeTab === 'materials' && (
                <div className="flex flex-col gap-5">
                  <form
                    onSubmit={handleAddMaterial}
                    className="p-4 rounded bg-light-surface-container-low border border-light-outline-variant grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
                  >
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md">Tên học liệu</span>
                      <input
                        type="text"
                        required
                        value={matTitle}
                        onChange={(e) => setMatTitle(e.target.value)}
                        placeholder="Ví dụ: Slide Chapter 3"
                        className="rounded border border-light-outline-variant px-3 py-2 bg-white"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md">Link (tùy chọn)</span>
                      <input
                        type="url"
                        value={matUrl}
                        onChange={(e) => setMatUrl(e.target.value)}
                        placeholder="https://..."
                        className="rounded border border-light-outline-variant px-3 py-2 bg-white"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md">Tệp riêng tư (Storage)</span>
                      <input
                        type="file"
                        onChange={(e) => setMatFile(e.target.files?.[0] ?? null)}
                        className="text-body-sm"
                      />
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={matSource}
                        onChange={(e) => setMatSource(e.target.value as typeof matSource)}
                        className="rounded border border-light-outline-variant px-2 py-2 bg-white text-body-sm"
                      >
                        <option value="syllabus">Syllabus</option>
                        <option value="lecturer">Giảng viên</option>
                        <option value="self_study">Tự học</option>
                      </select>
                      <button
                        type="submit"
                        disabled={uploading}
                        className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                      >
                        {uploading ? 'Đang tải...' : 'Thêm'}
                      </button>
                    </div>
                  </form>

                  <ul className="flex flex-col gap-2.5">
                    {materials.map((m) => (
                      <li
                        key={m.id}
                        className="p-3.5 rounded border border-light-outline-variant flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-label text-label-lg text-light-on-surface">{m.title}</p>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant">
                            {m.material_type} · {m.source}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {m.url && (
                            <a
                              href={m.url}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-1.5 rounded border border-light-outline-variant text-light-primary font-label text-label-md"
                            >
                              Mở link
                            </a>
                          )}
                          {m.storage_path && (
                            <button
                              type="button"
                              onClick={() => handleOpenStorageFile(m.storage_path!)}
                              className="px-3 py-1.5 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-md"
                            >
                              Tải tệp riêng tư
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* TAB 3: Đánh giá (Bảng điểm theo syllabus) */}
              {activeTab === 'grades' && gradeSummary && (
                <div className="flex flex-col gap-6">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Đã đóng góp (Thực)
                      </span>
                      <p className="font-mono text-headline-lg text-light-primary mt-1">
                        {gradeSummary.actualEarned.toFixed(2)}
                      </p>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        {gradeSummary.actualCompletedWeight}% tỷ trọng
                      </span>
                    </div>
                    <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Tổng thử (Thực + Giả định)
                      </span>
                      <p className="font-mono text-headline-lg text-light-secondary mt-1">
                        {gradeSummary.effectiveTotal.toFixed(2)}
                      </p>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        Còn lại {gradeSummary.remainingWeight}%
                      </span>
                    </div>
                    <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        TB cần cho phần còn lại
                      </span>
                      <p className="font-mono text-headline-lg text-light-on-surface mt-1">
                        {gradeSummary.requiredAvgOnRemaining !== null
                          ? gradeSummary.requiredAvgOnRemaining.toFixed(2)
                          : '—'}
                      </p>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        Để đạt tổng ≥ {selectedCourse.passing_total}
                      </span>
                    </div>
                    <div
                      className={`p-4 rounded-lg border ${
                        gradeSummary.isImpossibleInScale
                          ? 'bg-light-error-container border-light-error/40 text-light-on-error-container'
                          : 'bg-light-tertiary-container border-light-tertiary/30 text-light-on-tertiary-container'
                      }`}
                    >
                      <span className="font-label text-label-md">Trạng thái qua môn</span>
                      <p className="font-headline text-headline-md mt-1">
                        {gradeSummary.isImpossibleInScale ? 'Không đạt kịch bản' : 'Khả thi trong thang 0–10'}
                      </p>
                    </div>
                  </div>

                  {gradeSummary.finalExamSummary && (
                    <div className="p-4 rounded bg-light-primary-container border border-light-primary/20 text-body-sm">
                      <strong>Quy tắc Final Exam ({gradeSummary.finalExamSummary.groupWeight}% PE + TE):</strong>{' '}
                      Cần trung bình nhóm ≥ {gradeSummary.finalExamSummary.minRequired?.toFixed(1)}.{' '}
                      {gradeSummary.finalExamSummary.neededAvgOnRemainingExam !== null && (
                        <span>
                          Phần thi còn lại cần tối thiểu{' '}
                          <strong className="font-mono">
                            {gradeSummary.finalExamSummary.neededAvgOnRemainingExam.toFixed(2)}
                          </strong>
                          .
                        </span>
                      )}
                    </div>
                  )}

                  {gradeSummary.blockingReasons.length > 0 && (
                    <div className="p-4 rounded bg-light-error-container border border-light-error/30 text-light-on-error-container flex flex-col gap-1">
                      <strong className="font-label text-label-lg">Điều kiện đang vướng:</strong>
                      <ul className="list-disc pl-5 text-body-sm">
                        {gradeSummary.blockingReasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-light-outline-variant font-label text-label-md text-light-on-surface-variant">
                          <th className="py-2.5 pr-4">Hạng mục</th>
                          <th className="py-2.5 px-3">Tỷ trọng</th>
                          <th className="py-2.5 px-3">Ngưỡng tối thiểu</th>
                          <th className="py-2.5 px-3">Điểm thực (0–10)</th>
                          <th className="py-2.5 px-3">Điểm giả định (0–10)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant">
                        {grades.map((g) => (
                          <tr key={g.id}>
                            <td className="py-3 pr-4 font-body text-body-md font-medium">
                              {g.name}
                            </td>
                            <td className="py-3 px-3 font-mono text-mono-md">{g.weight}%</td>
                            <td className="py-3 px-3 font-mono text-mono-sm text-light-on-surface-variant">
                              {g.min_required !== null ? `≥ ${g.min_required}` : g.exam_group ? 'Nhóm FE ≥ 4.0' : '—'}
                            </td>
                            <td className="py-3 px-3">
                              <input
                                type="number"
                                min={0}
                                max={10}
                                step={0.1}
                                placeholder="Trống"
                                value={g.actual_score ?? ''}
                                onChange={(e) => handleScoreChange(g.id, 'actual_score', e.target.value)}
                                className="w-24 rounded border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-md bg-white"
                              />
                            </td>
                            <td className="py-3 px-3">
                              <input
                                type="number"
                                min={0}
                                max={10}
                                step={0.1}
                                placeholder="Thử..."
                                disabled={g.actual_score !== null}
                                value={g.simulated_score ?? ''}
                                onChange={(e) => handleScoreChange(g.id, 'simulated_score', e.target.value)}
                                className="w-24 rounded border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-md bg-light-surface-container-low disabled:opacity-50"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 4: Nhật ký học */}
              {activeTab === 'notes' && (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Ghi chú gắn với môn {selectedCourse.code}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate(`/ghi-chu/moi?type=session&courseId=${selectedCourse.id}`)}
                      className="px-4 py-2 rounded bg-light-secondary text-light-on-secondary font-label text-label-md"
                    >
                      + Tạo ghi chú buổi học
                    </button>
                  </div>
                  {notes.length === 0 ? (
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Chưa có ghi chú nào cho môn này.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {notes.map((n) => (
                        <li
                          key={n.id}
                          className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low/50 flex items-center justify-between gap-3"
                        >
                          <div>
                            <span className="font-mono text-mono-sm text-light-on-surface-variant">
                              {n.note_date} ·{' '}
                              {n.note_type === 'session'
                                ? 'Buổi học'
                                : n.note_type === 'discovery'
                                ? 'Khám phá'
                                : 'Tự do'}
                            </span>
                            <p className="font-title text-title-md text-light-on-surface">
                              {n.title ||
                                n.learned ||
                                n.accomplished ||
                                extractTextFromRichContent(n.content) ||
                                'Ghi chú chưa đặt tiêu đề'}
                            </p>
                          </div>
                          <Link
                            to={`/ghi-chu/${n.id}`}
                            className="px-3 py-1.5 rounded border border-light-outline-variant bg-white font-label text-label-md text-light-primary"
                          >
                            Mở
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}
      {showCreateCourse && <CreateCourseDialog
        sortOrder={Math.max(0, ...courses.map(course => course.sort_order)) + 1}
        existingCodes={courses.map(course => course.code)}
        onCreated={course => { setCourses(previous => [...previous, course]); setSelectedCourseId(course.id); setActiveTab('roadmap'); }}
        onClose={() => setShowCreateCourse(false)}
      />}
    </div>
  );
}
