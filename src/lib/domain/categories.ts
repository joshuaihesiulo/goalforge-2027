export const GOAL_CATEGORIES = [
  { value: "personal", label: "Personal" },
  { value: "career", label: "Career" },
  { value: "education", label: "Education" },
  { value: "business", label: "Business" },
  { value: "financial", label: "Finance" },
  { value: "creative", label: "Creative" },
  { value: "health", label: "Health & wellbeing" },
  { value: "other", label: "Other" },
] as const;

export type GoalCategory = (typeof GOAL_CATEGORIES)[number]["value"];

export const GOAL_CATEGORY_VALUES = GOAL_CATEGORIES.map((c) => c.value) as GoalCategory[];

export function categoryLabel(category: string, customCategory?: string | null): string {
  if (category === "other" && customCategory?.trim()) return customCategory.trim();
  return GOAL_CATEGORIES.find((c) => c.value === category)?.label ?? "Other";
}

export const EXPERIENCE_LEVELS = [
  {
    value: "beginner",
    label: "Just getting started",
    description: "I need help choosing priorities and turning big ideas into first steps.",
  },
  {
    value: "intermediate",
    label: "Finding my footing",
    description: "I know what I want and need structure, routines and tracking.",
  },
  {
    value: "experienced",
    label: "Comfortable with goals",
    description: "I manage several goals and want to plan and review them efficiently.",
  },
] as const;

export const OBSTACLES = [
  { value: "time", label: "Not enough time" },
  { value: "consistency", label: "Staying consistent" },
  { value: "clarity", label: "Not sure where to start" },
  { value: "money", label: "Money or budget" },
  { value: "skills", label: "Skills or knowledge" },
  { value: "confidence", label: "Confidence" },
  { value: "other", label: "Something else" },
] as const;

export const WEEKLY_TIME_OPTIONS = [
  { value: 120, label: "About 2 hours a week", description: "A few short sessions" },
  { value: 240, label: "About 4 hours a week", description: "Around 30–45 minutes a day" },
  { value: 420, label: "About 7 hours a week", description: "An hour a day on average" },
  { value: 720, label: "10 hours or more a week", description: "I can make this a main focus" },
] as const;

export function weeklyTimeLabel(minutes: number | null | undefined): string {
  if (minutes == null) return "Not set";
  return WEEKLY_TIME_OPTIONS.find((o) => o.value === minutes)?.label ?? `About ${Math.round(minutes / 60)} hours a week`;
}

export function obstacleLabel(value: string): string {
  return OBSTACLES.find((o) => o.value === value)?.label ?? value;
}
