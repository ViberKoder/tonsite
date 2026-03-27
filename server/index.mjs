import http from "node:http";
import { randomUUID, createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { z } from "zod";

const port = Number(process.env.PORT || 8787);
const dataDir = path.resolve(process.cwd(), "server", "data");
const dbPath = path.resolve(dataDir, "db.json");

function ensureDb() {
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
  if (!existsSync(dbPath))
    writeFileSync(dbPath, JSON.stringify({ projects: [], releases: [] }, null, 2), "utf-8");
}

function readDb() {
  ensureDb();
  return JSON.parse(readFileSync(dbPath, "utf-8"));
}

function writeDb(db) {
  ensureDb();
  writeFileSync(dbPath, JSON.stringify(db, null, 2), "utf-8");
}

function sendJson(res, statusCode, obj) {
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8"
  });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(Buffer.from(c)));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    req.on("error", reject);
  });
}

function getRouteMatch(pathname) {
  if (pathname === "/api/health") return { kind: "health" };
  if (pathname === "/api/projects") return { kind: "projects_collection" };
  const releasesMatch = pathname.match(/^\/api\/projects\/([^/]+)\/releases$/);
  if (releasesMatch) return { kind: "project_releases", projectId: releasesMatch[1] };
  const publishMatch = pathname.match(/^\/api\/projects\/([^/]+)\/publish$/);
  if (publishMatch) return { kind: "project_publish", projectId: publishMatch[1] };
  const linkDnsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/link-dns$/);
  if (linkDnsMatch) return { kind: "project_link_dns", projectId: linkDnsMatch[1] };
  const projectPatchMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
  if (projectPatchMatch) return { kind: "project_patch", projectId: projectPatchMatch[1] };
  return { kind: "not_found" };
}

const createProjectSchema = z.object({
  name: z.string().min(2),
  domain: z.string().min(3),
  ownerAddress: z.string().min(10),
  html: z.string().min(1)
});

const updateProjectSchema = z.object({
  name: z.string().min(2).optional(),
  domain: z.string().min(3).optional(),
  html: z.string().min(1).optional()
});

const linkDnsSchema = z.object({
  releaseId: z.string().min(1),
  walletAddress: z.string().min(10)
});

function fallbackBagId(html) {
  // Stable deterministic id for dev/testing. Real bag_id must come from storage-daemon.
  return createHash("sha256").update(html).digest("hex");
}

function publishToTonStorage({ projectId, html }) {
  const daemonPath = process.env.STORAGE_DAEMON_BIN;
  if (!daemonPath) {
    const bagId = fallbackBagId(html);
    return {
      bagId,
      tonStorageUrl: `ton://storage/${bagId}`
    };
  }

  const os = process.platform === "win32" ? "win" : "unix";
  const tmpRoot = os === "win" ? process.env.TEMP || "C:\\Temp" : "/tmp";
  const workDir = path.join(tmpRoot, `ton-site-${projectId}-${randomUUID()}`);
  const indexPath = path.join(workDir, "index.html");
  if (!existsSync(workDir)) mkdirSync(workDir, { recursive: true });
  writeFileSync(indexPath, html, "utf-8");

  const createRes = spawnSync(
    daemonPath,
    ["create", indexPath, "-d", `TON Site release ${projectId}`],
    { encoding: "utf-8" }
  );

  if (createRes.status !== 0) {
    throw new Error(createRes.stderr || "Failed to create TON bag with storage-daemon");
  }

  const output = `${createRes.stdout}\n${createRes.stderr}`.trim();
  const match = output.match(/[a-f0-9]{64}/i);
  if (!match) throw new Error("Could not parse bag_id from storage-daemon output");

  const bagId = match[0].toLowerCase();
  return { bagId, tonStorageUrl: `ton://storage/${bagId}` };
}

function linkTonDnsRecord({ domain, bagId, walletAddress }) {
  if (!domain.endsWith(".ton")) throw new Error("TON DNS domain must end with .ton");

  // Placeholder: real TON DNS transaction requires TON wallet transaction builder.
  // This endpoint is intentionally safe (doesn't send any on-chain tx without explicit integration).
  const txHash = createHash("sha256")
    .update(`dns:${domain}:${bagId}:${walletAddress}`)
    .digest("hex");
  return { txHash };
}

