import { APP_TIMEZONE } from './timezone.js';

export interface TimeWindow {
  start: string; // HH:mm
  end: string; // HH:mm
}

export interface PlanningPreferences {
  allowedDays: number[]; // 0=CN..6=Thứ 7
  timeWindows: TimeWindow[];
  dailyLimitMinutes: number;
  sessionMinutes: number;
  breakMinutes: number;
  bufferMinutes: number;
}

export const DEFAULT_PLANNING_PREFS: PlanningPreferences = {
  allowedDays: [1, 2, 3, 4, 5, 6, 0],
  timeWindows: [
    { start: '08:30', end: '11:30' },
    { start: '14:00', end: '17:30' },
    { start: '19:30', end: '22:30' },
  ],
  dailyLimitMinutes: 180,
  sessionMinutes: 60,
  breakMinutes: 15,
  bufferMinutes: 120,
};

export interface BusyScheduleEvent {
  id: string;
  title?: string;
  event_type: string;
  event_date: string | null;
  start_time: string | null;
  end_time: string | null;
  is_date_tbd: boolean;
  status: string;
}

export interface SchedulableTask {
  clientId: string;
  phaseClientId: string;
  taskOrder: number;
  title: string;
  goal: string;
  expectedOutput: string;
  completionCriteria: string;
  estimatedMinutes: number;
  dependsOnClientIds: string[];
}

export interface ScheduledSessionDraft {
  clientSessionKey: string;
  taskClientId: string;
  title: string;
  eventDate: string; // YYYY-MM-DD in Asia/Ho_Chi_Minh
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  locked?: boolean;
}

export interface IntervalMs {
  startMs: number;
  endMs: number;
  label?: string;
}

export interface ConflictReport {
  clientSessionKey: string;
  reason: string;
}

export interface SchedulePlanResult {
  sessions: ScheduledSessionDraft[];
  totalRequiredMinutes: number;
  totalAvailableMinutes: number;
  shortfallMinutes: number;
  unscheduledTaskClientIds: string[];
  warnings: string[];
  conflicts: ConflictReport[];
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

export function toHoChiMinhDateStr(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

export function toHoChiMinhTimeStr(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const h = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
}

export function getHoChiMinhWeekday(dateIso: string): number {
  const [y, m, d] = dateIso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

export function addDaysIso(dateIso: string, delta: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta, 12, 0, 0)).toISOString().slice(0, 10);
}

export function parseHoChiMinhDateTimeMs(dateIso: string, timeHm: string): number {
  return Date.parse(`${dateIso}T${timeHm}:00+07:00`);
}

export function extractBusyIntervals(events: BusyScheduleEvent[]): IntervalMs[] {
  const intervals: IntervalMs[] = [];
  for (const ev of events) {
    if (ev.is_date_tbd || !ev.event_date) continue;
    if (ev.status === 'cancelled') continue;

    if (ev.start_time) {
      const startMs = parseHoChiMinhDateTimeMs(ev.event_date, ev.start_time);
      const endMs =
        ev.end_time && ev.end_time > ev.start_time
          ? parseHoChiMinhDateTimeMs(ev.event_date, ev.end_time)
          : startMs + 30 * MINUTE_MS;
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
        intervals.push({ startMs, endMs, label: ev.title });
      }
    } else if (ev.event_type !== 'deadline') {
      // Sự kiện cả ngày (không phải hạn chót) chặn cả ngày đó
      const startMs = parseHoChiMinhDateTimeMs(ev.event_date, '00:00');
      const endMs = startMs + DAY_MS;
      intervals.push({ startMs, endMs, label: ev.title });
    }
  }
  return intervals.sort((a, b) => a.startMs - b.startMs);
}

function subtractIntervals(windowStart: number, windowEnd: number, busy: IntervalMs[]): IntervalMs[] {
  let free: IntervalMs[] = [{ startMs: windowStart, endMs: windowEnd }];
  for (const b of busy) {
    const next: IntervalMs[] = [];
    for (const slot of free) {
      if (b.endMs <= slot.startMs || b.startMs >= slot.endMs) {
        next.push(slot);
      } else {
        if (b.startMs > slot.startMs) {
          next.push({ startMs: slot.startMs, endMs: b.startMs });
        }
        if (b.endMs < slot.endMs) {
          next.push({ startMs: b.endMs, endMs: slot.endMs });
        }
      }
    }
    free = next;
  }
  return free.filter((s) => s.endMs - s.startMs >= 15 * MINUTE_MS);
}

