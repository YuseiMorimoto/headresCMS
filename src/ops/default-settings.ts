import type { OpsSettings } from "./settings.ts";

/** `data/ops-settings.json` と同じ初期値。Worker は JSON を読めないためここを参照する。 */
export const DEFAULT_OPS_SETTINGS: OpsSettings = {
  timezone: "Asia/Tokyo",
  automationEnabled: true,
  weeklyNewArticles: 2,
  weeklyRevisions: 2,
  maxAwaitingApproval: 5,
  monthlyCapYen: 5000,
  reserveBufferYen: 500,
  articleReserveCapYen: 200,
  budgetNotifyPercent: 80,
  budgetStopPercent: 90,
  freshnessDays: { pricing: 7, other: 30 },
  pivotGuard: { minDaysLive: 28, minClicks: 100 },
  retentionDays: { jobLogs: 90, aggregatesMonths: 24 },
  schedules: {
    sync: { hour: 6, weekdays: [0, 1, 2, 3, 4, 5, 6] },
    plan: { hour: 7, weekdays: [1] },
    analyze: { hour: 7, weekdays: [1] },
  },
  allowedFetchHosts: [
    "example.com",
    "www.example.com",
    "impact.com",
    "api.impact.com",
    "integrations.impact.com",
  ],
  fixedCosts: [],
};
