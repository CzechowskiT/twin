"use client";

import { ProductCheckResults } from "@/components/investor/product-check-results";

import { PersonaWorkspaceGate } from "@/components/persona-workspace-gate";

export default function WorkspaceInvestorProductProofPage() {
  return (
    <PersonaWorkspaceGate allowed={["investor"]} surface="investor">
      <ProductCheckResults />
    </PersonaWorkspaceGate>
  );
}
