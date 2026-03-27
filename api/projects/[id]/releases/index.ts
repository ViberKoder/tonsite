import type { VercelRequest, VercelResponse } from "@vercel/node";
import { readDb } from "../../../_lib/db";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const projectId = String(req.query.id || "");
  const db = await readDb();
  const items = db.releases.filter((r) => r.projectId === projectId);
  return res.status(200).json({ items });
}
