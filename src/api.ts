export type Project = {
  id: string;
  name: string;
  domain: string;
  ownerAddress: string;
  html: string;
  createdAt: string;
  updatedAt: string;
};

export type Release = {
  id: string;
  projectId: string;
  bagId: string;
  status: "queued" | "uploading" | "uploaded" | "dns_pending" | "live" | "failed";
  tonStorageUrl: string;
  dnsDomain?: string;
  dnsTxHash?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
};

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: unknown };
  if (!res.ok) {
    const message = typeof data.error === "string" ? data.error : "Request failed";
    throw new Error(message);
  }
  return data;
}

const API_BASE =
  (import.meta as any).env?.VITE_API_BASE_URL ? String((import.meta as any).env?.VITE_API_BASE_URL) : "";

function apiPath(p: string) {
  return `${API_BASE}${p}`;
}

export async function getProjects() {
  return parseJson<{ items: Project[] }>(await fetch(apiPath("/api/projects")));
}

export async function createProject(payload: {
  name: string;
  domain: string;
  ownerAddress: string;
  html: string;
}) {
  return parseJson<Project>(
    await fetch(apiPath("/api/projects"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    })
  );
}

export async function updateProject(projectId: string, payload: Partial<Pick<Project, "name" | "domain" | "html">>) {
  return parseJson<Project>(
    await fetch(apiPath(`/api/projects/${projectId}`), {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    })
  );
}

export async function publishProject(projectId: string) {
  return parseJson<Release>(
    await fetch(apiPath(`/api/projects/${projectId}/publish`), {
      method: "POST"
    })
  );
}

export async function getProjectReleases(projectId: string) {
  return parseJson<{ items: Release[] }>(await fetch(apiPath(`/api/projects/${projectId}/releases`)));
}

export async function linkProjectDns(projectId: string, releaseId: string, walletAddress: string) {
  return parseJson<Release>(
    await fetch(apiPath(`/api/projects/${projectId}/link-dns`), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ releaseId, walletAddress })
    })
  );
}
