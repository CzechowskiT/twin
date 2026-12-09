"use client";

import { AtsIntegrationsPanel } from "@/components/recruiter/ats-integrations-panel";
import { RecruiterWorkspaceNav } from "@/components/recruiter/recruiter-workspace-nav";
import { useTranslation } from "@/components/language-provider";
import { Shell } from "@/components/ui";

export default function Integrations() {
  const { t } = useTranslation();
  return <Shell wide><RecruiterWorkspaceNav /><h1 className="twin-section-title my-3 text-2xl">{t("workspaceModules.recruiterIntegrationsTitle")}</h1><p className="twin-muted mb-5">{t("hiringDesk.atsLead")}</p><AtsIntegrationsPanel /></Shell>;
}
