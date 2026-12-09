"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { useTranslation } from "@/components/language-provider";
import { Card, Shell } from "@/components/ui";
import { apiFetch, ApiResponseError, saveBlobAsFile } from "@/lib/api";
import { getToken } from "@/lib/auth";
import {
  CONSENTS_API_PATH,
  privacyRequestCancelPath,
  TRUST_AUDIT_EVENTS_API_PATH,
  type ConsentItem,
  type PrivacyRequestType,
  type TrustAuditEvent,
} from "@/lib/candidate-trust-api";
import {
  createPrivacyRequestLive,
  fetchTrustLiveBundle,
  MY_DATA_EXPORT_JSON_PATH,
  type TrustLiveBundle,
} from "@/lib/candidate-trust-live";
import { issueStepUpToken, stepUpHeaders } from "@/lib/step-up";

const views = {
  center: "candidateTrustCenter",
  controls: "candidateControlCenter",
  "export-preview": "candidateExportPreview",
  corrections: "candidateCorrectionRequest",
  "identity-verification": "candidateIdentityVerification",
  portability: "candidateDataPortability",
  "audit-export": "candidateTrustAuditExport",
  "consent-receipt": "candidateConsentReceipt",
  overview: "candidateTrustOverview",
} as const;
export type PrivacyView = keyof typeof views;
const requestTypes = {
  corrections: "correction",
  portability: "portability",
  "identity-verification": "identity_review",
} as const;
const actionClass = "twin-btn-secondary twin-touch-target disabled:opacity-50";

function downloadJson(value: unknown, name: string) {
  saveBlobAsFile(
    new Blob([JSON.stringify(value, null, 2)], {
      type: "application/json;charset=utf-8",
    }),
    name,
  );
}

/** A snapshot excludes new events that arrive while loading subsequent pages. */
async function downloadAudit(token: string) {
  const events = new Map<number, TrustAuditEvent>();
  let offset = 0;
  let newest: number | undefined;
  let total = 0;
  do {
    const page = await apiFetch<{ items: TrustAuditEvent[]; total: number }>(
      `${TRUST_AUDIT_EVENTS_API_PATH}?limit=100&offset=${offset}`,
      {},
      token,
    );
    if (!page.items.length) break;
    if (newest === undefined) {
      newest = Math.max(...page.items.map((row) => row.id));
      total = page.total;
    }
    for (const row of page.items) if (row.id <= newest) events.set(row.id, row);
    offset += page.items.length;
  } while (events.size < total);
  downloadJson(
    { events: [...events.values()] },
    "twin-historia-prywatnosci.json",
  );
}

