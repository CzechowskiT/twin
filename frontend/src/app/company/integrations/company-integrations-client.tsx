"use client";

import { AtsIntegrationsPanel } from "@/components/recruiter/ats-integrations-panel";
import { CompanyWorkspaceNav } from "@/components/company/company-workspace-nav";
import { useTranslation } from "@/components/language-provider";
import { Shell } from "@/components/ui";

export default function Integrations() {
  const { t } = useTranslation();
  return <Shell wide><CompanyWorkspaceNav /><h1 className="twin-section-title my-3 text-2xl">{t("workspaceModules.companyIntegrationsTitle")}</h1><p className="twin-muted mb-5">{t("hiringDesk.atsLead")}</p><AtsIntegrationsPanel /></Shell>;
}
