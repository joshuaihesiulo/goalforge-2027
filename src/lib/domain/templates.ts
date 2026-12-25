import type { GoalCategory } from "./categories";
import { addDays, diffDays, isDateOnly } from "./dates";
import type { PlanDraftPayload } from "./plans";

export interface TemplateTask {
  title: string;
  notes?: string;
  dueInDays: number;
  priority: "low" | "medium" | "high";
  estimateMinutes?: number;
}

export interface TemplateMilestone {
  title: string;
  description?: string;
  dueInDays: number;
  tasks: TemplateTask[];
}

export interface GoalTemplate {
  id: string;
  name: string;
  tagline: string;
  category: GoalCategory;
  prefills: {
    title: string;
    description: string;
    targetOutcome: string;
    successDefinition: string;
    priority: "low" | "medium" | "high";
    progressMode: "milestones" | "manual";
    manualStart?: number;
    manualCurrent?: number;
    manualTarget?: number | null;
    manualUnit?: string;
    horizonDays: number;
  };
  milestones: TemplateMilestone[];
  weeklyRoutine: { day: string; activity: string; minutes: number }[];
  obstacles: { obstacle: string; response: string }[];
}

export const GOAL_TEMPLATES: GoalTemplate[] = [
  {
    id: "savings",
    name: "Save a target amount",
    tagline: "A six-month savings plan with manual balance tracking. No bank connection.",
    category: "financial",
    prefills: {
      title: "Save ₦500,000",
      description: "Build a steady savings habit and reach a clear target in six months.",
      targetOutcome: "₦500,000 set aside in a dedicated savings account within six months",
      successDefinition: "The dedicated account reaches ₦500,000 without borrowing to fund it",
      priority: "high",
      progressMode: "manual",
      manualStart: 0,
      manualCurrent: 0,
      manualTarget: 500000,
      manualUnit: "NGN",
      horizonDays: 183,
    },
    milestones: [
      {
        title: "Set up your savings system",
        description: "Make saving automatic and separate from daily spending.",
        dueInDays: 7,
        tasks: [
          { title: "Open a dedicated savings account", dueInDays: 3, priority: "high", estimateMinutes: 45 },
          { title: "Decide the amount to transfer each week", dueInDays: 5, priority: "high", estimateMinutes: 15 },
          { title: "Set a recurring transfer for payday", dueInDays: 7, priority: "high", estimateMinutes: 15 },
        ],
      },
      {
        title: "Build the weekly savings habit",
        description: "Consistency matters more than the amount at this stage.",
        dueInDays: 75,
        tasks: [
          { title: "Transfer this week's savings", dueInDays: 14, priority: "high", estimateMinutes: 10 },
          { title: "Review spending and find one cost to trim", dueInDays: 30, priority: "medium", estimateMinutes: 30 },
          { title: "Log your balance and record progress", dueInDays: 60, priority: "medium", estimateMinutes: 10 },
        ],
      },
      {
        title: "Reach the target",
        description: "Close the gap and protect the money you have set aside.",
        dueInDays: 183,
        tasks: [
          { title: "Review balance and adjust the weekly amount if needed", dueInDays: 110, priority: "medium", estimateMinutes: 30 },
          { title: "Make the final transfer to reach the target", dueInDays: 175, priority: "high", estimateMinutes: 15 },
          { title: "Confirm the balance and decide what the money is for", dueInDays: 183, priority: "medium", estimateMinutes: 20 },
        ],
      },
    ],
    weeklyRoutine: [{ day: "Sat", activity: "Transfer savings and record the new balance", minutes: 15 }],
    obstacles: [
      { obstacle: "Unexpected expenses", response: "Keep a small emergency buffer separate from this goal." },
      { obstacle: "Impulse spending", response: "Wait 48 hours before any non-essential purchase over your set limit." },
    ],
  },
  {
    id: "skill",
    name: "Learn a skill",
    tagline: "Learn steadily, practise weekly and finish with something to show.",
    category: "education",
    prefills: {
      title: "Learn a marketable skill",
      description: "Choose one skill, follow a structured path and prove it with a project.",
      targetOutcome: "A completed project or certification in a new skill within 120 days",
      successDefinition: "I can demonstrate the skill in a portfolio piece or pass the assessment",
      priority: "medium",
      progressMode: "milestones",
      horizonDays: 120,
    },
    milestones: [
      {
        title: "Choose the skill and your path",
        description: "Pick one skill and one primary learning resource.",
        dueInDays: 10,
        tasks: [
          { title: "List two skills that match your goals and pick one", dueInDays: 4, priority: "high", estimateMinutes: 30 },
          { title: "Choose a course, book or syllabus and block study times", dueInDays: 10, priority: "high", estimateMinutes: 45 },
        ],
      },
      {
        title: "Complete the core learning",
        description: "Cover the fundamentals and practise as you go.",
        dueInDays: 50,
        tasks: [
          { title: "Finish the first half of the learning material", dueInDays: 28, priority: "medium", estimateMinutes: 45 },
          { title: "Complete two practice exercises", dueInDays: 42, priority: "medium", estimateMinutes: 60 },
          { title: "Finish the core material and list weak spots", dueInDays: 50, priority: "medium", estimateMinutes: 30 },
        ],
      },
      {
        title: "Build a small project",
        description: "Apply the skill to something real and shareable.",
        dueInDays: 90,
        tasks: [
          { title: "Define a small project you can finish in three weeks", dueInDays: 60, priority: "high", estimateMinutes: 30 },
          { title: "Build the first working version", dueInDays: 80, priority: "high", estimateMinutes: 60 },
          { title: "Polish and share the project", dueInDays: 90, priority: "medium", estimateMinutes: 45 },
        ],
      },
      {
        title: "Prove and plan your next step",
        description: "Get feedback and decide how to keep using the skill.",
        dueInDays: 120,
        tasks: [
          { title: "Ask one person for feedback", dueInDays: 105, priority: "medium", estimateMinutes: 30 },
          { title: "Take a practice assessment or update your portfolio", dueInDays: 120, priority: "medium", estimateMinutes: 60 },
        ],
      },
    ],
    weeklyRoutine: [
      { day: "Tue", activity: "Focused learning session", minutes: 45 },
      { day: "Sat", activity: "Practice or build your project", minutes: 60 },
    ],
    obstacles: [
      { obstacle: "Not enough time", response: "Protect two short sessions a week instead of waiting for long free blocks." },
      { obstacle: "Losing motivation", response: "Track sessions completed rather than hours planned." },
    ],
  },
  {
    id: "business",
    name: "Grow monthly sales",
    tagline: "Know your numbers, sharpen your offer and follow up consistently.",
    category: "business",
    prefills: {
      title: "Grow monthly sales by 30%",
      description: "A practical sales plan focused on the offer, outreach and follow-up.",
      targetOutcome: "Monthly sales up 30% within 90 days",
      successDefinition: "Monthly revenue is at least 30% higher than today's baseline, recorded in my sales records",
      priority: "high",
      progressMode: "milestones",
      horizonDays: 90,
    },
    milestones: [
      {
        title: "Know your numbers",
        description: "Understand where sales come from today.",
        dueInDays: 14,
        tasks: [
          { title: "Write down this month's sales and top-selling offer", dueInDays: 5, priority: "high", estimateMinutes: 30 },
          { title: "List your best five customers and why they bought", dueInDays: 10, priority: "medium", estimateMinutes: 30 },
          { title: "Set a weekly sales target", dueInDays: 14, priority: "high", estimateMinutes: 15 },
        ],
      },
      {
        title: "Sharpen your offer and outreach",
        description: "Make it easier for the right people to say yes.",
        dueInDays: 45,
        tasks: [
          { title: "Rewrite your offer description around the customer's main problem", dueInDays: 25, priority: "high", estimateMinutes: 45 },
          { title: "Build a list of 30 potential customers", dueInDays: 35, priority: "high", estimateMinutes: 60 },
          { title: "Contact 10 prospects each week", dueInDays: 45, priority: "high", estimateMinutes: 45 },
        ],
      },
      {
        title: "Follow up and close",
        description: "Most sales come from timely follow-up.",
        dueInDays: 70,
        tasks: [
          { title: "Follow up with everyone who showed interest", dueInDays: 55, priority: "high", estimateMinutes: 30 },
          { title: "Ask three happy customers for referrals or testimonials", dueInDays: 65, priority: "medium", estimateMinutes: 30 },
        ],
      },
      {
        title: "Review and double down",
        description: "Keep what worked and stop what did not.",
        dueInDays: 90,
        tasks: [
          { title: "Compare sales with the baseline", dueInDays: 85, priority: "high", estimateMinutes: 30 },
          { title: "Choose the two activities to repeat next month", dueInDays: 90, priority: "medium", estimateMinutes: 20 },
        ],
      },
    ],
    weeklyRoutine: [
      { day: "Mon", activity: "Outreach: contact prospects", minutes: 60 },
      { day: "Fri", activity: "Follow up and update sales records", minutes: 30 },
    ],
    obstacles: [
      { obstacle: "Not enough time", response: "Block two fixed sales slots each week before other work fills the calendar." },
      { obstacle: "Confidence", response: "Use one short script and improve it after every ten conversations." },
    ],
  },
  {
    id: "content",
    name: "Build a content habit",
    tagline: "Publish consistently, learn from what resonates and stay steady.",
    category: "creative",
    prefills: {
      title: "Publish consistent content for 90 days",
      description: "A simple system for planning, creating and publishing content without burning out.",
      targetOutcome: "Two quality posts published every week for 12 weeks",
      successDefinition: "24 published posts in 90 days and a clear list of topics that resonate",
      priority: "medium",
      progressMode: "milestones",
      horizonDays: 90,
    },
    milestones: [
      {
        title: "Define your message",
        description: "Get clear on who you help and what you talk about.",
        dueInDays: 10,
        tasks: [
          { title: "Describe your ideal audience and their top three questions", dueInDays: 5, priority: "high", estimateMinutes: 30 },
          { title: "Choose three content pillars and list ten ideas", dueInDays: 10, priority: "high", estimateMinutes: 45 },
        ],
      },
      {
        title: "Publish the first eight posts",
        description: "Build the rhythm: batch, create, publish.",
        dueInDays: 40,
        tasks: [
          { title: "Draft and schedule your first two posts", dueInDays: 16, priority: "high", estimateMinutes: 60 },
          { title: "Publish four posts and note engagement", dueInDays: 30, priority: "medium", estimateMinutes: 45 },
          { title: "Batch-create the next four posts", dueInDays: 40, priority: "medium", estimateMinutes: 90 },
        ],
      },
      {
        title: "Review what resonates and refine",
        description: "Use real responses to shape the next round.",
        dueInDays: 65,
        tasks: [
          { title: "Review your best and weakest performing posts", dueInDays: 52, priority: "medium", estimateMinutes: 30 },
          { title: "Publish six more posts with the best topics repeated", dueInDays: 65, priority: "medium", estimateMinutes: 60 },
        ],
      },
      {
        title: "Finish the 90-day streak and plan ahead",
        description: "Celebrate consistency and decide what continues.",
        dueInDays: 90,
        tasks: [
          { title: "Publish the final six posts", dueInDays: 85, priority: "medium", estimateMinutes: 60 },
          { title: "Write down what worked and schedule the next month", dueInDays: 90, priority: "medium", estimateMinutes: 30 },
        ],
      },
    ],
    weeklyRoutine: [
      { day: "Wed", activity: "Draft content", minutes: 45 },
      { day: "Sat", activity: "Edit and schedule the week's posts", minutes: 60 },
    ],
    obstacles: [
      { obstacle: "Consistency", response: "Batch two weeks of content at once so a busy week never stops publishing." },
      { obstacle: "Comparing yourself to others", response: "Measure against your own publishing streak, not someone else's numbers." },
    ],
  },
  {
    id: "study",
    name: "Prepare for an exam",
    tagline: "Cover the syllabus, practise under timed conditions and revise.",
    category: "education",
    prefills: {
      title: "Pass my professional exam",
      description: "A structured study plan built around the syllabus and practice tests.",
      targetOutcome: "A pass in my scheduled exam",
      successDefinition: "Consistently scoring above the pass mark in timed practice tests before exam day",
      priority: "high",
      progressMode: "milestones",
      horizonDays: 100,
    },
    milestones: [
      {
        title: "Map the syllabus and your starting point",
        description: "Know what will be tested and where you stand.",
        dueInDays: 10,
        tasks: [
          { title: "Collect the syllabus and study materials", dueInDays: 4, priority: "high", estimateMinutes: 30 },
          { title: "Take a short diagnostic test", dueInDays: 7, priority: "high", estimateMinutes: 60 },
          { title: "Split topics into weekly blocks", dueInDays: 10, priority: "high", estimateMinutes: 30 },
        ],
      },
      {
        title: "Cover the core syllabus",
        description: "Study actively with short notes and recall questions.",
        dueInDays: 55,
        tasks: [
          { title: "Complete the first half of the topics", dueInDays: 32, priority: "high", estimateMinutes: 60 },
          { title: "Complete the remaining topics", dueInDays: 55, priority: "high", estimateMinutes: 60 },
        ],
      },
      {
        title: "Practise with past questions",
        description: "Turn knowledge into exam-ready performance.",
        dueInDays: 85,
        tasks: [
          { title: "Complete two timed past papers", dueInDays: 70, priority: "high", estimateMinutes: 90 },
          { title: "Review every mistake and write corrections", dueInDays: 80, priority: "high", estimateMinutes: 45 },
        ],
      },
      {
        title: "Revise and sit the exam",
        description: "Consolidate weak areas and arrive prepared.",
        dueInDays: 100,
        tasks: [
          { title: "Revise your weak topics", dueInDays: 92, priority: "medium", estimateMinutes: 60 },
          { title: "Take one final timed practice test", dueInDays: 96, priority: "high", estimateMinutes: 90 },
          { title: "Prepare exam-day materials and logistics", dueInDays: 99, priority: "medium", estimateMinutes: 20 },
        ],
      },
    ],
    weeklyRoutine: [
      { day: "Mon", activity: "Study new topics", minutes: 60 },
      { day: "Thu", activity: "Recall and practice questions", minutes: 45 },
      { day: "Sat", activity: "Weekly review and past questions", minutes: 90 },
    ],
    obstacles: [
      { obstacle: "Not enough time", response: "Use three fixed study blocks a week and keep them short enough to protect." },
      { obstacle: "Forgetting what you studied", response: "End each session with five recall questions and revisit them the next day." },
    ],
  },
  {
    id: "wellness",
    name: "Build a wellness routine",
    tagline: "Start where you are and build a steady, realistic movement habit.",
    category: "health",
    prefills: {
      title: "Move my body four times a week",
      description: "A gentle, sustainable routine to build fitness and energy.",
      targetOutcome: "At least 150 minutes of moderate activity each week for three months",
      successDefinition: "I complete four 30-minute sessions a week for 12 weeks and feel more energetic",
      priority: "medium",
      progressMode: "milestones",
      horizonDays: 90,
    },
    milestones: [
      {
        title: "Set your baseline",
        description: "Find out what you can comfortably do now.",
        dueInDays: 7,
        tasks: [
          { title: "Do a 20-minute walk and note how you feel", dueInDays: 3, priority: "medium", estimateMinutes: 20 },
          { title: "Pick four fixed days and times for movement", dueInDays: 5, priority: "high", estimateMinutes: 15 },
          { title: "Choose a simple activity you enjoy", dueInDays: 7, priority: "medium", estimateMinutes: 15 },
        ],
      },
      {
        title: "Build the four-session habit",
        description: "Show up consistently, even if sessions are short.",
        dueInDays: 45,
        tasks: [
          { title: "Complete four sessions in week three", dueInDays: 21, priority: "medium", estimateMinutes: 30 },
          { title: "Complete four sessions in week six", dueInDays: 42, priority: "medium", estimateMinutes: 30 },
        ],
      },
      {
        title: "Build up your energy",
        description: "Increase duration or intensity gradually.",
        dueInDays: 75,
        tasks: [
          { title: "Add ten minutes to two sessions a week", dueInDays: 60, priority: "medium", estimateMinutes: 30 },
          { title: "Complete a full active week", dueInDays: 75, priority: "medium", estimateMinutes: 30 },
        ],
      },
      {
        title: "Review and lock in the routine",
        description: "Notice the difference and plan what continues.",
        dueInDays: 90,
        tasks: [
          { title: "Review energy, sleep and mood for the last month", dueInDays: 85, priority: "low", estimateMinutes: 20 },
          { title: "Plan your next four weeks of activity", dueInDays: 90, priority: "medium", estimateMinutes: 20 },
        ],
      },
    ],
    weeklyRoutine: [
      { day: "Mon", activity: "30-minute walk or workout", minutes: 30 },
      { day: "Wed", activity: "30-minute walk or workout", minutes: 30 },
      { day: "Fri", activity: "30-minute walk or workout", minutes: 30 },
      { day: "Sun", activity: "Gentle movement or stretch", minutes: 30 },
    ],
    obstacles: [
      { obstacle: "Consistency", response: "Do ten minutes on busy days so the habit never breaks completely." },
      { obstacle: "Low energy", response: "Prepare your kit the night before and start with a five-minute walk." },
    ],
  },
];