export function AccountPrivacyWorkspace({ view }: { view: PrivacyView }) {
  const { t, locale } = useTranslation();
  const name = views[view];
  const [bundle, setBundle] = useState<TrustLiveBundle | null>(null);
  const [loadError, setLoadError] = useState<"profile" | "request" | null>(
    null,
  );
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [notice, setNotice] = useState<"ok" | "error" | null>(null);
  const [note, setNote] = useState("");
  const [password, setPassword] = useState("");
  const retryKey = useRef({ key: "", operation: "" });
  const requestType =
    view in requestTypes
      ? requestTypes[view as keyof typeof requestTypes]
      : null;
  const displayDate = (s: string) => new Date(s).toLocaleDateString(locale);
  const reload = useCallback(() => setRefresh((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    const token = getToken();
    void fetchTrustLiveBundle(token)
      .then((data) => {
        if (!active || token !== getToken()) return;
        setBundle(data);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (active && token === getToken()) {
          setBundle(null);
          setLoadError(
            error instanceof ApiResponseError && error.status === 404
              ? "profile"
              : "request",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [refresh]);

  async function act(
    operation: string,
    handler: (token: string, key: string) => Promise<void>,
    refreshData = true,
  ) {
    const token = getToken();
    if (!token || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setNotice(null);
    if (retryKey.current.operation !== operation)
      retryKey.current = { operation, key: crypto.randomUUID() };
    try {
      await handler(token, retryKey.current.key);
      retryKey.current = { key: "", operation: "" };
      setNotice("ok");
      if (refreshData) reload();
    } catch {
      setNotice("error");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function changeConsent(item: ConsentItem) {
    const action = item.status === "active" ? "withdraw" : "grant";
    return act(`${item.purpose}:${action}`, async (token, key) => {
      await apiFetch(
        CONSENTS_API_PATH,
        {
          method: "PATCH",
          body: JSON.stringify({
            purpose: item.purpose,
            action,
            idempotency_key: key,
          }),
        },
        token,
      );
    });
  }

  function submitRequest(e: FormEvent) {
    e.preventDefault();
    if (!requestType) return;
    const text = note.trim();
    if (requestType === "correction" && !text) return;
    void act(`${requestType}:${text}`, async (token, key) => {
      await createPrivacyRequestLive(
        requestType,
        text ? { note: text } : {},
        key,
        token,
      );
      setNote("");
    });
  }

  function exportFile(e: FormEvent) {
    e.preventDefault();
    void act(
      "export",
      async (token) => {
        try {
          const once = await issueStepUpToken("FULL_PRIVACY_EXPORT", password);
          const data = await apiFetch(
            MY_DATA_EXPORT_JSON_PATH,
            { headers: stepUpHeaders(once) },
            token,
          );
          downloadJson(data, "twin-dane-konta.json");
        } finally {
          setPassword("");
        }
      },
      false,
    );
  }

  const requests =
    bundle?.privacy_requests.items.filter(
      (r) => !requestType || r.request_type === requestType,
    ) ?? [];
  const overview = view === "center" || view === "overview";
  const statusLabels = {
    open: t("accountPrivacy.open"),
    processing: t("accountPrivacy.processing"),
    completed: t("accountPrivacy.completed"),
    cancelled: t("accountPrivacy.cancelled"),
  };
  const purposeLabel = (purpose: string) => {
    const purposes = {
      cv_processing: t("accountPrivacy.cv"),
      intro_audio_processing: t("accountPrivacy.audio"),
      talent_pool: t("accountPrivacy.pool"),
      profile_documents: t("accountPrivacy.documents"),
    };
    return purposes[purpose as keyof typeof purposes] ?? purpose;
  };
  const requestName = (type: PrivacyRequestType) => t(`accountPrivacy.${type}`);
  function eventLabel(event: TrustAuditEvent) {
    const purpose = event.metadata?.purpose;
    if (
      typeof purpose === "string" &&
      (event.event_type === "consent_granted" ||
        event.event_type === "consent_withdrawn")
    ) {
      return [
        t(
          event.event_type === "consent_granted"
            ? "accountPrivacy.granted"
            : "accountPrivacy.withdrawn",
        ),
        purposeLabel(purpose),
      ].join(" · ");
    }
    const changes = {
      privacy_request_created: t("accountPrivacy.eventRequestCreated"),
      privacy_request_cancelled: t("accountPrivacy.eventRequestCancelled"),
      privacy_request_fulfilled: t("accountPrivacy.eventRequestUpdated"),
      privacy_request_ops_created: t("accountPrivacy.eventRequestUpdated"),
    };
    const label = changes[event.event_type as keyof typeof changes];
    if (!label) return event.summary;
    const id = event.metadata?.request_id;
    return typeof id === "number" ? label + " #" + id : label;
  }
  return (
    <Shell wide>
      <section
        className="mx-auto w-full max-w-3xl space-y-5"
        data-account-privacy={view}
      >
        <Link className="twin-link" href="/workspace/candidate">
          {t("dashboard.title")}
        </Link>
        <header>
          <h1 className="twin-section-title text-2xl">
            {t(`workspaceModules.${name}Title`)}
          </h1>
          <p className="twin-muted mt-2">
            {t(`workspaceModules.${name}Value`)}
          </p>
        </header>
        {loadError === "profile" ? (
          <div className="space-y-2" role="status">
            <p>{t("accountPrivacy.profileNeeded")}</p>
            <Link className={actionClass} href="/onboarding">
              {t("ux.profileIncompleteCta")}
            </Link>
          </div>
        ) : loadError ? (
          <div role="alert">
            {t("accountPrivacy.loadError")}{" "}
            <button className={actionClass} onClick={reload}>
              {t("accountPrivacy.retry")}
            </button>
          </div>
        ) : !bundle ? (
          <p role="status">{t("accountPrivacy.loading")}</p>
        ) : (
          <div className="space-y-5" data-account-privacy-loaded>
            {overview && (
              <Card className="space-y-3 p-5">
                <h2 className="font-semibold">{bundle.display_name}</h2>
                <dl className="grid grid-cols-2 gap-3">
                  <dt>{t("accountPrivacy.activeConsents")}</dt>
                  <dd>
                    {
                      bundle.consents.items.filter((c) => c.status === "active")
                        .length
                    }
                  </dd>
                  <dt>{t("accountPrivacy.requests")}</dt>
                  <dd>{bundle.privacy_requests.total}</dd>
                  <dt>{t("accountPrivacy.audit")}</dt>
                  <dd>{bundle.audit_events.total}</dd>
                </dl>
                <nav className="grid gap-3 pt-2 sm:grid-cols-2">
                  {(Object.entries(views) as [PrivacyView, typeof name][])
                    .filter(([key]) => key !== view && key !== "center")
                    .map(([key, title]) => (
                      <Link
                        className="twin-link"
                        href={`/dashboard/trust/${key}`}
                        key={key}
                      >
                        {t(`workspaceModules.${title}Title`)}
                      </Link>
                    ))}
                  <Link
                    className="twin-link"
                    href="/dashboard/trust/revoke-delete"
                  >
                    {t("workspaceModules.candidateRevokeDeleteTitle")}
                  </Link>
                </nav>
              </Card>
            )}
            {view === "controls" && (
              <Card className="space-y-3 p-5">
                <h2 className="font-semibold">
                  {t("accountPrivacy.permissions")}
                </h2>
                {bundle.consents.items.map((item) => (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2"
                    key={item.purpose}
                  >
                    <div>
                      {purposeLabel(item.purpose)}
                      <small className="twin-muted block">
                        {item.status === "active"
                          ? t("accountPrivacy.granted")
                          : t("accountPrivacy.inactive")}
                      </small>
                    </div>
                    <button
                      className={actionClass}
                      disabled={busy}
                      onClick={() => void changeConsent(item)}
                    >
                      {item.status === "active"
                        ? t("accountPrivacy.withdraw")
                        : t("accountPrivacy.grant")}
                    </button>
                  </div>
                ))}
                <Link
                  className="twin-link block"
                  href="/dashboard/trust/visibility-preferences"
                >
                  {t("accountPrivacy.visibility")}
                </Link>
              </Card>
            )}
            {(view === "export-preview" || view === "portability") && (
              <form onSubmit={exportFile} className="space-y-3">
                <h2 className="font-semibold">{t("accountPrivacy.export")}</h2>
                <label className="block">
                  {t("accountPrivacy.password")}
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    className="twin-input mt-1 block w-full"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                <button className={actionClass} disabled={busy || !password}>
                  {t("accountPrivacy.download")}
                </button>
              </form>
            )}
            {view === "identity-verification" && (
              <Card className="space-y-2 p-5">
                <p>
                  {bundle.identity.identity_verified_at
                    ? `${t("accountPrivacy.verified")} ${displayDate(bundle.identity.identity_verified_at)}`
                    : t("accountPrivacy.unverified")}
                </p>
                <Link className="twin-link" href="/dashboard/identity">
                  {t("accountPrivacy.verify")}
                </Link>
              </Card>
            )}
            {requestType && (
              <form onSubmit={submitRequest} className="space-y-2">
                <h2 className="font-semibold">{requestName(requestType)}</h2>
                <p className="twin-muted text-sm">
                  {t("accountPrivacy.review")}
                </p>
                <label className="block">
                  {t(
                    requestType === "correction"
                      ? "accountPrivacy.correctionNote"
                      : "accountPrivacy.note",
                  )}
                  <textarea
                    className="twin-input mt-1 block w-full"
                    rows={3}
                    maxLength={2000}
                    required={requestType === "correction"}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                <button
                  className={actionClass}
                  disabled={
                    busy || (requestType === "correction" && !note.trim())
                  }
                >
                  {t("accountPrivacy.submit")}
                </button>
              </form>
            )}
            {(requestType || overview) && (
              <Card className="space-y-2 p-5">
                <h2 className="font-semibold">
                  {t("accountPrivacy.requests")}
                </h2>
                {!requests.length && <p>{t("accountPrivacy.noRequests")}</p>}
                {requests.map((r) => (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2"
                    key={r.id}
                  >
                    <p>
                      {requestName(r.request_type)}{" "}
                      <small>
                        #{r.id} · {displayDate(r.created_at)} ·{" "}
                        {statusLabels[r.status] ?? r.status}
                      </small>
                    </p>
                    {r.status === "open" && (
                      <button
                        className={actionClass}
                        disabled={busy}
                        onClick={() =>
                          void act(`cancel:${r.id}`, async (token) => {
                            await apiFetch(
                              privacyRequestCancelPath(r.id),
                              { method: "POST" },
                              token,
                            );
                          })
                        }
                      >
                        {t("accountPrivacy.cancel")}
                      </button>
                    )}
                  </div>
                ))}
              </Card>
            )}
            {view === "audit-export" && (
              <Card className="space-y-3 p-5">
                <p>
                  {t("accountPrivacy.audit")} · {bundle.audit_events.total}
                </p>
                <ul>
                  {bundle.audit_events.items.map((e) => (
                    <li key={e.id}>
                      {displayDate(e.created_at)} · {eventLabel(e)}
                    </li>
                  ))}
                </ul>
                <button
                  className={actionClass}
                  disabled={busy}
                  onClick={() => void act("audit", downloadAudit, false)}
                >
                  {t("accountPrivacy.downloadAudit")}
                </button>
              </Card>
            )}
            {view === "consent-receipt" && (
              <Card className="space-y-3 p-5">
                {!bundle.consent_receipts.items.length && (
                  <p>{t("accountPrivacy.noReceipts")}</p>
                )}
                {bundle.consent_receipts.items.map((r) => (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2"
                    key={r.id}
                  >
                    <p>
                      {purposeLabel(r.consent_purpose)} ·{" "}
                      {r.status === "active"
                        ? t("accountPrivacy.granted")
                        : t("accountPrivacy.withdrawn")}{" "}
                      · {displayDate(r.created_at)}
                    </p>
                    <button
                      className={actionClass}
                      onClick={() => downloadJson(r, `twin-zgoda-${r.id}.json`)}
                    >
                      {t("accountPrivacy.receipt")}
                    </button>
                  </div>
                ))}
                <Link className="twin-link" href="/dashboard/trust/controls">
                  {t("accountPrivacy.permissions")}
                </Link>
              </Card>
            )}
            {notice && (
              <p role={notice === "error" ? "alert" : "status"}>
                {t(
                  notice === "error"
                    ? "accountPrivacy.actionError"
                    : "accountPrivacy.done",
                )}
              </p>
            )}
          </div>
        )}
      </section>
    </Shell>
  );
}
