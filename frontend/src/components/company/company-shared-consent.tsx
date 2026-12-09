"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CompanyWorkspaceNav } from "@/components/company/company-workspace-nav";
import { useTranslation } from "@/components/language-provider";
import { Shell } from "@/components/ui";
import {
  fetchWorkspaceRoute,
  readWorkspaceAccess,
} from "@/lib/recruiter-inbox";

export function CompanySharedConsent() {
  const { t } = useTranslation();
  const [subjects, setSubjects] = useState<string[] | null>(null);
  const [state, setState] = useState<"loading" | "setup" | "failed" | "ready">(
    "loading",
  );
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { token, companySlug } = readWorkspaceAccess();
    async function load() {
      setState("loading");
      setSubjects(null);
      if (!token || !companySlug) {
        setState("setup");
        return;
      }
      const params = new URLSearchParams({ company_slug: companySlug });
      const response = await fetchWorkspaceRoute(
        fetch,
        token,
        `/api/company/wave3/trust-summary?${params}`,
        { signal: controller.signal },
      );
      if (!response.ok) throw new Error("request_failed");
      const data = (await response.json()) as {
        subjects: string[];
        company_slug: string;
      };
      if (data.company_slug !== companySlug || !Array.isArray(data.subjects))
        throw new Error("workspace_mismatch");
      if (!controller.signal.aborted) {
        setSubjects(data.subjects);
        setState("ready");
      }
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setState("failed");
    });
    return () => controller.abort();
  }, [reload]);
  return (
    <Shell wide>
      <CompanyWorkspaceNav />
      <section className="space-y-4" data-company-shared-consent>
        <h1 className="twin-section-title text-2xl">
          {t("hiringDesk.sharedTitle")}
        </h1>
        <p>{t("hiringDesk.sharedLead")}</p>
        {state === "loading" && <p role="status">{t("common.loading")}</p>}
        {state === "setup" && (
          <Link className="twin-link" href="/recruiter/inbox">
            {t("hiringDesk.connect")}
          </Link>
        )}
        {state === "failed" && <p role="alert">{t("hiringDesk.failed")}</p>}
        {subjects && (
          <>
            <p>
              {t("hiringDesk.sharedCount")} · {subjects.length}
            </p>
            <ul>
              {subjects.map((id) => (
                <li key={id}>{id}</li>
              ))}
            </ul>
          </>
        )}
        <button
          className="twin-btn-secondary"
          onClick={() => setReload((n) => n + 1)}
        >
          {t("hiringDesk.refresh")}
        </button>
      </section>
    </Shell>
  );
}
