import { proxyOpsAdmin } from "@/lib/proxy-ops-admin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return proxyOpsAdmin(req, "/api/v1/admin/candidate-activation");
}
