import { ChangeEvent, useEffect, useMemo, useState } from "react";
import { TonConnectButton, useTonWallet } from "@tonconnect/ui-react";
import {
  Project,
  Release,
  createProject,
  getProjectReleases,
  getProjects,
  linkProjectDns,
  publishProject,
  updateProject
} from "./api";

const defaultTemplate = `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>My TON Site</title>
    <style>
      body { font-family: Inter, Arial, sans-serif; margin: 0; background: #0b1020; color: #f5f7ff; }
      .wrap { max-width: 920px; margin: 0 auto; padding: 56px 20px; }
      h1 { font-size: 40px; margin: 0 0 12px; }
      p { font-size: 18px; line-height: 1.6; color: #c8d2ff; }
      a { color: #7dd3fc; text-decoration: none; font-weight: 600; }
      .card { margin-top: 28px; padding: 20px; border-radius: 14px; background: #121a33; border: 1px solid #1e2a55; }
    </style>
  </head>
  <body>
    <main class="wrap">
      <h1>Welcome to my TON Site</h1>
      <p>Edit this template in the builder, publish to TON Storage and bind your .ton domain in one flow.</p>
      <section class="card">
        <p><strong>Contact:</strong> hello@my-ton-site.ton</p>
        <a href="#">Open my product</a>
      </section>
    </main>
  </body>
</html>`;

