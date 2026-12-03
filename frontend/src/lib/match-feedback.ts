import { apiFetch } from "@/lib/api";
import type { MatchFeedbackValue } from "@/lib/matching-quality";

const endpoint = "/api/v1/candidates/me/match-feedback";

export async function readMatchFeedback(token: string): Promise<Record<number, MatchFeedbackValue>> {
  const data = await apiFetch<{ items: { job_id: number; feedback_value: MatchFeedbackValue }[] }>(endpoint, {}, token);
  return Object.fromEntries(data.items.map((row) => [row.job_id, row.feedback_value]));
}

export function saveMatchFeedback(token: string, jobId: number, value: MatchFeedbackValue) {
  return apiFetch(endpoint, { method: "POST", body: JSON.stringify({ job_id: jobId, feedback_value: value }) }, token);
}
