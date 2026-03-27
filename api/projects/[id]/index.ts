import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { readDb, writeDb } from "../../_lib/db";

const updateSchema = z.object({
  name: z.string().min(2).optional(),
  domain: z.string().min(3).optional(),
  html: z.string().min(1).optional()
});

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "PATCH") return res.status(405).json({ error: "Method not allowed" });

  const projectId = String(req.query.id || "");
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const db = await readDb();
  const idx = db.projects.findIndex((p) => p.id === projectId);
  if (idx === -1) return res.status(404).json({ error: "Project not found" });

  const next = { ...db.projects[idx], ...parsed.data, updatedAt: new Date().toISOString() };
  db.projects[idx] = next;
  await writeDb(db);
  return res.status(200).json(next);
}
