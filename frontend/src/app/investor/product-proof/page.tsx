"use client";

import dynamic from "next/dynamic";

const ExecutiveProductProofBoard = dynamic(
  () =>
    import("@/components/investor/executive-product-proof-board").then((m) => m.ExecutiveProductProofBoard),
  { ssr: false },
);

/** The investor layout controls access to this historical product demonstration. */
export default function InvestorProductProofPage() {
  return <ExecutiveProductProofBoard workspace={false} />;
}