export function computeFreeSlots(
  nowMs: number,
  dueAtMs: number,
  prefs: PlanningPreferences,
  busyEvents: BusyScheduleEvent[],
  extraBusy: IntervalMs[] = []
): IntervalMs[] {
  const cutoffMs = Math.max(nowMs, dueAtMs - prefs.bufferMinutes * MINUTE_MS);
  if (cutoffMs <= nowMs) return [];

  const startDate = toHoChiMinhDateStr(nowMs);
  const endDate = toHoChiMinhDateStr(cutoffMs);
  const allBusy = [...extractBusyIntervals(busyEvents), ...extraBusy].sort(
    (a, b) => a.startMs - b.startMs
  );

  const slots: IntervalMs[] = [];
  let cursorDate = startDate;
  let guard = 0;

  while (cursorDate <= endDate && guard < 180) {
    guard += 1;
    const weekday = getHoChiMinhWeekday(cursorDate);
    if (prefs.allowedDays.includes(weekday)) {
      for (const win of prefs.timeWindows) {
        if (!win.start || !win.end || win.end <= win.start) continue;
        const winStart = Math.max(nowMs, parseHoChiMinhDateTimeMs(cursorDate, win.start));
        const winEnd = Math.min(cutoffMs, parseHoChiMinhDateTimeMs(cursorDate, win.end));
        if (winEnd - winStart < 15 * MINUTE_MS) continue;
        slots.push(...subtractIntervals(winStart, winEnd, allBusy));
      }
    }
    cursorDate = addDaysIso(cursorDate, 1);
  }

  return slots.sort((a, b) => a.startMs - b.startMs);
}

