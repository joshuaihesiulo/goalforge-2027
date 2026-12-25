-- GOAL-FORCE 2027 — default settings
-- These values are editable from the admin settings page. Limits are enforced
-- server-side; `null` means "no cap" for that dimension. Daily limits are
-- fair-use safety caps; totals are free-tier gates.

insert into public.app_settings (key, value)
values
  (
    'limits',
    '{
      "free": {
        "maxActiveGoals": 2,
        "planGenerationsTotal": 1,
        "planGenerationsDaily": 1,
        "planRegenerationsTotal": 0,
        "planRegenerationsDaily": 0,
        "clarifyGoalDaily": 3,
        "assistantMessagesDaily": 0,
        "reviewSummariesMonthly": 0,
        "emailReminders": false
      },
      "paid": {
        "maxActiveGoals": null,
        "planGenerationsTotal": null,
        "planGenerationsDaily": 10,
        "planRegenerationsTotal": null,
        "planRegenerationsDaily": 5,
        "clarifyGoalDaily": 15,
        "assistantMessagesDaily": 30,
        "reviewSummariesMonthly": 8,
        "emailReminders": true
      }
    }'::jsonb
  ),
  (
    'edition',
    '{
      "year": 2027,
      "productKey": "goal_force_2027",
      "title": "GOAL-FORCE 2027",
      "priceMinor": null,
      "currency": "NGN"
    }'::jsonb
  )
on conflict (key) do nothing;
