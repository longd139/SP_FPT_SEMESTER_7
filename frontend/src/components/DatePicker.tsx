import React, { useEffect, useRef, useState } from 'react';
import { getTodayHoChiMinh } from '../lib/timezone';

interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function toIsoDate(year: number, month: number, day: number): string {
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function formatDisplayDate(iso: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return 'Chọn ngày';
  return `${String(parsed.day).padStart(2, '0')}/${String(parsed.month).padStart(2, '0')}/${parsed.year}`;
}

export function DatePicker({
  value,
  onChange,
  disabled = false,
  className = '',
  ariaLabel = 'Chọn ngày',
}: DatePickerProps) {
  const todayIso = getTodayHoChiMinh();
  const initialRef = parseIsoDate(value) ?? parseIsoDate(todayIso) ?? { year: 2026, month: 1, day: 1 };

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialRef.year);
  const [viewMonth, setViewMonth] = useState(initialRef.month);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parsed = parseIsoDate(value);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Tính lưới 42 ngày (bắt đầu từ Thứ 2)
  const firstDayOfMonth = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
  const startOffset = (firstDayOfMonth + 6) % 7; // Monday = 0 ... Sunday = 6
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(viewYear, viewMonth - 1, 0)).getUTCDate();

  const cells: { year: number; month: number; day: number; inCurrentMonth: boolean }[] = [];
  for (let i = startOffset - 1; i >= 0; i--) {
    const pm = viewMonth === 1 ? 12 : viewMonth - 1;
    const py = viewMonth === 1 ? viewYear - 1 : viewYear;
    cells.push({ year: py, month: pm, day: prevMonthDays - i, inCurrentMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ year: viewYear, month: viewMonth, day: d, inCurrentMonth: true });
  }
  const remaining = 42 - cells.length;
  for (let d = 1; d <= remaining; d++) {
    const nm = viewMonth === 12 ? 1 : viewMonth + 1;
    const ny = viewMonth === 12 ? viewYear + 1 : viewYear;
    cells.push({ year: ny, month: nm, day: d, inCurrentMonth: false });
  }

  const handleSelectDate = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => !disabled && setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 rounded border border-light-outline-variant bg-white px-3 py-2 text-left text-[14px] leading-[20px] text-light-on-surface transition-colors hover:border-light-outline focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span className={value ? 'text-light-on-surface' : 'text-light-outline'}>
          {formatDisplayDate(value)}
        </span>
        <span
          className="material-symbols-outlined text-[18px] text-light-on-surface-variant shrink-0"
          aria-hidden="true"
        >
          calendar_today
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Lịch chọn ngày"
          className="absolute left-0 top-full mt-1.5 z-50 w-[296px] rounded-md border border-light-outline-variant bg-white p-3.5 shadow-[0_10px_24px_-6px_rgba(20,38,66,0.16),0_2px_6px_-1px_rgba(20,38,66,0.06)]"
        >
          {/* Header tháng / năm */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="font-title text-title-md text-light-on-surface">
              Tháng {viewMonth}, {viewYear}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Tháng trước"
                onClick={handlePrevMonth}
                className="p-1 rounded hover:bg-light-surface-container-low text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  chevron_left
                </span>
              </button>
              <button
                type="button"
                aria-label="Tháng sau"
                onClick={handleNextMonth}
                className="p-1 rounded hover:bg-light-surface-container-low text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>
          </div>

          {/* Tên thứ */}
          <div className="grid grid-cols-7 gap-1 mb-1.5">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="text-center font-mono text-mono-sm text-light-on-surface-variant py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Lưới ngày */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const iso = toIsoDate(cell.year, cell.month, cell.day);
              const isSelected = iso === value;
              const isToday = iso === todayIso;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => handleSelectDate(iso)}
                  aria-pressed={isSelected}
                  className={`h-8 w-full rounded text-body-sm font-mono transition-colors flex items-center justify-center ${
                    isSelected
                      ? 'bg-light-secondary text-light-on-secondary font-semibold'
                      : isToday
                      ? 'bg-light-secondary-container text-light-on-secondary-container font-medium ring-1 ring-light-secondary/40'
                      : cell.inCurrentMonth
                      ? 'text-light-on-surface hover:bg-light-surface-container-low'
                      : 'text-light-outline hover:bg-light-surface-container-low/60'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Footer */}
          <div className="mt-3 pt-2.5 border-t border-light-outline-variant flex items-center justify-between">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-2.5 py-1 rounded font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => handleSelectDate(todayIso)}
              className="px-2.5 py-1 rounded font-label text-label-md text-light-secondary hover:bg-light-secondary-container"
            >
              Hôm nay
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
