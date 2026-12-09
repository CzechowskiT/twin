"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/components/language-provider";
import { Card, Shell } from "@/components/ui";
import { apiFetch } from "@/lib/api";

import { INVESTOR_CHECKS_PATH } from "@/lib/workspace-module-readiness";
import { workspaceSystemCopy } from "@/lib/workspace-system-copy";
type Check = { module_id: string; status: string; smoke_at: string | null };

function checkStatusKey(result: Check) {
  if (result.status === "PASS" && result.smoke_at) return "hiringDesk.checked";
  if (result.status === "FAIL") return "hiringDesk.checkFailed";
  if (result.status === "DEMO_ONLY") return "hiringDesk.checkDemo";
  if (result.status === "HELD_POLICY") return "hiringDesk.checkHeld";
  if (result.status === "PARTIAL" && result.smoke_at) return "hiringDesk.checkPartial";
  return "hiringDesk.unconfirmed";
}

export function ProductCheckResults() {
  const { t, locale } = useTranslation();
  const [results, setResults] = useState<Check[] | null>(null);
  const [error, setError] = useState(false);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    let mounted = true;
    void apiFetch<{ items: Check[] }>(INVESTOR_CHECKS_PATH)
      .then((data) => {
        if (!Array.isArray(data.items)) throw new Error("invalid_checks");
        if (mounted) {
          setResults(data.items);
          setError(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setError(true);
          setResults(null);
        }
      });
    return () => {
      mounted = false;
    };
  }, [generation]);
  return (
    <Shell wide>
      <section
        className="mx-auto w-full max-w-3xl space-y-4"
        data-product-checks
      >
        <h1 className="twin-section-title text-2xl">{t("hiringDesk.proof")}</h1>
        <p>{t("hiringDesk.proofLead")}</p>
        {error ? (
          <p role="alert">{t("hiringDesk.failed")}</p>
        ) : !results ? (
          <p role="status">{t("common.loading")}</p>
        ) : (
          <Card className="space-y-3 p-5">
            {!results.length && <p>{t("hiringDesk.noChecks")}</p>}
            {results.map((r) => (
              <div key={r.module_id}>
                <p className="font-medium">
                  {workspaceSystemCopy(locale, r.module_id.replaceAll("_", " "))}
                </p>
                <small>
                  {t(checkStatusKey(r))}
                  {r.smoke_at &&
                    ` · ${new Date(r.smoke_at).toLocaleDateString(locale)}`}
                </small>
              </div>
            ))}
          </Card>
        )}
        <button
          className="twin-btn-secondary"
          onClick={() => setGeneration((n) => n + 1)}
        >
          {t("hiringDesk.refresh")}
        </button>
      </section>
    </Shell>
  );
}
