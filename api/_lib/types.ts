export type Project = {
  id: string;
  name: string;
  domain: string;
  ownerAddress: string;
  html: string;
  createdAt: string;
  updatedAt: string;
};

export type ReleaseStatus =
  | "queued"
  | "uploading"
  | "uploaded"
  | "dns_pending"
  | "live"
  | "failed";

export type Release = {
  id: string;
  projectId: string;
  bagId: string;
  status: ReleaseStatus;
  tonStorageUrl: string;
  dnsDomain?: string;
  dnsTxHash?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
};

export type Db = {
  projects: Project[];
  releases: Release[];
};
