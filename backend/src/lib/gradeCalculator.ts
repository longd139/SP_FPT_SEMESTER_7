export interface GradeItemInput {
  id: string;
  name: string;
  weight: number; // percentage e.g. 20
  actual_score: number | null; // null = chưa có điểm, 0 = điểm 0
  simulated_score: number | null; // điểm giả định
  min_required: number | null; // ngưỡng thành phần, ví dụ 4.0
  exam_group: string | null; // ví dụ 'final_exam' cho SWD392
}

export interface CourseGradeSummary {
  actualEarned: number; // điểm đã đóng góp thực tế
  actualCompletedWeight: number; // % tỷ trọng đã có điểm thực
  effectiveTotal: number; // tổng điểm tính cả điểm giả định (nếu có)
  effectiveCompletedWeight: number; // % tỷ trọng đã có điểm (thực hoặc giả định)
  remainingWeight: number; // % tỷ trọng còn trống
  neededTotalToPass: number; // điểm tổng kết còn thiếu để đạt passingTotal
  requiredAvgOnRemaining: number | null; // điểm TB cần đạt trên các phần còn trống
  canPass: boolean;
  isImpossibleInScale: boolean; // > 10 hoặc vướng ngưỡng thành phần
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
  items: GradeItemInput[],
  passingTotal = 5.0,
  finalExamMin: number | null = null
): CourseGradeSummary {
  let actualEarned = 0;
  let actualCompletedWeight = 0;
  let effectiveTotal = 0;
  let effectiveCompletedWeight = 0;
  const blockingReasons: string[] = [];

  for (const item of items) {
    const weightRatio = item.weight / 100;

    if (item.actual_score !== null && item.actual_score !== undefined) {
      actualEarned += item.actual_score * weightRatio;
      actualCompletedWeight += item.weight;
    }

    const effectiveScore =
      item.actual_score !== null && item.actual_score !== undefined
        ? item.actual_score
        : item.simulated_score;

    if (effectiveScore !== null && effectiveScore !== undefined) {
      effectiveTotal += effectiveScore * weightRatio;
      effectiveCompletedWeight += item.weight;

      if (item.min_required !== null && effectiveScore < item.min_required) {
        blockingReasons.push(
          `${item.name} đang là ${effectiveScore.toFixed(1)} (dưới ngưỡng tối thiểu ${item.min_required.toFixed(1)})`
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

  // Handle SWD392-style Final Exam group (PE + TE >= 4.0)
  const finalExamItems = items.filter((i) => i.exam_group === 'final_exam');
  let finalExamSummary: CourseGradeSummary['finalExamSummary'] = null;

  if (finalExamItems.length > 0 && finalExamMin !== null) {
    const groupWeight = finalExamItems.reduce((acc, i) => acc + i.weight, 0);
    let groupEarnedWeighted = 0;
    let groupCompletedWeight = 0;

    for (const item of finalExamItems) {
      const score =
        item.actual_score !== null && item.actual_score !== undefined
          ? item.actual_score
          : item.simulated_score;
      if (score !== null && score !== undefined) {
        groupEarnedWeighted += score * item.weight;
        groupCompletedWeight += item.weight;
      }
    }

    const groupRemainingWeight = groupWeight - groupCompletedWeight;
    const currentWeightedAvg =
      groupCompletedWeight > 0 ? groupEarnedWeighted / groupCompletedWeight : null;

    let neededAvgOnRemainingExam: number | null = null;
    if (groupRemainingWeight > 0) {
      const targetPoints = finalExamMin * groupWeight;
      neededAvgOnRemainingExam = Math.max(0, (targetPoints - groupEarnedWeighted) / groupRemainingWeight);
      if (neededAvgOnRemainingExam > 10) {
        blockingReasons.push(
          `Nhóm Final Exam (${groupWeight}%) cần trung bình ${neededAvgOnRemainingExam.toFixed(2)} ở phần còn lại để đạt ngưỡng ${finalExamMin.toFixed(1)} (vượt quá 10)`
        );
      }
    } else if (currentWeightedAvg !== null && currentWeightedAvg < finalExamMin) {
      blockingReasons.push(
        `Trung bình nhóm Final Exam là ${currentWeightedAvg.toFixed(2)} (dưới ngưỡng ${finalExamMin.toFixed(1)})`
      );
    }

    finalExamSummary = {
      hasFinalExamGroup: true,
      groupWeight,
      currentWeightedAvg: currentWeightedAvg !== null ? Number(currentWeightedAvg.toFixed(2)) : null,
      minRequired: finalExamMin,
      neededAvgOnRemainingExam:
        neededAvgOnRemainingExam !== null ? Number(neededAvgOnRemainingExam.toFixed(2)) : null,
    };
  }

  const isImpossibleInScale =
    blockingReasons.length > 0 || (requiredAvgOnRemaining !== null && requiredAvgOnRemaining > 10);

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
