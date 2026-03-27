import { kv } from "@vercel/kv";
import { Db } from "./types";

const DB_KEY = "tonsite:db:v1";

const emptyDb: Db = {
  projects: [],
  releases: []
};

export async function readDb(): Promise<Db> {
  const db = await kv.get<Db>(DB_KEY);
  return db ?? emptyDb;
}

export async function writeDb(db: Db): Promise<void> {
  await kv.set(DB_KEY, db);
}
