// GitHub sync: pushes the app's data to a private repository and can pull it back.
(function (root) {
  const CFG = "wlp.sync.v1", API = "https://api.github.com";
  const b64 = (s) => btoa(unescape(encodeURIComponent(s)));
  const unb64 = (s) => decodeURIComponent(escape(atob(String(s).replace(/\s/g, ""))));
  const cfg = () => { try { return JSON.parse(localStorage.getItem(CFG) || "null"); } catch (e) { return null; } };
  const setCfg = (c) => { if (c) localStorage.setItem(CFG, JSON.stringify(c)); else localStorage.removeItem(CFG); };
  const call = (c, method, path, body) => fetch(API + path, {
    method,
    headers: Object.assign({ Authorization: "Bearer " + c.token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, body ? { "Content-Type": "application/json" } : {}),
    body: body ? JSON.stringify(body) : undefined,
  });
  const fail = (r) => new Error(r.status === 401 ? "GitHub rejected the token" : r.status === 403 ? "The token cannot write to this repository" : r.status === 404 ? "Repository not found, or the token has no access to it" : "GitHub error " + r.status);

  async function test(c) {
    const r = await call(c, "GET", `/repos/${c.owner}/${c.repo}`);
    if (!r.ok) throw fail(r);
    const j = await r.json();
    if (j.permissions && j.permissions.push === false) throw new Error("The token cannot write to this repository");
    return true;
  }
  async function putFile(c, path, text) {
    const p = `/repos/${c.owner}/${c.repo}/contents/${path}`, branch = c.branch || "main";
    let sha;
    const g = await call(c, "GET", p + "?ref=" + encodeURIComponent(branch));
    if (g.status === 200) sha = (await g.json()).sha;
    else if (g.status !== 404) throw fail(g);
    const body = { message: "Sync " + path + " " + new Date().toISOString().slice(0, 16).replace("T", " "), content: b64(text), branch };
    if (sha) body.sha = sha;
    const r = await call(c, "PUT", p, body);
    if (!r.ok) throw fail(r);
  }
  async function push(c, files) { for (const [path, text] of files) await putFile(c, path, text); }
  async function pull(c) {
    const r = await call(c, "GET", `/repos/${c.owner}/${c.repo}/contents/data/backup.json?ref=${encodeURIComponent(c.branch || "main")}`);
    if (r.status === 404) return null;
    if (!r.ok) throw fail(r);
    return JSON.parse(unb64((await r.json()).content));
  }
  root.Sync = { cfg, setCfg, test, push, pull };
})(typeof window !== "undefined" ? window : globalThis);
