export interface ProgressGoalLike {
  status: string;
  progress_mode: string;
  manual_start: number | string;
  manual_current: number | string;
  manual_target: number | string | null;
}

export interface ProgressMilestoneLike {
  status: string;
}

export interface GoalProgress {
  percent: number;
  mode: "milestones" | "manual";
  completedMilestones: number;
  totalMilestones: number;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function computeGoalProgress(
  goal: ProgressGoalLike,
  milestones: ProgressMilestoneLike[],
): GoalProgress {
  const mode = goal.progress_mode === "manual" ? "manual" : "milestones";
  const totalMilestones = milestones.length;
  const completedMilestones = milestones.filter((m) => m.status === "completed").length;

  if (goal.status === "completed") {
    return { percent: 100, mode, completedMilestones, totalMilestones };
  }

  if (mode === "milestones") {
    return {
      percent: totalMilestones === 0 ? 0 : clampPercent((completedMilestones / totalMilestones) * 100),
      mode,
      completedMilestones,
      totalMilestones,
    };
  }

  const start = Number(goal.manual_start);
  const current = Number(goal.manual_current);
  const target = goal.manual_target === null || goal.manual_target === undefined ? null : Number(goal.manual_target);
  if (target === null || !Number.isFinite(start) || !Number.isFinite(current) || !Number.isFinite(target) || target === start) {
    return { percent: 0, mode, completedMilestones, totalMilestones };
  }
  return {
    percent: clampPercent(((current - start) / (target - start)) * 100),
    mode,
    completedMilestones,
    totalMilestones,
  };
}

/** Whether a manually tracked goal has reached its target value. */
export function isManualTargetReached(goal: ProgressGoalLike): boolean {
  if (goal.progress_mode !== "manual" || goal.manual_target === null || goal.manual_target === undefined) return false;
  const start = Number(goal.manual_start);
  const current = Number(goal.manual_current);
  const target = Number(goal.manual_target);
  if (![start, current, target].every(Number.isFinite) || target === start) return false;
  return target > start ? current >= target : current <= target;
}

export function averageProgress(percents: number[]): number {
  if (percents.length === 0) return 0;
  return Math.round(percents.reduce((sum, value) => sum + value, 0) / percents.length);
}
