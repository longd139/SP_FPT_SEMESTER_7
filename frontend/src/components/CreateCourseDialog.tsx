import React, { useEffect, useId, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { Course } from '../types/database';

export function CreateCourseDialog({ sortOrder, existingCodes, onCreated, onClose }: {
  sortOrder: number;
  existingCodes: string[];
  onCreated: (course: Course) => void;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [credits, setCredits] = useState('3');
  const [lecturer, setLecturer] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingRef.current || !user) return;
    const normalizedCode = code.trim().toUpperCase();
    const creditCount = Number(credits);
    if (!/^[A-Z0-9][A-Z0-9._-]{0,31}$/.test(normalizedCode) || !name.trim()) {
      setError('Nhập tên môn và mã môn hợp lệ, ví dụ SDN302.');
      return;
    }
    if (!Number.isInteger(creditCount) || creditCount < 1 || creditCount > 30) {
      setError('Số tín chỉ phải là số nguyên từ 1 đến 30.');
      return;
    }
    if (existingCodes.some(existing => existing.toUpperCase() === normalizedCode)) {
      setError('Mã môn này đã có trong danh sách của bạn. Vui lòng dùng mã khác.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const { data, error: insertError } = await supabase.from('courses').insert({
        user_id: user.id,
        code: normalizedCode,
        name: name.trim(),
        credits: creditCount,
        lecturer: lecturer.trim() || null,
        sort_order: sortOrder,
      }).select('*').single();
      if (insertError) {
        setError(insertError.code === '23505'
          ? 'Mã môn này đã có trong danh sách của bạn. Vui lòng dùng mã khác.'
          : 'Không thể tạo môn học. Vui lòng thử lại.');
        return;
      }
      onCreated(data as Course);
      onClose();
    } catch {
      setError('Không thể kết nối để tạo môn học. Vui lòng thử lại.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const fieldClass = 'w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary';

  return (
    <dialog ref={dialog} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}
      className="w-[calc(100%_-_2rem)] max-w-md rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-6 text-light-on-surface shadow-xl backdrop:bg-black/30">
      <form onSubmit={submit} className="flex flex-col gap-5">
        <h2 id={titleId} className="font-headline text-headline-md">Thêm môn học</h2>
        {error && <p role="alert" className="rounded bg-light-error-container p-3 text-light-on-error-container font-body text-body-sm">{error}</p>}
        <fieldset disabled={saving} className="flex flex-col gap-4 disabled:opacity-60">
          <label className="flex flex-col gap-1.5 font-label text-label-md">
            Mã môn
            <input autoFocus required maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9._-]*" title="Mã môn gồm chữ, số, dấu chấm, gạch ngang hoặc gạch dưới." placeholder="VD: SDN302" value={code} onChange={e => setCode(e.target.value)} className={fieldClass} />
          </label>
          <label className="flex flex-col gap-1.5 font-label text-label-md">
            Tên môn học
            <input required maxLength={200} placeholder="VD: Phát triển server-side với Node.js" value={name} onChange={e => setName(e.target.value)} className={fieldClass} />
          </label>
          <label className="flex flex-col gap-1.5 font-label text-label-md">
            Số tín chỉ
            <input type="number" required min={1} max={30} step={1} value={credits} onChange={e => setCredits(e.target.value)} className={fieldClass} />
          </label>
          <label className="flex flex-col gap-1.5 font-label text-label-md">
            Giảng viên (không bắt buộc)
            <input maxLength={120} value={lecturer} onChange={e => setLecturer(e.target.value)} className={fieldClass} />
          </label>
        </fieldset>
        <div className="flex justify-end gap-2">
          <button type="button" disabled={saving} onClick={onClose} className="rounded border border-light-outline-variant px-4 py-2 font-label text-label-md disabled:opacity-60">Hủy</button>
          <button type="submit" disabled={saving || !user} className="rounded bg-light-primary px-4 py-2 font-label text-label-md text-light-on-primary disabled:opacity-60">{saving ? 'Đang tạo...' : 'Tạo môn học'}</button>
        </div>
      </form>
    </dialog>
  );
}
