"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { StudioDraftReview } from "@/components/candidate/studio-draft-review";
import { useTranslation } from "@/components/language-provider";
import { CandidateWorkspaceSubnav } from "@/components/candidate-workspace-subnav";
import { Button, Card, Shell } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { WorkspaceHandoffBanner, startWorkspaceHandoff } from "@/components/candidate/workspace-handoff-banner";

type Workspace = {
  id: number;
  title: string;
  status: string;
  fit?: { fit_kind?: string };
  readiness?: { ready_to_declare_submission?: boolean; checklist_done?: number };
  checklist?: { id: string; title: string; done: boolean }[];
  opportunity?: { title?: string; company?: string };
  external_submit?: boolean;
};

type Aggregate = {
  workspaces?: Workspace[];
  safety?: { external_submit?: boolean; auto_apply?: boolean };
  alembic?: string;
};

type SourceJob = { id: number; title: string; company: string; location: string | null; url: string; description: string | null; requirements: string | null };

export default function ApplicationStudioPage() {
  return <Suspense fallback={null}><ApplicationStudioWorkspace /></Suspense>;
}

function ApplicationStudioWorkspace() {
  const { t } = useTranslation();
  const router = useRouter();
  const [agg, setAgg] = useState<Aggregate | null>(null);
  const [active, setActive] = useState<Workspace | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const params = useSearchParams();
  const jobRef = params.get("job");
  const requestedWorkspace = Number(params.get("id"));
  const [source, setSource] = useState<SourceJob | null>(null);
  const [role, setRole] = useState("");
  const [company, setCompany] = useState("");
  const [desc, setDesc] = useState("");
  const [sourceError, setSourceError] = useState(false);
  useEffect(() => {
    const token = getToken();
    if (!jobRef || !token) return;
    let cancelled = false;
    async function readJob() {
      try {
        if (!/^[1-9]\d*$/.test(jobRef!)) throw new Error();
        const job = await apiFetch<SourceJob>(`/api/v1/jobs/${jobRef}`, {}, token!);
        if (cancelled) return;
        setSource(job);
        setSourceError(false);
        setRole(job.title);
        setCompany(job.company);
        setDesc([job.description, job.requirements].filter(Boolean).join("\n\n"));
      } catch {
        if (!cancelled) setSourceError(true);
      }
    }
    void readJob();
    return () => { cancelled = true; };
  }, [jobRef]);

  const load = useCallback(async () => {
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    setErr(null);
    try {
      const data = await apiFetch<Aggregate>("/api/v1/candidates/me/application-studio", {}, token);
      setAgg(data);
      setActive((previous) => {
        const items = data.workspaces ?? [];
        return items.find((item) => item.id === (requestedWorkspace || previous?.id)) ?? (jobRef ? null : items[0] ?? null);
      });
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t("applicationStudio.loadFailed"));
    }
  }, [router, t, jobRef, requestedWorkspace]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  async function createWorkspace() {
    const token = getToken();
    if (!token || !role.trim() || (jobRef && source?.id !== Number(jobRef))) return;
    setErr(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ workspace: Workspace }>(
        "/api/v1/candidates/me/application-studio/workspaces",
        {
          method: "POST",
          body: JSON.stringify({
            title: role.trim(),
            opportunity: {
              title: role.trim(),
              company: company.trim(),
              source_url: jobRef ? source?.url : null,
              location: jobRef ? source?.location : null,
              description: desc,
            },
          }),
        },
        token,
      );
      setActive(res.workspace);
      setAgg((prev) => ({ ...prev, workspaces: [res.workspace, ...(prev?.workspaces ?? [])] }));
      router.replace(`/dashboard/application-studio?id=${res.workspace.id}`);
    } catch {
      setErr(t("applicationStudio.actionFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell wide rail>
      <div className="mb-4 flex min-w-0 flex-col gap-3 sm:mb-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-neutral-500">{t("applicationStudio.eyebrow")}</p>
          <h1 className="twin-page-intro twin-section-title text-xl sm:text-2xl">
            {t("applicationStudio.title")}
          </h1>
          <p className="twin-muted mt-1 max-w-2xl text-sm">{t("applicationStudio.lead")}</p>
        </div>
        <CandidateWorkspaceSubnav ariaLabel={t("applicationStudio.title")} />
      </div>

      {err ? <p className="mb-3 text-sm text-red-700">{err}</p> : null}
      <div className="mb-4">
        <WorkspaceHandoffBanner expectedDestRouteKey="application_studio" />
      </div>

      <Card className="mb-4">
        <p className="text-xs text-neutral-500">{t("applicationStudio.safetyBanner")}</p>
        <p className="mt-1 text-sm font-medium">
          {t("applicationStudio.noExternalSubmit")} · alembic={agg?.alembic || "—"}
        </p>
        {sourceError && jobRef && <p role="alert" className="text-sm text-red-700">{t("jobBoard.loadError")}</p>}
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="text-sm">{t("candidateMatchesPage.role")}
            <input className="twin-input w-full" value={role} maxLength={300} onChange={(e) => setRole(e.target.value)} />
          </label>
          <label className="text-sm">{t("candidateMatchesPage.company")}
            <input className="twin-input w-full" value={company} maxLength={300} onChange={(e) => setCompany(e.target.value)} />
          </label>
        </div>
        <textarea
          className="mt-3 w-full rounded border border-[var(--twin-border)] bg-transparent p-2 text-sm"
          rows={4}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          aria-label={t("applicationStudio.opportunityLabel")}
        />
        <p className="mb-2 text-sm">
          <a href="/dashboard/career-pack" className="underline">
            {t("careerPack.nav")}
          </a>
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" disabled={busy || !role.trim() || (!!jobRef && source?.id !== Number(jobRef))} onClick={() => void createWorkspace()}>
            {t("applicationStudio.create")}
          </Button>
          <Button
            type="button"
            disabled={busy || !active}
            data-workspace-handoff-cta="app_studio_to_career_pack"
            onClick={() => {
              if (!active) return;
              void (async () => {
                const url = await startWorkspaceHandoff({
                  handoffId: "app_studio_to_career_pack",
                  objectRef: String(active.id),
                });
                if (url) router.push(url);
              })();
            }}
          >
            {t("handoff.startHandoff")}
          </Button>
          <Button
            type="button"
            className="border border-[var(--twin-border)] bg-transparent"
            disabled={busy}
            onClick={() => void load()}
          >
            {t("applicationStudio.refresh")}
          </Button>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="text-base font-semibold">{t("applicationStudio.workspaces")}</h2>
          <ul className="mt-2 space-y-2">
            {(agg?.workspaces || []).map((w) => (
              <li key={w.id}>
                <button
                  type="button"
                  className="w-full rounded border border-[var(--twin-border)] px-3 py-2 text-left text-sm"
                  onClick={() => setActive(w)}
                >
                  <p className="font-medium">{w.title}</p>
                  <p className="twin-muted text-xs">
                    {w.fit?.fit_kind || "—"} · {w.status}
                  </p>
                </button>
              </li>
            ))}
            {(agg?.workspaces || []).length === 0 ? (
              <li className="twin-muted text-sm">{t("applicationStudio.empty")}</li>
            ) : null}
          </ul>
        </Card>

        <Card>
          <h2 className="text-base font-semibold">{t("applicationStudio.active")}</h2>
          {active ? (
            <div className="mt-2 space-y-2 text-sm">
              <p>
                <span className="twin-muted">{t("applicationStudio.fit")}: </span>
                {active.fit?.fit_kind || "—"}
              </p>
              <p>
                <span className="twin-muted">{t("applicationStudio.readiness")}: </span>
                {String(active.readiness?.ready_to_declare_submission ?? false)}
              </p>
              <StudioDraftReview key={active.id} workspaceId={active.id} />
              <ul className="space-y-1">
                {(active.checklist || []).map((c) => (
                  <li key={c.id} className="twin-muted text-xs">
                    {c.done ? "✓" : "○"} {c.title}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="twin-muted mt-2 text-sm">{t("applicationStudio.selectWorkspace")}</p>
          )}
        </Card>
      </div>

      <p className="twin-muted mt-4 text-[11px]">{t("applicationStudio.disclaimer")}</p>
    </Shell>
  );
}
