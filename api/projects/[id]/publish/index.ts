import { randomUUID } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { readDb, writeDb } from "../../../_lib/db";
import { publishToTonStorage } from "../../../_lib/ton";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const projectId = String(req.query.id || "");

  const db = await readDb();
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) return res.status(404).json({ error: "Project not found" });

  const now = new Date().toISOString();
  const release = {
    id: randomUUID(),
    projectId: project.id,
    bagId: "",
    status: "queued" as const,
    tonStorageUrl: "",
    createdAt: now,
    updatedAt: now
  };
  db.releases.unshift(release);
  await writeDb(db);

  try {
    const published = publishToTonStorage(project.html);
    const db2 = await readDb();
    const idx = db2.releases.findIndex((r) => r.id === release.id);
    if (idx === -1) return res.status(500).json({ error: "Release not found" });
    db2.releases[idx] = {
      ...db2.releases[idx],
      bagId: published.bagId,
      tonStorageUrl: published.tonStorageUrl,
      status: "uploaded",
      updatedAt: new Date().toISOString()
    };
    await writeDb(db2);
    return res.status(201).json(db2.releases[idx]);
  } catch (error) {
    const db3 = await readDb();
    const idx = db3.releases.findIndex((r) => r.id === release.id);
    if (idx !== -1) {
      db3.releases[idx] = {
        ...db3.releases[idx],
        status: "failed",
        error: error instanceof Error ? error.message : "Publish failed",
        updatedAt: new Date().toISOString()
      };
      await writeDb(db3);
      return res.status(500).json(db3.releases[idx]);
    }
    return res.status(500).json({ error: "Publish failed" });
  }
}
