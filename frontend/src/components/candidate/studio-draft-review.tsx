"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/components/language-provider";
import { apiFetch } from "@/lib/api";
import { getToken } from "@/lib/auth";

type Draft = { id: number; approved: boolean; contains_legacy_example?: boolean };
type Cv = Draft & { body: { bullets?: { text: string }[] } };
type Cover = Draft & { body_text: string };
type Drafts = { cv: Cv | null; cover: Cover | null };
type Export = { cv_drafts: Cv[]; cover_letters: Cover[] };

function latest<T extends Draft>(items: T[]): T | null {
  return items.filter((item) => !item.contains_legacy_example).reduce<T | null>((last, item) => !last || item.id > last.id ? item : last, null);
}

export function StudioDraftReview({ workspaceId }: { workspaceId: number }) {
  const { t, locale } = useTranslation();
  const pl = locale === "pl";
  const path = `/api/v1/candidates/me/application-studio/workspaces/${workspaceId}`;
  const [drafts, setDrafts] = useState<Drafts | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [evidenceText, setEvidenceText] = useState("");
  const [needsEvidence, setNeedsEvidence] = useState(false);
  const [hasLegacyExample, setHasLegacyExample] = useState(false);

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    let cancelled = false;
    apiFetch<Export>(`${path}/export`, {}, token).then((data) => {
      if (!cancelled) {
        setDrafts({ cv: latest(data.cv_drafts), cover: latest(data.cover_letters) });
        setHasLegacyExample([...data.cv_drafts, ...data.cover_letters].some((item) => item.contains_legacy_example));
      }
    }).catch(() => { if (!cancelled) setError(t("applicationStudio.loadFailed")); });
    return () => { cancelled = true; };
  }, [path, revision, t]);

  async function prepare() {
    const token = getToken();
    if (!token || !drafts) return;
    setError("");
    setBusy(true);
    const post = { method: "POST", body: JSON.stringify({ evidence_ids: [] }) };
    try {
      if (!drafts.cv) {
        const { cv_draft } = await apiFetch<{ cv_draft: Cv }>(`${path}/cv-draft`, post, token);
        setDrafts((prev) => prev && { ...prev, cv: cv_draft });
      }
      if (!drafts.cover) {
        const { cover_letter } = await apiFetch<{ cover_letter: Cover }>(`${path}/cover-letter`, post, token);
        setDrafts((prev) => prev && { ...prev, cover: cover_letter });
      }
    } catch (ex) {
      const missing = ex instanceof Error && ex.message.includes("requires_confirmed_evidence");
      setNeedsEvidence(missing);
      setError(missing ? t("candidateMatchesPage.missingEvidence") : t("applicationStudio.actionFailed"));
      setRevision((n) => n + 1);
    } finally { setBusy(false); }
  }

  async function confirmEvidence() {
    const token = getToken();
    const summary = evidenceText.trim();
    if (!token || summary.length < 2) return;
    setBusy(true);
    try {
      await apiFetch("/api/v1/candidates/me/career-evidence/items", {
        method: "POST", body: JSON.stringify({
          evidence_type: "achievement", title: summary.slice(0, 300), summary, claim_kind: "CANDIDATE_CONFIRMED",
        }),
      }, token);
      setNeedsEvidence(false);
      setEvidenceText("");
      setError("");
    } catch { setError(t("applicationStudio.actionFailed")); }
    finally { setBusy(false); }
  }

  async function approve(kind: keyof Drafts) {
    const token = getToken();
    const draft = drafts?.[kind];
    if (!token || !draft) return;
    setBusy(true);
    setError("");
    try {
      await apiFetch(`${path}/approve`, {
        method: "POST", body: JSON.stringify({ artifact_type: kind, artifact_id: draft.id, approved: true }),
      }, token);
      setRevision((n) => n + 1);
    } catch { setError(t("applicationStudio.actionFailed")); }
    finally { setBusy(false); }
  }

  return <section className="space-y-2">
    {hasLegacyExample && (!drafts?.cv || !drafts?.cover) && <p className="text-sm">{pl
      ? "Wcześniejszy szkic zawierał przykład demonstracyjny. Przygotuj nowy na podstawie własnego doświadczenia."
      : "An earlier draft contained a demo example. Prepare a new draft using your own experience."}</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}{" "}
      {!drafts && <button className="underline" onClick={() => { setError(""); setRevision((n) => n + 1); }}>{t("applicationStudio.refresh")}</button>}
    </p>}
    {needsEvidence && <div>
      <label className="block text-sm">{pl ? "Co zrobiłeś lub zrobiłaś w pracy?" : "What did you accomplish at work?"}
        <textarea className="twin-input w-full" value={evidenceText} maxLength={4000} onChange={(e) => setEvidenceText(e.target.value)} />
      </label>
      <button className="twin-link underline" disabled={busy || evidenceText.trim().length < 2} onClick={() => void confirmEvidence()}>
        {pl ? "Potwierdzam i zapisuję ten przykład" : "Confirm and save this example"}
      </button>
    </div>}
    {drafts && (!drafts.cv || !drafts.cover) &&
      <button className="twin-btn-solid" disabled={busy} onClick={() => void prepare()}>{t("applicationStudio.prepare")}</button>}
    {(["cv", "cover"] as const).map((kind) => {
      const draft = drafts?.[kind];
      if (!draft) return null;
      return <div key={kind} className="rounded border border-[var(--twin-border)] p-3">
        <h3 className="font-medium">{kind === "cv" ? "CV" : (pl ? "List motywacyjny" : "Cover letter")}</h3>
        {kind === "cv" ? <ul>{drafts?.cv?.body.bullets?.map((b, i) => <li key={i}>{b.text}</li>)}</ul> :
          <p className="whitespace-pre-line">{drafts?.cover?.body_text}</p>}
        {draft.approved ? <p>{pl ? "Zatwierdzono" : "Approved"}</p> :
          <button type="button" className="twin-link underline" disabled={busy} onClick={() => void approve(kind)}>
            {pl ? "Zatwierdź ten szkic" : "Approve this draft"}
          </button>}
      </div>;
    })}
  </section>;
}