export function topoSortTasks(tasks: SchedulableTask[]): SchedulableTask[] {
  const byId = new Map(tasks.map((t) => [t.clientId, t]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: SchedulableTask[] = [];

  const visit = (t: SchedulableTask) => {
    if (visited.has(t.clientId)) return;
    if (visiting.has(t.clientId)) return; // Bảo vệ vòng lặp phụ thuộc
    visiting.add(t.clientId);
    for (const depId of t.dependsOnClientIds) {
      const dep = byId.get(depId);
      if (dep) visit(dep);
    }
    visiting.delete(t.clientId);
    visited.add(t.clientId);
    ordered.push(t);
  };

  const sortedByOrder = [...tasks].sort((a, b) => a.taskOrder - b.taskOrder);
  for (const t of sortedByOrder) visit(t);
  return ordered;
}

export function detectScheduleConflicts(
  sessions: ScheduledSessionDraft[],
  tasks: SchedulableTask[],
  busyEvents: BusyScheduleEvent[],
  nowMs: number,
  dueAtMs: number
): ConflictReport[] {
  const conflicts: ConflictReport[] = [];
  const busy = extractBusyIntervals(busyEvents);
  const taskById = new Map(tasks.map((t) => [t.clientId, t]));
  const taskBounds = new Map<string, { minStart: number; maxEnd: number; totalMin: number }>();

  const sessionIntervals = sessions.map((s) => ({
    session: s,
    startMs: parseHoChiMinhDateTimeMs(s.eventDate, s.startTime),
    endMs: parseHoChiMinhDateTimeMs(s.eventDate, s.endTime),
  }));

  for (let i = 0; i < sessionIntervals.length; i++) {
    const cur = sessionIntervals[i];
    if (!Number.isFinite(cur.startMs) || !Number.isFinite(cur.endMs) || cur.endMs <= cur.startMs) {
      conflicts.push({ clientSessionKey: cur.session.clientSessionKey, reason: 'Giờ phiên không hợp lệ.' });
      continue;
    }
    if (cur.startMs < nowMs) {
      conflicts.push({ clientSessionKey: cur.session.clientSessionKey, reason: 'Phiên nằm trong quá khứ.' });
    }
    if (cur.endMs > dueAtMs) {
      conflicts.push({ clientSessionKey: cur.session.clientSessionKey, reason: 'Phiên vượt quá hạn nộp.' });
    }
    for (const b of busy) {
      if (cur.startMs < b.endMs && cur.endMs > b.startMs) {
        conflicts.push({
          clientSessionKey: cur.session.clientSessionKey,
          reason: `Trùng với lịch đã có${b.label ? `: ${b.label}` : ''}.`,
        });
        break;
      }
    }
    for (let j = i + 1; j < sessionIntervals.length; j++) {
      const other = sessionIntervals[j];
      if (cur.startMs < other.endMs && cur.endMs > other.startMs) {
        conflicts.push({
          clientSessionKey: cur.session.clientSessionKey,
          reason: `Trùng giờ với phiên "${other.session.title}".`,
        });
      }
    }

    const prev = taskBounds.get(cur.session.taskClientId);
    const durMin = Math.round((cur.endMs - cur.startMs) / MINUTE_MS);
    if (!prev) {
      taskBounds.set(cur.session.taskClientId, { minStart: cur.startMs, maxEnd: cur.endMs, totalMin: durMin });
    } else {
      prev.minStart = Math.min(prev.minStart, cur.startMs);
      prev.maxEnd = Math.max(prev.maxEnd, cur.endMs);
      prev.totalMin += durMin;
    }
  }

  for (const [taskId, bounds] of taskBounds.entries()) {
    const task = taskById.get(taskId);
    if (!task) continue;
    for (const depId of task.dependsOnClientIds) {
      const depBounds = taskBounds.get(depId);
      if (depBounds && bounds.minStart < depBounds.maxEnd) {
        conflicts.push({
          clientSessionKey: taskId,
          reason: `Công việc "${task.title}" bắt đầu trước khi công việc phụ thuộc hoàn thành.`,
        });
      }
    }
  }

  return conflicts;
}

export function scheduleTasksIntoSlots(
  tasks: SchedulableTask[],
  nowMs: number,
  dueAtMs: number,
  prefs: PlanningPreferences,
  busyEvents: BusyScheduleEvent[],
  lockedSessions: ScheduledSessionDraft[] = []
): SchedulePlanResult {
  const orderedTasks = topoSortTasks(tasks);
  const warnings: string[] = [];

  const lockedIntervals: IntervalMs[] = lockedSessions.map((s) => ({
    startMs: parseHoChiMinhDateTimeMs(s.eventDate, s.startTime),
    endMs: parseHoChiMinhDateTimeMs(s.eventDate, s.endTime),
  }));

  const freeSlots = computeFreeSlots(nowMs, dueAtMs, prefs, busyEvents, lockedIntervals);
  const totalAvailableMinutes = freeSlots.reduce(
    (sum, s) => sum + Math.floor((s.endMs - s.startMs) / MINUTE_MS),
    0
  );

  const dayUsedMinutes = new Map<string, number>();
  const lockedMinutesByTask = new Map<string, number>();
  const taskEndMsMap = new Map<string, number>();

  for (const s of lockedSessions) {
    const startMs = parseHoChiMinhDateTimeMs(s.eventDate, s.startTime);
    const endMs = parseHoChiMinhDateTimeMs(s.eventDate, s.endTime);
    const mins = Math.max(0, Math.round((endMs - startMs) / MINUTE_MS));
    dayUsedMinutes.set(s.eventDate, (dayUsedMinutes.get(s.eventDate) ?? 0) + mins);
    lockedMinutesByTask.set(s.taskClientId, (lockedMinutesByTask.get(s.taskClientId) ?? 0) + mins);
    taskEndMsMap.set(s.taskClientId, Math.max(taskEndMsMap.get(s.taskClientId) ?? 0, endMs));
  }

  const mutableSlots = freeSlots.map((s) => ({ ...s }));
  const generatedSessions: ScheduledSessionDraft[] = [...lockedSessions];
  const unscheduledTaskClientIds: string[] = [];

  let totalRequiredMinutes = 0;

  for (const task of orderedTasks) {
    const alreadyLocked = lockedMinutesByTask.get(task.clientId) ?? 0;
    let remaining = Math.max(0, task.estimatedMinutes - alreadyLocked);
    totalRequiredMinutes += remaining;

    let earliestStartMs = nowMs;
    for (const depId of task.dependsOnClientIds) {
      const depEnd = taskEndMsMap.get(depId);
      if (depEnd) {
        earliestStartMs = Math.max(earliestStartMs, depEnd + prefs.breakMinutes * MINUTE_MS);
      }
    }

    let partIdx = lockedSessions.filter((s) => s.taskClientId === task.clientId).length + 1;

    while (remaining > 0) {
      let placed = false;

      for (let i = 0; i < mutableSlots.length; i++) {
        const slot = mutableSlots[i];
        const candidateStart = Math.max(slot.startMs, earliestStartMs);
        if (slot.endMs - candidateStart < Math.min(20, remaining) * MINUTE_MS) continue;

        const dateStr = toHoChiMinhDateStr(candidateStart);
        const usedToday = dayUsedMinutes.get(dateStr) ?? 0;
        const dailyLeft = prefs.dailyLimitMinutes - usedToday;
        if (dailyLeft < Math.min(20, remaining)) continue;

        const maxPossible = Math.floor((slot.endMs - candidateStart) / MINUTE_MS);
        const chunkMinutes = Math.min(remaining, prefs.sessionMinutes, dailyLeft, maxPossible);
        if (chunkMinutes < Math.min(20, remaining)) continue;

        const sessionStartMs = candidateStart;
        const sessionEndMs = sessionStartMs + chunkMinutes * MINUTE_MS;

        generatedSessions.push({
          clientSessionKey: `${task.clientId}-p${partIdx}`,
          taskClientId: task.clientId,
          title: remaining > chunkMinutes || partIdx > 1 ? `${task.title} (Phần ${partIdx})` : task.title,
          eventDate: dateStr,
          startTime: toHoChiMinhTimeStr(sessionStartMs),
          endTime: toHoChiMinhTimeStr(sessionEndMs),
          locked: false,
        });

        partIdx += 1;
        remaining -= chunkMinutes;
        dayUsedMinutes.set(dateStr, usedToday + chunkMinutes);
        taskEndMsMap.set(task.clientId, Math.max(taskEndMsMap.get(task.clientId) ?? 0, sessionEndMs));
        earliestStartMs = sessionEndMs + prefs.breakMinutes * MINUTE_MS;

        // Cập nhật slot còn lại (chừa khoảng nghỉ)
        const nextSlotStart = sessionEndMs + prefs.breakMinutes * MINUTE_MS;
        if (nextSlotStart >= slot.endMs) {
          mutableSlots.splice(i, 1);
        } else {
          mutableSlots[i] = { startMs: nextSlotStart, endMs: slot.endMs };
        }
        placed = true;
        break;
      }

      if (!placed) {
        unscheduledTaskClientIds.push(task.clientId);
        break;
      }
    }
  }

  const scheduledNewMinutes = generatedSessions
    .filter((s) => !s.locked)
    .reduce((sum, s) => {
      const st = parseHoChiMinhDateTimeMs(s.eventDate, s.startTime);
      const en = parseHoChiMinhDateTimeMs(s.eventDate, s.endTime);
      return sum + Math.round((en - st) / MINUTE_MS);
    }, 0);

  const shortfallMinutes = Math.max(0, totalRequiredMinutes - scheduledNewMinutes);
  if (shortfallMinutes > 0) {
    warnings.push(
      `Không đủ thời gian trống trước hạn chót (còn thiếu ${shortfallMinutes} phút, ${unscheduledTaskClientIds.length} công việc chưa xếp đủ).`
    );
  }

  const conflicts = detectScheduleConflicts(generatedSessions, orderedTasks, busyEvents, nowMs, dueAtMs);
  return {
    sessions: generatedSessions.sort((a, b) =>
      `${a.eventDate}T${a.startTime}`.localeCompare(`${b.eventDate}T${b.startTime}`)
    ),
    totalRequiredMinutes,
    totalAvailableMinutes,
    shortfallMinutes,
    unscheduledTaskClientIds,
    warnings,
    conflicts,
  };
}