const server = http.createServer(async (req, res) => {
  try {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-methods", "GET,POST,PATCH,OPTIONS");
    res.setHeader("access-control-allow-headers", "content-type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }

    const url = new URL(req.url || "/", `http://${req.headers.host}`);
    const { kind, projectId } = getRouteMatch(url.pathname);

    if (kind === "health") {
      return sendJson(res, 200, {
        ok: true,
        service: "ton-sites-builder-api",
        now: new Date().toISOString()
      });
    }

    if (kind === "projects_collection") {
      if (req.method === "GET") {
        const db = readDb();
        return sendJson(res, 200, { items: db.projects });
      }
      if (req.method === "POST") {
        const bodyText = await readBody(req);
        const body = JSON.parse(bodyText || "{}");
        const parsed = createProjectSchema.safeParse(body);
        if (!parsed.success) return sendJson(res, 400, { error: parsed.error.flatten() });

        const db = readDb();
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
        writeDb(db);
        return sendJson(res, 201, project);
      }
    }

    if (kind === "project_patch") {
      if (req.method === "PATCH") {
        const bodyText = await readBody(req);
        const body = JSON.parse(bodyText || "{}");
        const parsed = updateProjectSchema.safeParse(body);
        if (!parsed.success) return sendJson(res, 400, { error: parsed.error.flatten() });

        const db = readDb();
        const projectIndex = db.projects.findIndex((p) => p.id === projectId);
        if (projectIndex === -1) return sendJson(res, 404, { error: "Project not found" });

        const current = db.projects[projectIndex];
        const next = { ...current, ...parsed.data, updatedAt: new Date().toISOString() };
        db.projects[projectIndex] = next;
        writeDb(db);
        return sendJson(res, 200, next);
      }
    }

    if (kind === "project_releases") {
      if (req.method === "GET") {
        const db = readDb();
        const items = db.releases.filter((r) => r.projectId === projectId);
        return sendJson(res, 200, { items });
      }
    }

    if (kind === "project_publish") {
      if (req.method === "POST") {
        const db = readDb();
        const project = db.projects.find((p) => p.id === projectId);
        if (!project) return sendJson(res, 404, { error: "Project not found" });

        const now = new Date().toISOString();
        const release = {
          id: randomUUID(),
          projectId: project.id,
          bagId: "",
          status: "queued",
          tonStorageUrl: "",
          createdAt: now,
          updatedAt: now
        };

        db.releases.unshift(release);
        writeDb(db);

        const dbAfterQueued = readDb();
        const rIdx = dbAfterQueued.releases.findIndex((r) => r.id === release.id);
        if (rIdx === -1) return sendJson(res, 500, { error: "Release not found after create" });

        try {
          dbAfterQueued.releases[rIdx].status = "uploading";
          dbAfterQueued.releases[rIdx].updatedAt = new Date().toISOString();
          writeDb(dbAfterQueued);

          const published = publishToTonStorage({ projectId: project.id, html: project.html });

          const db2 = readDb();
          const rIdx2 = db2.releases.findIndex((r) => r.id === release.id);
          if (rIdx2 !== -1) {
            db2.releases[rIdx2] = {
              ...db2.releases[rIdx2],
              bagId: published.bagId,
              tonStorageUrl: published.tonStorageUrl,
              status: "uploaded",
              updatedAt: new Date().toISOString()
            };
            writeDb(db2);
            return sendJson(res, 201, db2.releases[rIdx2]);
          }

          return sendJson(res, 201, {
            ...release,
            bagId: published.bagId,
            tonStorageUrl: published.tonStorageUrl,
            status: "uploaded"
          });
        } catch (e) {
          const db3 = readDb();
          const rIdx3 = db3.releases.findIndex((r) => r.id === release.id);
          if (rIdx3 !== -1) {
            db3.releases[rIdx3].status = "failed";
            db3.releases[rIdx3].error = e instanceof Error ? e.message : "Publish failed";
            db3.releases[rIdx3].updatedAt = new Date().toISOString();
            writeDb(db3);
            return sendJson(res, 500, db3.releases[rIdx3]);
          }
          return sendJson(res, 500, { error: "Publish failed" });
        }
      }
    }

    if (kind === "project_link_dns") {
      if (req.method === "POST") {
        const bodyText = await readBody(req);
        const body = JSON.parse(bodyText || "{}");
        const parsed = linkDnsSchema.safeParse(body);
        if (!parsed.success) return sendJson(res, 400, { error: parsed.error.flatten() });

        const db = readDb();
        const project = db.projects.find((p) => p.id === projectId);
        if (!project) return sendJson(res, 404, { error: "Project not found" });

        const releaseIndex = db.releases.findIndex(
          (r) => r.id === parsed.data.releaseId && r.projectId === project.id
        );
        if (releaseIndex === -1) return sendJson(res, 404, { error: "Release not found" });
        const release = db.releases[releaseIndex];
        if (!release.bagId) return sendJson(res, 400, { error: "Release is not uploaded yet" });

        try {
          const dns = linkTonDnsRecord({
            domain: project.domain,
            bagId: release.bagId,
            walletAddress: parsed.data.walletAddress
          });
          release.dnsTxHash = dns.txHash;
          release.dnsDomain = project.domain;
          release.status = "live"; // placeholder
          release.updatedAt = new Date().toISOString();
          db.releases[releaseIndex] = release;
          writeDb(db);
          return sendJson(res, 200, release);
        } catch (e) {
          release.status = "failed";
          release.error = e instanceof Error ? e.message : "DNS link failed";
          release.updatedAt = new Date().toISOString();
          db.releases[releaseIndex] = release;
          writeDb(db);
          return sendJson(res, 500, release);
        }
      }
    }

    return sendJson(res, 404, { error: "Not found" });
  } catch (e) {
    return sendJson(res, 500, { error: e instanceof Error ? e.message : "Server error" });
  }
});

server.listen(port, () => {
  console.log(`TON Sites Builder API listening on :${port}`);
});
