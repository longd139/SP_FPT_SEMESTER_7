import type { GradeItem } from '../types/database';

export interface CourseGradeSummary {
  actualEarned: number;
  actualCompletedWeight: number;
  effectiveTotal: number;
  effectiveCompletedWeight: number;
  remainingWeight: number;
  neededTotalToPass: number;
  requiredAvgOnRemaining: number | null;
  canPass: boolean;
  isImpossibleInScale: boolean;
  blockingReasons: string[];
  finalExamSummary: {
    hasFinalExamGroup: boolean;
    groupWeight: number;
    currentWeightedAvg: number | null;
    minRequired: number | null;
    neededAvgOnRemainingExam: number | null;
  } | null;
}

export function calculateCourseGrades(
  items: GradeItem[],
  passingTotal = 5.0,
  finalExamMin: number | null = null
): CourseGradeSummary {
  let actualEarned = 0;
  let actualCompletedWeight = 0;
  let effectiveTotal = 0;
  let effectiveCompletedWeight = 0;
  const blockingReasons: string[] = [];

  for (const item of items) {
    const weightRatio = Number(item.weight) / 100;

    if (item.actual_score !== null && item.actual_score !== undefined) {
      actualEarned += Number(item.actual_score) * weightRatio;
      actualCompletedWeight += Number(item.weight);
    }

    const effectiveScore =
      item.actual_score !== null && item.actual_score !== undefined
        ? Number(item.actual_score)
        : item.simulated_score !== null && item.simulated_score !== undefined
        ? Number(item.simulated_score)
        : null;

    if (effectiveScore !== null) {
      effectiveTotal += effectiveScore * weightRatio;
      effectiveCompletedWeight += Number(item.weight);

      if (item.min_required !== null && effectiveScore < Number(item.min_required)) {
        blockingReasons.push(
          `${item.name} đang là ${effectiveScore.toFixed(1)} (dưới ngưỡng tối thiểu ${Number(
            item.min_required
          ).toFixed(1)})`
        );
      }
    }
  }

  const remainingWeight = Math.max(0, 100 - effectiveCompletedWeight);
  const neededTotalToPass = Math.max(0, passingTotal - effectiveTotal);

  let requiredAvgOnRemaining: number | null = null;
  if (remainingWeight > 0) {
    requiredAvgOnRemaining = neededTotalToPass / (remainingWeight / 100);
    if (requiredAvgOnRemaining > 10) {
      blockingReasons.push(
        `Cần trung bình ${requiredAvgOnRemaining.toFixed(2)} cho ${remainingWeight}% còn lại (vượt quá thang 10)`
      );
    }
  } else if (effectiveTotal < passingTotal) {
    blockingReasons.push(
      `Tổng kết ${effectiveTotal.toFixed(2)} chưa đạt mức qua môn ${passingTotal.toFixed(2)}`
    );
  }

  const finalExamItems = items.filter((i) => i.exam_group === 'final_exam');
  let finalExamSummary: CourseGradeSummary['finalExamSummary'] = null;

  if (finalExamItems.length > 0 && finalExamMin !== null) {
    const groupWeight = finalExamItems.reduce((acc, i) => acc + Number(i.weight), 0);
    let groupEarnedWeighted = 0;
    let groupCompletedWeight = 0;

    for (const item of finalExamItems) {
      const score =
        item.actual_score !== null && item.actual_score !== undefined
          ? Number(item.actual_score)
          : item.simulated_score !== null && item.simulated_score !== undefined
          ? Number(item.simulated_score)
          : null;
      if (score !== null) {
        groupEarnedWeighted += score * Number(item.weight);
        groupCompletedWeight += Number(item.weight);
      }
    }

    const groupRemainingWeight = groupWeight - groupCompletedWeight;
    const currentWeightedAvg =
      groupCompletedWeight > 0 ? groupEarnedWeighted / groupCompletedWeight : null;

    let neededAvgOnRemainingExam: number | null = null;
    if (groupRemainingWeight > 0) {
      const targetPoints = finalExamMin * groupWeight;
      neededAvgOnRemainingExam = Math.max(
        0,
        (targetPoints - groupEarnedWeighted) / groupRemainingWeight
      );
      if (neededAvgOnRemainingExam > 10) {
        blockingReasons.push(
          `Nhóm Final Exam (${groupWeight}%) cần trung bình ${neededAvgOnRemainingExam.toFixed(
            2
          )} ở phần còn lại để đạt ngưỡng ${finalExamMin.toFixed(1)} (vượt quá 10)`
        );
      }
    } else if (currentWeightedAvg !== null && currentWeightedAvg < finalExamMin) {
      blockingReasons.push(
        `Trung bình nhóm Final Exam là ${currentWeightedAvg.toFixed(
          2
        )} (dưới ngưỡng ${finalExamMin.toFixed(1)})`
      );
    }

    finalExamSummary = {
      hasFinalExamGroup: true,
      groupWeight,
      currentWeightedAvg:
        currentWeightedAvg !== null ? Number(currentWeightedAvg.toFixed(2)) : null,
      minRequired: finalExamMin,
      neededAvgOnRemainingExam:
        neededAvgOnRemainingExam !== null ? Number(neededAvgOnRemainingExam.toFixed(2)) : null,
    };
  }

  const isImpossibleInScale =
    blockingReasons.length > 0 ||
    (requiredAvgOnRemaining !== null && requiredAvgOnRemaining > 10);

  const canPass =
    blockingReasons.length === 0 &&
    (remainingWeight > 0 ? (requiredAvgOnRemaining ?? 0) <= 10 : effectiveTotal >= passingTotal);

  return {
    actualEarned: Number(actualEarned.toFixed(2)),
    actualCompletedWeight: Number(actualCompletedWeight.toFixed(2)),
    effectiveTotal: Number(effectiveTotal.toFixed(2)),
    effectiveCompletedWeight: Number(effectiveCompletedWeight.toFixed(2)),
    remainingWeight: Number(remainingWeight.toFixed(2)),
    neededTotalToPass: Number(neededTotalToPass.toFixed(2)),
    requiredAvgOnRemaining:
      requiredAvgOnRemaining !== null ? Number(requiredAvgOnRemaining.toFixed(2)) : null,
    canPass,
    isImpossibleInScale,
    blockingReasons,
    finalExamSummary,
  };
}
