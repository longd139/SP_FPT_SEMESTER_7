import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { formatDateVi, formatShortDateVi, getTodayHoChiMinh, getWeekDatesFrom } from '../lib/timezone';
import { DatePicker } from '../components/DatePicker';
import type { Course, ScheduleEvent } from '../types/database';

export function WeeklyPlanPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const today = getTodayHoChiMinh();
  const viewMode = searchParams.get('view') === 'today' ? 'today' : 'week';

  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<ScheduleEvent | null>(null);
  const [moveDate, setMoveDate] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  // Add event form
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<ScheduleEvent['event_type']>('self_study');
  const [newCourseId, setNewCourseId] = useState('');
  const [newDate, setNewDate] = useState(today);
  const [newStart, setNewStart] = useState('19:30');
  const [newEnd, setNewEnd] = useState('21:00');
  const [newTbd, setNewTbd] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();

  const loadData = useCallback(async () => {
    if (!user) return;
    const [{ data: ev }, { data: cs }] = await Promise.all([
      supabase
        .from('schedule_events')
        .select('*, courses(code, name)')
        .order('event_date', { ascending: true, nullsFirst: false })
        .order('start_time', { ascending: true }),
      supabase.from('courses').select('*').order('sort_order'),
    ]);
    setEvents((ev as ScheduleEvent[]) ?? []);
    setCourses((cs as Course[]) ?? []);
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const setView = (mode: 'week' | 'today') => {
    if (mode === 'today') {
      setSearchParams({ view: 'today' });
    } else {
      setSearchParams({});
    }
  };

  const openDetail = (ev: ScheduleEvent) => {
    setSelectedEvent(ev);
    setMoveDate(ev.event_date || today);
    dialogRef.current?.showModal();
  };

  const handleMoveSelfStudy = async () => {
    if (!selectedEvent || !moveDate) return;
    await supabase
      .from('schedule_events')
      .update({
        event_date: moveDate,
        is_date_tbd: false,
        status: 'moved',
        updated_at: new Date().toISOString(),
      })
      .eq('id', selectedEvent.id);
    dialogRef.current?.close();
    await loadData();
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newTitle.trim()) return;
    await supabase.from('schedule_events').insert({
      user_id: user.id,
      course_id: newCourseId || null,
      title: newTitle.trim(),
      event_type: newType,
      event_date: newTbd ? null : newDate,
      start_time: newTbd ? null : newStart,
      end_time: newTbd ? null : newEnd,
      is_date_tbd: newTbd,
      is_sample: false,
      status: 'planned',
    });
    setNewTitle('');
    setShowAdd(false);
    await loadData();
  };

  const weekDates = getWeekDatesFrom(today);
  const todayEvents = events.filter((e) => !e.is_date_tbd && e.event_date === today);
  const tbdExams = events.filter((e) => e.is_date_tbd || !e.event_date);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-light-outline-variant pb-5">
        <div className="flex flex-col gap-1">
          <p className="font-mono text-mono-sm text-light-on-surface-variant">
            {formatDateVi(today)} · Asia/Ho_Chi_Minh
          </p>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
            {viewMode === 'today' ? 'Lịch hôm nay' : 'Kế hoạch tuần'}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'week' ? (
            <button
              type="button"
              onClick={() => setView('today')}
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
            >
              Xem lịch hôm nay
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setView('week')}
              className="px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md"
            >
              ← Quay lại kế hoạch tuần
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="px-4 py-2 rounded bg-light-secondary text-light-on-secondary font-label text-label-md"
          >
            + Thêm lịch
          </button>
        </div>
      </header>

      {showAdd && (
        <form
          onSubmit={handleAddEvent}
          className="p-5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <label className="flex flex-col gap-1 md:col-span-2">
            <span className="font-label text-label-md">Tiêu đề</span>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Ví dụ: Tự học SDN302 MongoDB"
              className="rounded border border-light-outline-variant px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Loại</span>
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as ScheduleEvent['event_type'])}
              className="rounded border border-light-outline-variant px-3 py-2"
            >
              <option value="self_study">Tự học</option>
              <option value="class">Lịch lớp</option>
              <option value="deadline">Hạn nộp</option>
              <option value="exam_prep">Luyện đề</option>
              <option value="exam">Lịch thi</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Môn</span>
            <select
              value={newCourseId}
              onChange={(e) => setNewCourseId(e.target.value)}
              className="rounded border border-light-outline-variant px-3 py-2"
            >
              <option value="">Chung</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-md">Ngày</span>
            <DatePicker
              disabled={newTbd}
              value={newDate}
              onChange={setNewDate}
              ariaLabel="Chọn ngày sự kiện"
            />
          </div>
          <div className="flex items-center gap-2 pt-5">
            <input
              id="tbd-check"
              type="checkbox"
              checked={newTbd}
              onChange={(e) => setNewTbd(e.target.checked)}
            />
            <label htmlFor="tbd-check" className="font-body text-body-sm">
              Chưa công bố ngày thi
            </label>
          </div>
          {!newTbd && (
            <>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Bắt đầu</span>
                <input
                  type="time"
                  value={newStart}
                  onChange={(e) => setNewStart(e.target.value)}
                  className="rounded border border-light-outline-variant px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Kết thúc</span>
                <input
                  type="time"
                  value={newEnd}
                  onChange={(e) => setNewEnd(e.target.value)}
                  className="rounded border border-light-outline-variant px-3 py-2"
                />
              </label>
            </>
          )}
          <div className="md:col-span-3 flex justify-end gap-2">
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
              Lưu lịch
            </button>
          </div>
        </form>
      )}

      {viewMode === 'today' ? (
        /* Lịch hôm nay — 1 ngày duy nhất theo Asia/Ho_Chi_Minh */
        <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Timeline ngày {formatShortDateVi(today)}
            </h2>
            <span className="font-mono text-mono-sm text-light-on-surface-variant">
              {todayEvents.length} mục
            </span>
          </div>

          {todayEvents.length === 0 ? (
            <div className="p-8 rounded border border-dashed border-light-outline text-center flex flex-col items-center gap-3">
              <p className="font-body text-body-md text-light-on-surface-variant">
                Hôm nay ({formatShortDateVi(today)}) chưa có mục lịch nào.
              </p>
              <button
                type="button"
                onClick={() => setShowAdd(true)}
                className="px-4 py-2 rounded bg-light-secondary text-light-on-secondary font-label text-label-md"
              >
                Thêm buổi tự học hôm nay
              </button>
            </div>
          ) : (
            <ol className="relative border-l-2 border-light-primary/30 ml-3 pl-6 flex flex-col gap-4">
              {todayEvents.map((ev) => (
                <li key={ev.id} className="relative">
                  <span className="absolute -left-[31px] top-2 w-3 h-3 rounded-full bg-light-primary border-2 border-white" />
                  <button
                    type="button"
                    onClick={() => openDetail(ev)}
                    className="w-full text-left p-4 rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-mono-sm text-light-primary">
                        {ev.start_time || '--:--'} – {ev.end_time || '--:--'}
                      </span>
                      <span className="font-label text-label-md px-2 py-0.5 rounded bg-white border border-light-outline-variant">
                        {ev.courses?.code || 'Chung'} · {ev.event_type}
                      </span>
                    </div>
                    <h3 className="font-title text-title-md text-light-on-surface mt-1">{ev.title}</h3>
                    {ev.is_sample && (
                      <span className="inline-block mt-1 font-mono text-[11px] text-light-secondary">
                        Dữ liệu mẫu minh họa
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
      ) : (
        /* Kế hoạch tuần */
        <>
          <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
            {weekDates.map((d) => {
              const dayEvents = events.filter((e) => !e.is_date_tbd && e.event_date === d);
              const isToday = d === today;
              return (
                <section
                  key={d}
                  className={`rounded-lg border p-3 flex flex-col gap-2.5 min-h-[180px] ${
                    isToday
                      ? 'bg-light-primary-container/40 border-light-primary'
                      : 'bg-light-surface-container-lowest border-light-outline-variant'
                  }`}
                >
                  <header className="flex items-center justify-between border-b border-light-outline-variant pb-2">
                    <span className="font-mono text-mono-sm font-medium text-light-on-surface">
                      {formatShortDateVi(d)}
                    </span>
                    {isToday && (
                      <span className="px-1.5 py-0.5 rounded bg-light-primary text-light-on-primary font-label text-[11px]">
                        Hôm nay
                      </span>
                    )}
                  </header>
                  {dayEvents.length === 0 ? (
                    <span className="font-body text-body-sm text-light-on-surface-variant">Trống</span>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {dayEvents.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => openDetail(ev)}
                          className="text-left p-2.5 rounded border border-light-outline-variant bg-white hover:border-light-primary flex flex-col gap-1"
                        >
                          <span className="font-mono text-[11px] text-light-primary">
                            {ev.start_time || '--:--'}
                          </span>
                          <span className="font-label text-label-md text-light-on-surface line-clamp-2">
                            {ev.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          {/* Lịch thi cuối kỳ (có mốc Chưa công bố) */}
          <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-light-on-surface">Lịch thi cuối kỳ</h2>
            {tbdExams.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Chưa có mốc thi nào.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {tbdExams.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => openDetail(ex)}
                    className="text-left p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-mono text-mono-sm text-light-secondary">
                        {ex.courses?.code || 'FPT'}
                      </span>
                      <p className="font-title text-title-md text-light-on-surface">{ex.title}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-md shrink-0">
                      Chưa công bố
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Detail & Reschedule Dialog */}
      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-0 w-full max-w-md shadow-xl"
      >
        {selectedEvent && (
          <div className="p-6 flex flex-col gap-4">
            <header className="flex items-start justify-between gap-2 border-b border-light-outline-variant pb-3">
              <div>
                <span className="font-mono text-mono-sm text-light-secondary">
                  {selectedEvent.courses?.code || 'CHUNG'} · {selectedEvent.event_type}
                </span>
                <h1 id={dialogTitleId} className="font-headline text-headline-md text-light-on-surface">
                  {selectedEvent.title}
                </h1>
              </div>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="p-1.5 rounded border border-light-outline-variant"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </header>

            <div className="text-body-sm text-light-on-surface-variant flex flex-col gap-1">
              <p>
                <strong>Ngày:</strong>{' '}
                {selectedEvent.is_date_tbd || !selectedEvent.event_date
                  ? 'Chưa công bố'
                  : formatDateVi(selectedEvent.event_date)}
              </p>
              {selectedEvent.start_time && (
                <p>
                  <strong>Giờ:</strong> {selectedEvent.start_time} – {selectedEvent.end_time}
                </p>
              )}
              {selectedEvent.location && (
                <p>
                  <strong>Địa điểm:</strong> {selectedEvent.location}
                </p>
              )}
              {selectedEvent.description && <p>{selectedEvent.description}</p>}
            </div>

            {(selectedEvent.event_type === 'self_study' ||
              selectedEvent.event_type === 'exam_prep' ||
              selectedEvent.is_date_tbd) && (
              <div className="p-3.5 rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2">
                <span className="font-label text-label-md">Dời ngày / Cập nhật ngày</span>
                <div className="flex items-center gap-2">
                  <DatePicker
                    value={moveDate}
                    onChange={setMoveDate}
                    className="flex-1"
                    ariaLabel="Chọn ngày dời lịch"
                  />
                  <button
                    type="button"
                    onClick={handleMoveSelfStudy}
                    className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                  >
                    Cập nhật
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