export default function App() {
  const wallet = useTonWallet();
  const [mode, setMode] = useState<"template" | "custom_html">("template");
  const [templateHtml, setTemplateHtml] = useState(defaultTemplate);
  const [customHtml, setCustomHtml] = useState("");

  const [projectName, setProjectName] = useState("My TON Site");
  const [domain, setDomain] = useState("my-site.ton");

  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>("");

  const [releases, setReleases] = useState<Release[]>([]);

  const [status, setStatus] = useState("Ready");
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isLinking, setIsLinking] = useState(false);

  const htmlSource = mode === "template" ? templateHtml : customHtml;

  const canCreate = !!wallet && projectName.trim().length > 1 && domain.trim().endsWith(".ton");
  const canPublish = !!wallet && !!activeProjectId;
  const latestRelease = releases[0];
  const canLinkDns = !!wallet && !!activeProjectId && !!latestRelease?.bagId;

  const activeProject = useMemo(
    () => projects.find((project) => project.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const previewSrcDoc = useMemo(() => {
    if (!htmlSource.trim()) return "<h2 style='font-family:Arial;padding:20px'>HTML is empty</h2>";
    return htmlSource;
  }, [htmlSource]);

  const syncProjects = async () => {
    const res = await getProjects();
    setProjects(res.items);
    if (!activeProjectId && res.items[0]) {
      setActiveProjectId(res.items[0].id);
      setProjectName(res.items[0].name);
      setDomain(res.items[0].domain);
      setTemplateHtml(res.items[0].html);
      setMode("template");
    }
  };

  const syncReleases = async (projectId: string) => {
    const res = await getProjectReleases(projectId);
    setReleases(res.items);
  };

  useEffect(() => {
    void syncProjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activeProjectId) return;
    void syncReleases(activeProjectId);
  }, [activeProjectId]);

  const handleCreateProject = async () => {
    if (!wallet || !canCreate) return;
    try {
      setIsSaving(true);
      const created = await createProject({
        name: projectName.trim(),
        domain: domain.trim(),
        ownerAddress: wallet.account.address,
        html: htmlSource
      });
      setStatus(`Project created: ${created.name}`);
      await syncProjects();
      setActiveProjectId(created.id);
      await syncReleases(created.id);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Project create failed");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveProject = async () => {
    if (!activeProjectId) return;
    try {
      setIsSaving(true);
      await updateProject(activeProjectId, {
        name: projectName.trim(),
        domain: domain.trim(),
        html: htmlSource
      });
      setStatus("Project saved");
      await syncProjects();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Save failed");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!activeProjectId || !canPublish) return;
    try {
      setIsPublishing(true);
      await handleSaveProject();
      await publishProject(activeProjectId);
      setStatus("Publish started");
      await syncReleases(activeProjectId);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Publish failed");
    } finally {
      setIsPublishing(false);
    }
  };

  const handleLinkDns = async () => {
    if (!activeProjectId || !latestRelease || !wallet || !canLinkDns) return;
    try {
      setIsLinking(true);
      await linkProjectDns(activeProjectId, latestRelease.id, wallet.account.address);
      setStatus("DNS linked (placeholder txHash recorded)");
      await syncReleases(activeProjectId);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "DNS link failed");
    } finally {
      setIsLinking(false);
    }
  };

  const handleSelectProject = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextId = event.target.value;
    setActiveProjectId(nextId);
    const next = projects.find((item) => item.id === nextId);
    if (!next) return;
    setProjectName(next.name);
    setDomain(next.domain);
    setTemplateHtml(next.html);
    setMode("template");
  };

  const handleHtmlUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setMode("custom_html");
    setCustomHtml(text);
    setStatus(`Loaded HTML file: ${file.name}`);
  };

  return (
    <div className="page">
      <header className="topbar">
        <div>
          <h1>TON Sites Builder</h1>
          <p>Build, publish and run real TON Sites with DNS binding.</p>
        </div>
        <TonConnectButton />
      </header>

      <main className="grid">
        <section className="panel">
          <h2>1) Project</h2>
          <div className="field">
            <span>Project</span>
            <select value={activeProjectId} onChange={handleSelectProject}>
              <option value="">Create new project</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name} ({project.domain})
                </option>
              ))}
            </select>
          </div>
          <label className="field">
            Project name
            <input value={projectName} onChange={(e) => setProjectName(e.target.value)} />
          </label>
          <label className="field">
            TON DNS domain
            <input value={domain} onChange={(e) => setDomain(e.target.value)} />
          </label>

          <div className="actions">
            <button disabled={!canCreate || isSaving} onClick={handleCreateProject}>
              {isSaving ? "Saving..." : "Create project"}
            </button>
            <button disabled={!activeProjectId || isSaving} onClick={handleSaveProject}>
              {isSaving ? "Saving..." : "Save changes"}
            </button>
          </div>

          <h2>2) Site Content</h2>
          <div className="tabs">
            <button className={mode === "template" ? "active" : ""} onClick={() => setMode("template")}>
              One-page template
            </button>
            <button
              className={mode === "custom_html" ? "active" : ""}
              onClick={() => setMode("custom_html")}
            >
              Paste custom HTML
            </button>
          </div>
          {mode === "template" ? (
            <textarea
              value={templateHtml}
              onChange={(e) => setTemplateHtml(e.target.value)}
              className="editor"
              spellCheck={false}
            />
          ) : (
            <>
              <label className="field">
                Upload HTML file
                <input type="file" accept=".html,text/html" onChange={handleHtmlUpload} />
              </label>
              <textarea
                placeholder="Paste your full HTML here"
                value={customHtml}
                onChange={(e) => setCustomHtml(e.target.value)}
                className="editor"
                spellCheck={false}
              />
            </>
          )}
        </section>

        <section className="panel">
          <h2>3) Publish and DNS</h2>

          <div className="actions">
            <button disabled={!canPublish || isPublishing} onClick={handlePublish}>
              {isPublishing ? "Publishing..." : "Publish to TON Storage"}
            </button>
            <button disabled={!canLinkDns || isLinking} onClick={handleLinkDns}>
              {isLinking ? "Linking..." : "Link TON DNS"}
            </button>
          </div>

          <div className="result">
            <p>
              <strong>Status:</strong> {status}
            </p>
            <p>
              <strong>Wallet:</strong> {wallet ? wallet.account.address : "Not connected"}
            </p>
            <p>
              <strong>Project:</strong> {activeProject?.name ?? "None selected"}
            </p>
          </div>

          <div className="launch">
            <h3>4) Launch</h3>
            <p>After propagation users open your domain via TON Proxy-compatible clients.</p>
            <code>
              {latestRelease?.status === "live" && latestRelease.dnsDomain
                ? `ton://dns/${latestRelease.dnsDomain}`
                : "Publish and link DNS first"}
            </code>
          </div>

          <div className="release-list">
            <h3>Release history</h3>
            {releases.length === 0 ? (
              <p className="muted">No releases yet</p>
            ) : (
              releases.map((release) => (
                <div key={release.id} className="release-item">
                  <p>
                    <strong>{release.status.toUpperCase()}</strong> -{" "}
                    {new Date(release.createdAt).toLocaleString()}
                  </p>
                  <p>Bag: {release.bagId || "pending"}</p>
                  <p>URL: {release.tonStorageUrl || "pending"}</p>
                  <p>DNS tx: {release.dnsTxHash || "not linked"}</p>
                  {release.error ? <p className="error">Error: {release.error}</p> : null}
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel preview">
          <h2>Live Preview</h2>
          <iframe title="site-preview" srcDoc={previewSrcDoc} sandbox="" />
        </section>
      </main>
    </div>
  );
}

