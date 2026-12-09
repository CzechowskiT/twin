"use client";

import { useTranslation } from "@/components/language-provider";
import { ScrollReveal } from "@/components/marketing/scroll-reveal";
import { useMvpStats } from "@/lib/use-mvp-stats";

export function LandingHomeStats() {
  const { t, locale } = useTranslation();
  const { data: stats, loading } = useMvpStats();
  if (!stats) {
    return (
      <section className="py-4 text-center text-sm text-[var(--twin-muted)]" aria-label={t("home.statsAria")}>
        <p role="status">{t("home.statsAria")} · {loading ? t("common.loading") : t("home.liveCounterUnavailable")}</p>
      </section>
    );
  }

  const format = new Intl.NumberFormat(locale);
  const items = [
    { label: t("home.statJobs"), value: format.format(stats.validated_jobs) },
    { label: t("home.statUsers"), value: format.format(stats.registered_users) },
    { label: t("home.statApps"), value: format.format(stats.total_applications) },
    { label: t("home.statBoards"), value: format.format(stats.job_boards_in_registry) },
  ];

  return (
    <section className="py-4 sm:py-6" aria-label={t("home.statsAria")}>
      <ScrollReveal>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {items.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-[var(--twin-border)]/70 bg-[var(--twin-surface-raised)]/60 px-4 py-5 text-center backdrop-blur-sm"
            >
              <p className="text-2xl font-bold tabular-nums tracking-tight text-[var(--foreground)] sm:text-3xl">
                {item.value}
              </p>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--twin-muted)]">
                {item.label}
              </p>
            </div>
          ))}
        </div>
      </ScrollReveal>
    </section>
  );
}
