import { describe, it, expect } from 'vitest';
import { calculateCourseGrades, type GradeItemInput } from './gradeCalculator.js';

describe('calculateCourseGrades', () => {
  it('distinguishes score 0 from null (ungraded)', () => {
    const items: GradeItemInput[] = [
      { id: '1', name: 'Assignment', weight: 20, actual_score: 0, simulated_score: null, min_required: null, exam_group: null },
      { id: '2', name: 'Progress Test', weight: 15, actual_score: null, simulated_score: null, min_required: null, exam_group: null },
      { id: '3', name: 'Project', weight: 15, actual_score: null, simulated_score: null, min_required: null, exam_group: null },
      { id: '4', name: 'PE', weight: 25, actual_score: null, simulated_score: null, min_required: 4.0, exam_group: null },
      { id: '5', name: 'TE', weight: 25, actual_score: null, simulated_score: null, min_required: 4.0, exam_group: null },
    ];

    const res = calculateCourseGrades(items, 5.0, 4.0);
    expect(res.actualEarned).toBe(0);
    expect(res.actualCompletedWeight).toBe(20);
    expect(res.remainingWeight).toBe(80);
    expect(res.neededTotalToPass).toBe(5.0);
    expect(res.requiredAvgOnRemaining).toBe(6.25);
    expect(res.canPass).toBe(true);
  });

  it('handles SDN302 what-if scenario PE = 4.0 with 3 actual scores', () => {
    const items: GradeItemInput[] = [
      { id: '1', name: 'Assignment', weight: 20, actual_score: 8.0, simulated_score: null, min_required: null, exam_group: null },
      { id: '2', name: 'Progress Test', weight: 15, actual_score: 7.0, simulated_score: null, min_required: null, exam_group: null },
      { id: '3', name: 'Project', weight: 15, actual_score: 8.0, simulated_score: null, min_required: null, exam_group: null },
      { id: '4', name: 'PE', weight: 25, actual_score: null, simulated_score: 4.0, min_required: 4.0, exam_group: null },
      { id: '5', name: 'TE', weight: 25, actual_score: null, simulated_score: null, min_required: 4.0, exam_group: null },
    ];

    const res = calculateCourseGrades(items, 5.0, 4.0);
    // actual: 8*0.2 + 7*0.15 + 8*0.15 = 1.6 + 1.05 + 1.2 = 3.85
    expect(res.actualEarned).toBe(3.85);
    // effective with PE=4.0: 3.85 + 4*0.25 = 4.85
    expect(res.effectiveTotal).toBe(4.85);
    expect(res.remainingWeight).toBe(25);
    // needed to pass 5.0 is 0.15 / 0.25 = 0.60 (though TE also needs >= 4.0)
    expect(res.requiredAvgOnRemaining).toBe(0.6);
    expect(res.canPass).toBe(true);
  });

  it('flags impossible scenario when required average > 10 or component < min_required', () => {
    const items: GradeItemInput[] = [
      { id: '1', name: 'PE', weight: 50, actual_score: 3.5, simulated_score: null, min_required: 4.0, exam_group: null },
      { id: '2', name: 'TE', weight: 50, actual_score: null, simulated_score: null, min_required: 4.0, exam_group: null },
    ];

    const res = calculateCourseGrades(items, 5.0, 4.0);
    expect(res.canPass).toBe(false);
    expect(res.isImpossibleInScale).toBe(true);
    expect(res.blockingReasons.length).toBeGreaterThan(0);
  });

  it('computes SWD392 final exam 60% group (PE 20% + TE 40% >= 4.0)', () => {
    const items: GradeItemInput[] = [
      { id: '1', name: 'Project', weight: 25, actual_score: 9.0, simulated_score: null, min_required: null, exam_group: null },
      { id: '2', name: 'Progress Test', weight: 15, actual_score: 9.0, simulated_score: null, min_required: null, exam_group: null },
      { id: '3', name: 'PE', weight: 20, actual_score: 2.0, simulated_score: null, min_required: null, exam_group: 'final_exam' },
      { id: '4', name: 'TE', weight: 40, actual_score: null, simulated_score: null, min_required: null, exam_group: 'final_exam' },
    ];

    // Total so far: 9*0.25 + 9*0.15 + 2*0.2 = 2.25 + 1.35 + 0.4 = 4.0 -> needs 2.5 on TE for total 5.0
    // BUT Final Exam group (60%) needs avg 4.0 => 240 total weighted points. PE gave 2*20=40, so TE needs (240-40)/40 = 5.0!
    const res = calculateCourseGrades(items, 5.0, 4.0);
    expect(res.finalExamSummary).not.toBeNull();
    expect(res.finalExamSummary?.neededAvgOnRemainingExam).toBe(5);
    expect(res.canPass).toBe(true);
  });
});
