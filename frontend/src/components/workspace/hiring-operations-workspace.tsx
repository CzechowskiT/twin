"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslation } from "@/components/language-provider";
import { CompanyWorkspaceNav } from "@/components/company/company-workspace-nav";
import { RecruiterWorkspaceNav } from "@/components/recruiter/recruiter-workspace-nav";
import { Card, Shell } from "@/components/ui";
import { WorkspaceStatusBadge } from "@/components/workspace/workspace-status-badge";
import type { CompanyPipelineQualityPayload } from "@/lib/company-pipeline-quality";
import type { CompanyHiringDashboardPayload } from "@/lib/company-hiring-dashboard";
import {
  fetchWorkspaceRoute,
  readWorkspaceAccess,
} from "@/lib/recruiter-inbox";
import type { TrustReviewQueuePayload } from "@/lib/recruiter-trust-review-api";
import { postRecruiterTrustReviewDecision } from "@/lib/recruiter-trust-review-api";
import type { TalentRadarDigestPayload } from "@/lib/recruiter-talent-radar-digest";

const titles = {
  daily: "hiringDesk.daily",
  queue: "hiringDesk.queue",
  team: "hiringDesk.team",
  command: "hiringDesk.command",
} as const;
type Desk = keyof typeof titles;
type State =
  | {
      kind: "queue" | "daily";
      queue: TrustReviewQueuePayload;
      digest?: TalentRadarDigestPayload;
    }
  | {
      kind: "team" | "command";
      dashboard: CompanyHiringDashboardPayload;
      pipeline: CompanyPipelineQualityPayload;
    };

