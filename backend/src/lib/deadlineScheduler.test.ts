import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PLANNING_PREFS,
  computeFreeSlots,
  detectScheduleConflicts,
  parseHoChiMinhDateTimeMs,
  scheduleTasksIntoSlots,
  type BusyScheduleEvent,
  type SchedulableTask,
} from './deadlineScheduler.js';

describe('deadlineScheduler', () => {
  it('loại trừ lịch bận, khoảng đệm và không xếp phiên trong quá khứ', () => {
    const nowMs = parseHoChiMinhDateTimeMs('2026-12-19', '10:00');
    const dueAtMs = parseHoChiMinhDateTimeMs('2026-12-19', '23:59');
    const busy: BusyScheduleEvent[] = [
      {
        id: 'b1',
        title: 'Lịch lớp',
        event_type: 'class',
        event_date: '2026-12-19',
        start_time: '14:00',
        end_time: '16:00',
        is_date_tbd: false,
        status: 'planned',
      },
    ];

    const slots = computeFreeSlots(nowMs, dueAtMs, DEFAULT_PLANNING_PREFS, busy);
    // 08:30-10:00 bị loại vì trong quá khứ; 14:00-16:00 bị trừ; 21:59-22:30 nằm trong buffer 120p
    expect(slots.length).toBeGreaterThan(0);
    for (const s of slots) {
      expect(s.startMs).toBeGreaterThanOrEqual(nowMs);
      expect(s.endMs).toBeLessThanOrEqual(dueAtMs - DEFAULT_PLANNING_PREFS.bufferMinutes * 60_000);
    }
  });

  it('xếp công việc theo phụ thuộc, chia nhiều phiên và giữ cố định phiên đã khóa', () => {
    const nowMs = parseHoChiMinhDateTimeMs('2026-12-19', '08:00');
    const dueAtMs = parseHoChiMinhDateTimeMs('2026-12-21', '23:59');
    const tasks: SchedulableTask[] = [
      {
        clientId: 't1',
        phaseClientId: 'p1',
        taskOrder: 1,
        title: 'Thiết kế DB',
        goal: '',
        expectedOutput: '',
        completionCriteria: '',
        estimatedMinutes: 120,
        dependsOnClientIds: [],
      },
      {
        clientId: 't2',
        phaseClientId: 'p1',
        taskOrder: 2,
        title: 'Code API',
        goal: '',
        expectedOutput: '',
        completionCriteria: '',
        estimatedMinutes: 60,
        dependsOnClientIds: ['t1'],
      },
    ];

    const locked = [
      {
        clientSessionKey: 't1-p1',
        taskClientId: 't1',
        title: 'Thiết kế DB (Phần 1)',
        eventDate: '2026-12-19',
        startTime: '08:30',
        endTime: '09:30',
        locked: true,
      },
    ];

    const result = scheduleTasksIntoSlots(
      tasks,
      nowMs,
      dueAtMs,
      DEFAULT_PLANNING_PREFS,
      [],
      locked
    );

    expect(result.shortfallMinutes).toBe(0);
    expect(result.conflicts).toHaveLength(0);
    const t1Sessions = result.sessions.filter((s) => s.taskClientId === 't1');
    const t2Sessions = result.sessions.filter((s) => s.taskClientId === 't2');
    expect(t1Sessions.length).toBe(2);
    expect(t2Sessions.length).toBeGreaterThanOrEqual(1);

    const lastT1End = parseHoChiMinhDateTimeMs(t1Sessions[1].eventDate, t1Sessions[1].endTime);
    const firstT2Start = parseHoChiMinhDateTimeMs(t2Sessions[0].eventDate, t2Sessions[0].startTime);
    expect(firstT2Start).toBeGreaterThanOrEqual(lastT1End);
  });

  it('báo thiếu thời gian khi lịch trống không đủ và phát hiện xung đột khi lịch thay đổi', () => {
    const nowMs = parseHoChiMinhDateTimeMs('2026-12-19', '20:00');
    const dueAtMs = parseHoChiMinhDateTimeMs('2026-12-19', '23:59');
    const tasks: SchedulableTask[] = [
      {
        clientId: 't1',
        phaseClientId: 'p1',
        taskOrder: 1,
        title: 'Bài tập lớn',
        goal: '',
        expectedOutput: '',
        completionCriteria: '',
        estimatedMinutes: 300,
        dependsOnClientIds: [],
      },
    ];

    const result = scheduleTasksIntoSlots(tasks, nowMs, dueAtMs, DEFAULT_PLANNING_PREFS, []);
    expect(result.shortfallMinutes).toBeGreaterThan(0);
    expect(result.unscheduledTaskClientIds).toContain('t1');

    // Kiểm tra phát hiện xung đột mới
    const conflicts = detectScheduleConflicts(
      [
        {
          clientSessionKey: 's1',
          taskClientId: 't1',
          title: 'Phiên bị trùng',
          eventDate: '2026-12-19',
          startTime: '20:30',
          endTime: '21:30',
        },
      ],
      tasks,
      [
        {
          id: 'new-busy',
          title: 'Họp nhóm đột xuất',
          event_type: 'class',
          event_date: '2026-12-19',
          start_time: '21:00',
          end_time: '22:00',
          is_date_tbd: false,
          status: 'planned',
        },
      ],
      nowMs,
      dueAtMs
    );
    expect(conflicts.length).toBeGreaterThan(0);
  });
});
