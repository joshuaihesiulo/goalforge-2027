import type { Goal } from "@/lib/db/types";

export interface GoalPrefill {
  title?: string;
  category?: string;
  custom_category?: string;
  description?: string;
  target_outcome?: string;
  success_definition?: string;
  target_date?: string;
  priority?: string;
  is_top_priority?: boolean;
  progress_mode?: string;
  manual_start?: string;
  manual_current?: string;
  manual_target?: string;
  manual_unit?: string;
}

/** Server-safe helper shared by the edit page and the client GoalForm. */
export function goalToPrefill(goal: Goal): GoalPrefill {
  return {
    title: goal.title,
    category: goal.category,
    custom_category: goal.custom_category ?? "",
    description: goal.description,
    target_outcome: goal.target_outcome,
    success_definition: goal.success_definition,
    target_date: goal.target_date ?? "",
    priority: goal.priority,
    is_top_priority: goal.is_top_priority,
    progress_mode: goal.progress_mode,
    manual_start: String(goal.manual_start ?? 0),
    manual_current: String(goal.manual_current ?? 0),
    manual_target: goal.manual_target === null ? "" : String(goal.manual_target),
    manual_unit: goal.manual_unit ?? "",
  };
}