export function getTemplate(id: string | null | undefined): GoalTemplate | null {
  if (!id) return null;
  return GOAL_TEMPLATES.find((t) => t.id === id) ?? null;
}

/**
 * Converts a template into draft-shaped milestones/tasks anchored to `today`.
 * Dates are clamped so nothing lands after the template's horizon.
 */
export function buildTemplateDraft(
  template: GoalTemplate,
  today: string,
  options: { targetDate?: string | null } = {},
): PlanDraftPayload {
  if (!isDateOnly(today)) throw new Error("Invalid reference date");
  const target = options.targetDate && isDateOnly(options.targetDate) ? options.targetDate : null;
  const horizon = target
    ? Math.max(1, Math.min(template.prefills.horizonDays, diffDays(target, today)))
    : template.prefills.horizonDays;

  let taskCounter = 0;
  const milestones = template.milestones.map((milestone, milestoneIndex) => {
    const milestoneOffset = Math.max(0, Math.min(milestone.dueInDays, horizon));
    return {
      key: `m${milestoneIndex + 1}`,
      title: milestone.title,
      description: milestone.description ?? "",
      dueDate: addDays(today, milestoneOffset),
      tasks: milestone.tasks.map((task) => {
        taskCounter += 1;
        return {
          key: `t${taskCounter}`,
          title: task.title,
          notes: task.notes ?? "",
          priority: task.priority,
          dueDate: addDays(today, Math.max(0, Math.min(task.dueInDays, milestoneOffset))),
          estimateMinutes: task.estimateMinutes ?? null,
        };
      }),
    };
  });

  return {
    outcome: template.prefills.targetOutcome,
    successDefinition: template.prefills.successDefinition,
    assumptions: [],
    obstacles: template.obstacles,
    weeklyRoutine: template.weeklyRoutine,
    milestones,
  };
}