export function HiringOperationsWorkspace({ view }: { view: Desk }) {
  const { t } = useTranslation();
  const [data, setData] = useState<State | null>(null);
  const [error, setError] = useState(false);
  const [setup, setSetup] = useState(false);
  const [version, setVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [decisionError, setDecisionError] = useState(false);
  const recruiter = view === "queue" || view === "daily";
  useEffect(() => {
    let mounted = true;
    const { token, companySlug } = readWorkspaceAccess();
    const controller = new AbortController();
    const current = () =>
      mounted &&
      readWorkspaceAccess().companySlug === companySlug &&
      readWorkspaceAccess().token === token;
    async function read<T>(path: string): Promise<T> {
      const params = new URLSearchParams({ company_slug: companySlug });
      const res = await fetchWorkspaceRoute(fetch, token, `${path}?${params}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error("workspace_request_failed");
      return res.json() as Promise<T>;
    }
    async function load() {
      if (!current()) return;
      setError(false);
      setSetup(!token || !companySlug);
      setData(null);
      if (!token || !companySlug) return;
      if (view === "queue" || view === "daily") {
        const [queue, digest] = await Promise.all([
          read<TrustReviewQueuePayload>("/api/recruiter/trust-review-queue"),
          view === "daily"
            ? read<TalentRadarDigestPayload>(
                "/api/recruiter/talent-radar/digest",
              )
            : undefined,
        ]);
        if (queue.company_slug !== companySlug || !Array.isArray(queue.items))
          throw new Error("workspace_mismatch");
        if (current()) setData({ kind: view, queue, digest });
      } else {
        const [dashboard, pipeline] = await Promise.all([
          read<CompanyHiringDashboardPayload>("/api/company/dashboard"),
          read<CompanyPipelineQualityPayload>("/api/company/pipeline"),
        ]);
        if (
          dashboard.company_slug !== companySlug ||
          pipeline.company_slug !== companySlug ||
          !Array.isArray(pipeline.roles)
        )
          throw new Error("workspace_mismatch");
        if (current()) setData({ kind: view, dashboard, pipeline });
      }
    }
    void load().catch(() => {
      if (mounted) setError(true);
    });
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [view, version]);

  async function decide(id: number, decision: string) {
    const { token, companySlug } = readWorkspaceAccess();
    if (
      !data ||
      !("queue" in data) ||
      data.queue.company_slug !== companySlug ||
      saving
    )
      return;
    setSaving(true);
    setDecisionError(false);
    try {
      const saved = await postRecruiterTrustReviewDecision(
        token,
        companySlug,
        id,
        { decision },
      );
      if (!saved) throw new Error("save_failed");
      setVersion((n) => n + 1);
    } catch {
      setDecisionError(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Shell wide>
      <section
        className="mx-auto w-full max-w-4xl space-y-5"
        data-hiring-desk={view}
      >
        {recruiter ? <RecruiterWorkspaceNav /> : <CompanyWorkspaceNav />}
        <header className="flex flex-wrap items-center gap-3">
          <h1 className="twin-section-title text-2xl">{t(titles[view])}</h1>
          {data && <WorkspaceStatusBadge status="live" />}
        </header>
        {setup ? (
          <p>
            {t("hiringDesk.setup")}{" "}
            <Link href="/recruiter/inbox" className="twin-link">
              {t("hiringDesk.connect")}
            </Link>
          </p>
        ) : error ? (
          <p role="alert">
            {t("hiringDesk.failed")}{" "}
            <button
              className="twin-btn-secondary"
              onClick={() => setVersion((n) => n + 1)}
            >
              {t("accountPrivacy.retry")}
            </button>
          </p>
        ) : (
          !data && <p role="status">{t("common.loading")}</p>
        )}
        {data && "queue" in data && (
          <>
            {data.digest?.summary && (
              <Card className="space-y-2 p-5">
                <h2 className="font-semibold">{t("hiringDesk.week")}</h2>
                <p>
                  {t("hiringDesk.needsReview")} ·{" "}
                  {data.digest.summary.candidatesToReview}
                </p>
                <p>
                  {t("hiringDesk.followup")} ·{" "}
                  {data.digest.summary.shortlistedWithoutFollowUp}
                </p>
                <Link
                  className="twin-link"
                  href="/recruiter/talent-radar/digest"
                >
                  {t("hiringDesk.fullWeek")}
                </Link>
              </Card>
            )}
            <Card className="space-y-3 p-5">
              <h2 className="font-semibold">
                {t("hiringDesk.queue")} · {data.queue.summary.pending_review}
              </h2>
              {data.queue.items.length === 0 && <p>{t("hiringDesk.empty")}</p>}
              {data.queue.items.map((item) => (
                <article
                  key={item.id}
                  className="space-y-2 border-t border-[var(--twin-border)] pt-3"
                >
                  <p>
                    #{item.id} ·{" "}
                    {item.reason_key.startsWith("trust.") &&
                    [
                      "correction",
                      "portability",
                      "identity_review",
                      "withdrawal",
                      "deletion",
                      "export",
                      "restriction",
                      "objection",
                    ].includes(item.reason_key.slice(6))
                      ? t(
                          `accountPrivacy.${item.reason_key.slice(6)}` as Parameters<
                            typeof t
                          >[0],
                        )
                      : t("hiringDesk.case")}
                  </p>
                  <p className="twin-muted text-sm">
                    {item.status === "pending_review"
                      ? t("hiringDesk.pending")
                      : t("hiringDesk.reviewed")}
                  </p>
                  {view === "queue" && item.status === "pending_review" && (
                    <div className="flex flex-wrap gap-2">
                      {(
                        ["approve", "reject", "request_clarification"] as const
                      ).map((d) => (
                        <button
                          key={d}
                          disabled={saving}
                          className="twin-btn-secondary"
                          onClick={() => void decide(item.id, d)}
                        >
                          {t(`hiringDesk.${d}`)}
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              ))}
              {view === "daily" && (
                <Link
                  className="twin-link"
                  href="/recruiter/trust-review-queue"
                >
                  {t("hiringDesk.queue")}
                </Link>
              )}
            </Card>
            {decisionError && <p role="alert">{t("hiringDesk.failed")}</p>}
          </>
        )}
        {data && "dashboard" in data && (
          <>
            <Card className="space-y-2 p-5">
              <h2 className="font-semibold">
                {t(
                  view === "team" ? "hiringDesk.work" : "hiringDesk.attention",
                )}
              </h2>
              <dl className="grid grid-cols-2 gap-3">
                {view === "team" ? (
                  <>
                    <dt>{t("companyHiring.metricRolesActive")}</dt>
                    <dd>{data.dashboard.roles_active}</dd>
                    <dt>{t("hiringDesk.draftRoles")}</dt>
                    <dd>{data.dashboard.roles_draft}</dd>
                    <dt>{t("hiringDesk.applications")}</dt>
                    <dd>{data.pipeline.total_applications}</dd>
                  </>
                ) : (
                  <>
                    <dt>{t("hiringDesk.reviewApplications")}</dt>
                    <dd>{data.pipeline.company_totals.in_review}</dd>
                    <dt>{t("hiringDesk.missingData")}</dt>
                    <dd>{data.pipeline.missing_data_count}</dd>
                    <dt>{t("hiringDesk.verifyData")}</dt>
                    <dd>{data.pipeline.verification_risk_count}</dd>
                  </>
                )}
              </dl>
            </Card>
            <Card className="space-y-3 p-5">
              <h2 className="font-semibold">{t("hiringDesk.byRole")}</h2>
              {data.pipeline.roles.length === 0 && (
                <p>{t("hiringDesk.noApplications")}</p>
              )}
              {data.pipeline.roles.map((r) => (
                <div key={r.job_id}>
                  <p>
                    {r.role_title} · {t("hiringDesk.applications")} · {r.total}
                  </p>
                  <small>
                    {t("hiringDesk.reviewApplications")} ·{" "}
                    {r.segments.in_review}
                  </small>
                </div>
              ))}
              <nav className="flex flex-wrap gap-4">
                <Link className="twin-link" href="/company/roles">
                  {t("workspaceModules.companyRolesCta")}
                </Link>
                <Link className="twin-link" href="/company/pipeline">
                  {t("workspaceModules.companyPipelineCta")}
                </Link>
              </nav>
            </Card>
          </>
        )}
      </section>
    </Shell>
  );
}
