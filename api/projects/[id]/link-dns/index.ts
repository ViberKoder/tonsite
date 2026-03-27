import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { readDb, writeDb } from "../../../_lib/db";
import { buildDnsTxHash } from "../../../_lib/ton";

const linkSchema = z.object({
  releaseId: z.string().min(1),
  walletAddress: z.string().min(10)
});

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const projectId = String(req.query.id || "");
  const parsed = linkSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const db = await readDb();
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) return res.status(404).json({ error: "Project not found" });

  const idx = db.releases.findIndex((r) => r.id === parsed.data.releaseId && r.projectId === project.id);
  if (idx === -1) return res.status(404).json({ error: "Release not found" });

  const release = db.releases[idx];
  if (!release.bagId) return res.status(400).json({ error: "Release is not uploaded yet" });

  release.status = "dns_pending";
  release.dnsTxHash = buildDnsTxHash(project.domain, release.bagId, parsed.data.walletAddress);
  release.dnsDomain = project.domain;
  release.status = "live";
  release.updatedAt = new Date().toISOString();
  db.releases[idx] = release;
  await writeDb(db);
  return res.status(200).json(release);
}
