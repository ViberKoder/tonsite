import { createHash } from "node:crypto";

export function publishToTonStorage(html: string) {
  const bagId = createHash("sha256").update(html).digest("hex");
  return {
    bagId,
    tonStorageUrl: `ton://storage/${bagId}`
  };
}

export function buildDnsTxHash(domain: string, bagId: string, walletAddress: string) {
  return createHash("sha256").update(`${domain}:${bagId}:${walletAddress}`).digest("hex");
}
