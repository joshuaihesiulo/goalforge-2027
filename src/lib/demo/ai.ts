import "server-only";
import type { AiProvider, JsonGenerationRequest, TextGenerationRequest } from "@/lib/ai/types";

function extractBlock(prompt: string, key: string): Record<string, unknown> | null {
  const idx = prompt.indexOf(`"${key}"`);
  if (idx < 0) return null;
  const start = prompt.indexOf("{", idx);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < prompt.length; i++) {
    const ch = prompt[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(prompt.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function shortTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  if (cleaned.length <= 72) return cleaned;
  return `${cleaned.slice(0, 69).trim()}…`;
}

/** Deterministic local AI for keyless UI testing. Never contacts any external API. */
export class DemoAiProvider implements AiProvider {
  readonly name = "demo";
  readonly model = "local-demo";

  async generateJson(request: JsonGenerationRequest): Promise<unknown> {
    const props = (request.schema as { properties?: Record<string, unknown> }).properties ?? {};

    if ("needsClarification" in props) {
      const block = extractBlock(request.prompt, "goal_idea");
      const idea = String(block?.idea ?? "my goal").trim();
      const vague = /^(get fit|be better|grow|improve|success|better with money|lose weight|be productive)$/i.test(idea);
      if (vague && !/already answered/i.test(request.prompt)) {
        return {
          needsClarification: true,
          questions: [
            "What would success look like in numbers or a clear result?",
            "By when would you like to reach it?",
          ],
          title: "",
          targetOutcome: "",
          successDefinition: "",
          assumptions: [],
        };
      }
      const title = shortTitle(idea);
      return {
        needsClarification: false,
        questions: [],
        title,
        targetOutcome: `${title}, with a clear result recorded by my target date`,
        successDefinition: `I can point to a specific, measurable result for "${title}" and say it is done`,
        assumptions: ["I can work on this in short, regular sessions each week"],
      };
    }

    if ("milestones" in props) {
      const block = extractBlock(request.prompt, "planning_request");
      const goal = (block?.goal ?? {}) as Record<string, unknown>;
      const horizon = Math.max(14, Math.min(365, Number(block?.horizonDays ?? 90)));
      const title = String(goal.title ?? "this goal");
      const stageNames = ["Get clear and set up", "Build the core habit", "Make steady progress", "Check and adjust", "Finish strong"];
      const milestones = stageNames.slice(0, 4).map((stage, i) => {
        const dueInDays = Math.round(((i + 1) / 4) * horizon);
        const prevDue = i === 0 ? 0 : Math.round((i / 4) * horizon);
        const taskDue = Math.round((prevDue + dueInDays) / 2);
        return {
          title: `${stage}: ${title}`,
          description: `A practical stage to move ${title} forward without overloading your week.`,
          dueInDays,
          tasks: [
            {
              title: `Plan the next 30 minutes for ${stage.toLowerCase()}`,
              notes: "Write down the single action and when you will do it.",
              dueInDays: taskDue,
              priority: i === 0 ? "high" : "medium",
              estimateMinutes: 30,
            },
            {
              title: `Complete one focused work block for ${stage.toLowerCase()}`,
              notes: "Keep it small enough to fit into your available time.",
              dueInDays: dueInDays,
              priority: "medium",
              estimateMinutes: 45,
            },
          ],
        };
      });
      return {
        outcome: String(goal.targetOutcome || `A clear, measurable result for ${title}`),
        successDefinition: String(goal.successDefinition || `I have completed the milestones and can verify the result`),
        assumptions: [
          "About 2–4 focused hours per week are realistically available",
          "Short sessions are better than occasional long ones",
        ],
        milestones,
        obstacles: [
          { obstacle: "Busy weeks", response: "Do the 15-minute version instead of skipping entirely" },
          { obstacle: "Losing clarity", response: "Review your next action every Monday and adjust the date" },
        ],
        weeklyRoutine: [
          { day: "Mon", activity: "Pick the top action for the week", minutes: 15 },
          { day: "Thu", activity: "One focused work block", minutes: 45 },
          { day: "Sun", activity: "Short review and reschedule anything missed", minutes: 15 },
        ],
      };
    }

    if ("summary" in props) {
      return {
        summary:
          "Demo summary: you kept moving on your priorities, completed useful actions and noted what got in the way. Revisit your next three steps this week and adjust any dates that no longer fit.",
      };
    }

    return { summary: "Demo response." };
  }

  async generateText(request: TextGenerationRequest): Promise<string> {
    const lastUser = [...request.messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const context = request.messages[0]?.content ?? "";
    const titles = Array.from(context.matchAll(/"title"\s*:\s*"([^"]{3,90})"/g))
      .map((m) => m[1])
      .slice(0, 3);
    const goalList = titles.length ? titles.map((t) => `“${t}”`).join(", ") : "your saved goals";

    return [
      "**Suggestion (not a guarantee)** — here is a practical next step for your demo workspace.",
      "",
      `Based on ${goalList}, pick one small action you can do in the next 30 minutes: write down the exact result you want, then put one 25-minute block on your calendar.`,
      "",
      "**Assumptions I made:** you have limited time this week and want something realistic rather than an ambitious rewrite of your whole plan.",
      "",
      "If a deadline no longer fits, reschedule the task or narrow its scope — adjusting the plan is progress, not failure. This is a planning suggestion, not financial, medical or legal advice.",
      lastUser.includes("behind") ? "Because you mentioned falling behind, consider keeping only your top priority this week." : "",
    ]
      .filter(Boolean)
      .join("\n");
  }
}

export function getDemoAiProvider(): AiProvider {
  return new DemoAiProvider();
}
