import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { extractTextFromRichContent, RichTextViewer } from '../components/RichTextEditor';
import type { StudyNote } from '../types/database';

export function NotesJournalPage() {
  const { user } = useAuth();
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [filterType, setFilterType] = useState<'all' | 'session' | 'discovery' | 'free' | 'unassigned'>('all');

  const loadNotes = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('notes')
      .select('*, courses(code, name)')
      .order('note_date', { ascending: false })
      .order('created_at', { ascending: false });
    setNotes((data as StudyNote[]) ?? []);
  }, [user]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  const filtered = notes.filter((n) => {
    if (filterType === 'session') return n.note_type === 'session';
    if (filterType === 'discovery') return n.note_type === 'discovery';
    if (filterType === 'free') return n.note_type === 'free';
    if (filterType === 'unassigned') return !n.course_id;
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-light-outline-variant pb-5">
        <div>
          <p className="font-mono text-mono-sm text-light-on-surface-variant">
            Buổi học, Khám phá & Tự do (kể cả ghi chú chưa gắn môn)
          </p>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
            Nhật ký học
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/ghi-chu/moi?type=session"
            className="px-4 py-2 rounded bg-light-secondary text-light-on-secondary font-label text-label-md"
          >
            + Ghi chú Buổi học
          </Link>
          <Link
            to="/ghi-chu/moi?type=discovery"
            className="px-4 py-2 rounded border border-light-outline-variant bg-white text-light-primary font-label text-label-md"
          >
            + Ghi chú Khám phá
          </Link>
          <Link
            to="/ghi-chu/moi?type=free"
            className="px-4 py-2 rounded border border-light-outline-variant bg-white text-light-primary font-label text-label-md"
          >
            + Ghi chú Tự do
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', 'Tất cả'],
            ['session', 'Buổi học'],
            ['discovery', 'Khám phá'],
            ['free', 'Tự do'],
            ['unassigned', 'Chưa gắn môn'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilterType(k)}
            className={`px-3.5 py-1.5 rounded font-label text-label-md border ${
              filterType === k
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'bg-white border-light-outline-variant text-light-on-surface-variant'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-lg border border-dashed border-light-outline text-center text-light-on-surface-variant">
          Chưa có ghi chú nào trong bộ lọc này.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((n) => {
            const freePreview = n.note_type === 'free' ? extractTextFromRichContent(n.content) : '';
            const typeLabel =
              n.note_type === 'session' ? 'Buổi học' : n.note_type === 'discovery' ? 'Khám phá' : 'Tự do';
            return (
            <article
              key={n.id}
              className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-mono-sm text-light-secondary">
                  {n.courses?.code || 'Chung (Chưa gắn môn)'} · {typeLabel}
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">{n.note_date}</span>
              </div>
              <h2 className="font-title text-title-md text-light-on-surface">
                {n.title || n.learned || n.accomplished || freePreview || 'Ghi chú học tập'}
              </h2>
              {n.note_type === 'session' ? (
                <div className="text-body-sm text-light-on-surface-variant flex flex-col gap-1">
                  {n.accomplished && (
                    <p>
                      <strong>Đã làm:</strong> {n.accomplished}
                    </p>
                  )}
                  {n.blockers && (
                    <p>
                      <strong>Còn vướng:</strong> {n.blockers}
                    </p>
                  )}
                  {n.next_step && (
                    <p>
                      <strong>Bước tiếp theo:</strong> {n.next_step}
                    </p>
                  )}
                </div>
              ) : n.note_type === 'discovery' ? (
                <div className="text-body-sm text-light-on-surface-variant flex flex-col gap-1">
                  {n.why_good && (
                    <p>
                      <strong>Hay ở đâu:</strong> {n.why_good}
                    </p>
                  )}
                  {n.how_to_apply && (
                    <p>
                      <strong>Áp dụng:</strong> {n.how_to_apply}
                    </p>
                  )}
                </div>
              ) : (
                n.content && (
                  <div className="max-h-40 overflow-hidden">
                    <RichTextViewer value={n.content} />
                  </div>
                )
              )}
              <div className="pt-2 border-t border-light-outline-variant flex justify-end">
                <Link
                  to={`/ghi-chu/${n.id}`}
                  className="font-label text-label-md text-light-primary hover:underline"
                >
                  Xem / Sửa chi tiết
                </Link>
              </div>
            </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
