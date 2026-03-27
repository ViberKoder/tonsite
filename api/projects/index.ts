import { randomUUID } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { readDb, writeDb } from "../_lib/db";

const createSchema = z.object({
  name: z.string().min(2),
  domain: z.string().min(3),
  ownerAddress: z.string().min(10),
  html: z.string().min(1)
});

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === "GET") {
    const db = await readDb();
    return res.status(200).json({ items: db.projects });
  }

  if (req.method === "POST") {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const db = await readDb();
    const now = new Date().toISOString();
    const project = {
      id: randomUUID(),
      name: parsed.data.name,
      domain: parsed.data.domain,
      ownerAddress: parsed.data.ownerAddress,
      html: parsed.data.html,
      createdAt: now,
      updatedAt: now
    };
    db.projects.unshift(project);
    await writeDb(db);
    return res.status(201).json(project);
  }

  return res.status(405).json({ error: "Method not allowed" });
}
