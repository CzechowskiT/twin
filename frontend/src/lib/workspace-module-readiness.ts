import { apiFetch, ApiResponseError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import {
  KYC_CONFIGURED_API_PATH,
  TRUST_LIVE_BUNDLE_API_PATH,
} from "@/lib/candidate-trust-live";
import type { MarketingPersona } from "@/lib/marketing-persona";
import {
  fetchWorkspaceRoute,
  readWorkspaceAccess,
} from "@/lib/recruiter-inbox";
import { fetchPublicHealthJson } from "@/lib/public-health-client";

export const INVESTOR_CHECKS_PATH =
  "/api/v1/platform/wave4/hard-live/evidence?persona=platform&wave=4";
type Probe =
  | "privacy"
  | "kyc"
  | "referrals"
  | "queue"
  | "digest"
  | "radar"
  | "pool"
  | "calendar"
  | "ats"
  | "company"
  | "pipeline"
  | "roles"
  | "companyPool"
  | "shared"
  | "checks"
  | "health";
export const accountModuleProbes: Record<string, Probe[]> = {
  candidate_identity: ["kyc"],
  candidate_trust: ["privacy"],
  candidate_control_center: ["privacy"],
  candidate_export_preview: ["privacy"],
  candidate_correction_request: ["privacy"],
  candidate_identity_verification: ["privacy", "kyc"],
  candidate_data_portability: ["privacy"],
  candidate_revoke_delete: ["privacy"],
  candidate_trust_audit_export: ["privacy"],
  candidate_consent_receipt: ["privacy"],
  candidate_trust_overview: ["privacy"],
  candidate_referrals: ["referrals"],
  recruiter_trust_review_queue: ["queue"],
  recruiter_daily_cockpit: ["queue", "digest"],
  recruiter_talent_radar: ["radar"],
  recruiter_talent_radar_digest: ["digest"],
  recruiter_talent_pool: ["pool"],
  recruiter_talent_pool_import: ["pool"],
  recruiter_integrations: ["ats"],
  recruiter_calendar: ["calendar"],
  company_dashboard: ["company"],
  company_roles: ["roles"],
  company_pipeline: ["pipeline"],
  company_candidate_trust_summary: ["shared"],
  company_hiring_cockpit: ["company", "pipeline"],
  company_hiring_command_center: ["company", "pipeline"],
  company_talent_pool: ["companyPool"],
  company_integrations: ["ats"],
  investor_product_proof: ["checks"],
  investor_metrics: ["health"],
};
export type ModuleReadiness = "checking" | "live" | "needs_setup" | "not_live";
type Payload = Record<string, unknown>;
const tenantReads = {
  queue: ["/api/recruiter/trust-review-queue", "items"],
  digest: ["/api/recruiter/talent-radar/digest", "sections"],
  radar: ["/api/recruiter/talent-radar", "suggestions"],
  pool: ["/api/recruiter/talent-pool", "items"],
  calendar: ["/api/recruiter/calendar/interviews", "holds"],
  company: ["/api/company/dashboard", "roles_total"],
  pipeline: ["/api/company/pipeline", "roles"],
  roles: ["/api/company/roles", "items"],
  companyPool: ["/api/company/talent-pool", "summary"],
  shared: ["/api/company/wave3/trust-summary", "subjects"],
} as const;

export async function readModuleReadiness(
  persona: MarketingPersona,
  signal: AbortSignal,
): Promise<Record<string, ModuleReadiness>> {
  const account = getToken();
  const session = readWorkspaceAccess();
  const entries = Object.entries(accountModuleProbes).filter(([id]) =>
    id.startsWith(`${persona}_`),
  );
  async function check(probe: Probe): Promise<ModuleReadiness> {
    try {
      if (probe in tenantReads) {
        if (!session.token || !session.companySlug) return "needs_setup";
        const [path, field] = tenantReads[probe as keyof typeof tenantReads];
        const query = new URLSearchParams({
          company_slug: session.companySlug,
        });
        const res = await fetchWorkspaceRoute(
          fetch,
          session.token,
          `${path}?${query}`,
          { signal },
        );
        if (!res.ok)
          return res.status === 401 || res.status === 403
            ? "needs_setup"
            : "not_live";
        const data = (await res.json()) as Payload;
        if (
          data.company_slug != null &&
          data.company_slug !== session.companySlug
        )
          return "not_live";
        return data[field] != null ? "live" : "not_live";
      }
      if (!account) return "needs_setup";
      const opts = { signal, preserveSessionOnUnauthorized: true };
      if (probe === "health")
        return (await fetchPublicHealthJson<Payload>()).db_ok === true
          ? "live"
          : "not_live";
      if (probe === "privacy") {
        const bundle = await apiFetch<Payload>(
          TRUST_LIVE_BUNDLE_API_PATH,
          opts,
          account,
        );
        return bundle.source === "live" &&
          bundle.demo_fixture === false &&
          typeof bundle.candidate_id === "number"
          ? "live"
          : "not_live";
      }
      if (probe === "kyc") {
        const config = await apiFetch<Payload>(
          KYC_CONFIGURED_API_PATH,
          opts,
          account,
        );
        if (config.configured !== true) return "needs_setup";
        const status = await apiFetch<Payload>(
          "/api/v1/kyc/status",
          opts,
          account,
        );
        return status.identity_verified_at && status.latest_conversation_id
          ? "live"
          : "needs_setup";
      }
      if (probe === "ats") {
        const data = await apiFetch<{
          oauth_connections: { status: string; oauth_available: boolean }[];
        }>("/api/v1/integrations/ats/setup", opts, account);
        return data.oauth_connections.some(
          (c) => c.oauth_available === true && c.status === "connected",
        )
          ? "live"
          : "needs_setup";
      }
      if (probe === "checks")
        return Array.isArray(
          (await apiFetch<Payload>(INVESTOR_CHECKS_PATH, opts, account)).items,
        )
          ? "live"
          : "not_live";
      const referral = await apiFetch<Payload>(
        "/api/v1/referrals/me",
        opts,
        account,
      );
      return typeof referral.referral_public_token === "string"
        ? "live"
        : "not_live";
    } catch (error) {
      if (
        probe === "privacy" &&
        error instanceof ApiResponseError &&
        error.status === 404
      ) {
        return "needs_setup";
      }
      return "not_live";
    }
  }
  const probes = [...new Set(entries.flatMap(([, needed]) => needed))];
  const states = new Map(
    await Promise.all(probes.map(async (p) => [p, await check(p)] as const)),
  );
  return Object.fromEntries(
    entries.map(([id, needed]) => {
      const values = needed.map((p) => states.get(p));
      return [
        id,
        values.includes("not_live")
          ? "not_live"
          : values.includes("needs_setup")
            ? "needs_setup"
            : "live",
      ];
    }),
  );
}
