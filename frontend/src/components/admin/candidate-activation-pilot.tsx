"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/components/language-provider";

const reasons = {
  incomplete_profile: ["Profil niepełny", "Sprawdź umiejętności, preferowaną rolę i lokalizację.", "Incomplete profile", "Check skills, target role and location."],
  ineligible: ["Profil niezakwalifikowany", "Sprawdź kryteria dopasowania.", "Ineligible profile", "Review matching eligibility."],
  zero_matches: ["Dopasowanie zakończone bez ofert", "Sprawdź dostępne ogłoszenia dla tej roli i lokalizacji.", "No matching listings", "Check available listings for the role and location."],
  worker_unavailable: ["Proces dopasowania niedostępny", "Sprawdź stan kolejki i procesu wykonującego zadania.", "Matching worker unavailable", "Check the queue and worker status."],
  failed: ["Błąd dopasowania", "Sprawdź zapis ostatniej próby przed ponowieniem.", "Matching failed", "Inspect the last attempt before retrying."],
  queued: ["Zlecono dopasowanie", "Sprawdź, czy proces odebrał zadanie.", "Queued", "Check whether the worker picked up the job."],
  running: ["Dopasowanie w toku", "Sprawdź czas trwania ostatniej próby.", "Running", "Check how long the latest attempt has been running."],
  eligible: ["Profil gotowy", "Sprawdź, czy zlecono dopasowanie.", "Profile eligible", "Check whether matching was dispatched."],
  delivery_unconfirmed: ["Zakończono, brak potwierdzenia oferty", "Sprawdź zapis dopasowań.", "Completed, delivery unconfirmed", "Check the saved matches."],
  unknown: ["Brak potwierdzonej przyczyny", "Sprawdź historię dopasowań tej osoby.", "Cause unknown", "Review this candidate’s matching history."],
};

type Pilot = {
  window_days: number;
  feedback_24h: { mature_signups: number; useful: number; unrated: number; rated_without_confirmed_useful: number;
    observation_pending: number; unclassified_accounts: number; rate: number | null };
  waiting: { total: number; offset: number; limit: number; rows: { user_id: number; waiting_minutes: number; reason: string }[] };
};

export function CandidateActivationPilot({ token }: { token: string }) {
  const { locale } = useTranslation();
  const pl = locale === "pl";
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState<Pilot | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const response = await fetch(`/api/ops-admin/candidate-activation?days=30&offset=${offset}`, {
          headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const data: Pilot = await response.json();
        if (!controller.signal.aborted) { setResult(data); setError(false); }
      } catch {
        if (!controller.signal.aborted) { setResult(null); setError(true); }
      }
    }
    void read();
    return () => controller.abort();
  }, [token, offset]);

  if (error) return <p role="alert" className="mt-6">{pl ? "Nie udało się wczytać danych pilotażu." : "Could not load pilot metrics."}</p>;
  if (!result || result.waiting.offset !== offset) return <p role="status" className="mt-6">{pl ? "Wczytywanie danych pilotażu…" : "Loading pilot metrics…"}</p>;
  const m = result.feedback_24h;
  const q = result.waiting;
  return (
    <section className="mt-8 space-y-3">
      <h2 className="text-lg font-semibold">{pl ? "Czy kandydat dostał przydatną ofertę w ciągu 24 godzin?" : "Did the candidate find a useful match within 24 hours?"}</h2>
      <p className="text-xl font-semibold">{m.rate === null ? (pl ? "Brak rejestracji z pełnymi 24 godzinami obserwacji" : "No signups with a full 24 hours of observation") :
        `${new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(m.rate)} (${m.useful}/${m.mature_signups})`}</p>
      <p className="twin-muted text-sm">{pl ? "Rejestracje z ostatnich 30 dni. Wynik liczy pierwszą ocenę „Trafne” lub „Chcę aplikować” w ciągu 24 godzin od założenia konta. Historia starszych, nadpisanych ocen może być niepełna." :
        "Signups in the last 30 days. A positive rating or intent to apply must fall within 24 hours of account creation. Older overwritten ratings may be incomplete."}</p>
      <ul className="flex flex-wrap gap-x-6 text-sm">
        <li>{pl ? "Bez oceny" : "Unrated"} · {m.unrated}</li>
        <li>{pl ? "Ocenili, brak potwierdzonej przydatności" : "Rated without confirmed usefulness"} · {m.rated_without_confirmed_useful}</li>
        <li>{pl ? "Od rejestracji minęło mniej niż 24 h" : "Under 24h since signup"} · {m.observation_pending}</li>
        {m.unclassified_accounts > 0 && <li>{pl ? "Konta poza potwierdzoną grupą kandydatów" : "Accounts outside the identified candidate cohort"} · {m.unclassified_accounts}</li>}
      </ul>
      <h3 className="pt-4 font-semibold">{pl ? "Osoby po ukończeniu profilu oczekujące na pierwszą ofertę" : "Onboarded candidates waiting for their first match"} · {q.total}</h3>
      {q.total === 0 ? <p className="text-sm">{pl ? "Kolejka jest pusta." : "The queue is empty."}</p> : (
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr>{(pl ? ["Kandydat", "Czas oczekiwania", "Ostatni stan", "Co sprawdzić"] : ["Candidate", "Time waiting", "Last known state", "Next check"]).map((label) => <th className="p-2" key={label}>{label}</th>)}</tr></thead>
          <tbody>{q.rows.map((row) => {
            const copy = reasons[row.reason as keyof typeof reasons] ?? reasons.unknown;
            const minutes = row.waiting_minutes;
            return <tr key={row.user_id} className="border-t border-[var(--twin-border)]">
              <td className="p-2">#{row.user_id}</td><td className="p-2">{Math.floor(minutes / 60)} h {minutes % 60} min</td>
              <td className="p-2">{copy[pl ? 0 : 2]}</td><td className="p-2">{copy[pl ? 1 : 3]}</td>
            </tr>;
          })}</tbody>
        </table></div>
      )}
      <div className="flex gap-4 text-sm">
        {offset > 0 && <button className="twin-link underline" onClick={() => setOffset(Math.max(0, offset - q.limit))}>{pl ? "Poprzednie" : "Previous"}</button>}
        {offset + q.rows.length < q.total && <button className="twin-link underline" onClick={() => setOffset(offset + q.limit)}>{pl ? "Następne" : "Next"}</button>}
      </div>
    </section>
  );
}
