// GitHub-backed ledger store with compare-and-swap: the ledger lives as ledger.json on branch `dwie-ledger`, and a
// write is a new commit whose parent must still be the branch head. The ref update is fast-forward only
// (force: false), so a concurrent writer makes it fail with HTTP 422, and the Ledger re-reads and retries.
// Needs a token with contents:write (GITHUB_TOKEN in Actions). Without one, reading fails and the run fails closed.
const API = 'https://api.github.com';

export class GitHubStore {
  constructor({ repo = process.env.GITHUB_REPOSITORY || 'dennisp5-alt/seq-radar-warnings-mcp', branch = 'dwie-ledger', token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN, fetchImpl = fetch } = {}) {
    if (!token) throw new Error('no GitHub token: the ledger cannot be reached, so nothing may run');
    Object.assign(this, { repo, branch, token, fetchImpl });
  }
  async _api(method, path, body) {
    const r = await this.fetchImpl(`${API}/repos/${this.repo}${path}`, { method, headers: { authorization: `Bearer ${this.token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'dwie-ledger' }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text();
    return { status: r.status, json: text ? JSON.parse(text) : null };
  }
  async read() {
    const ref = await this._api('GET', `/git/ref/heads/${this.branch}`);
    if (ref.status !== 200) throw new Error(`ledger branch unreadable (HTTP ${ref.status})`);
    const sha = ref.json.object.sha;
    const c = await this._api('GET', `/contents/ledger.json?ref=${sha}`);
    if (c.status !== 200) throw new Error(`ledger file unreadable (HTTP ${c.status})`);
    return { doc: JSON.parse(Buffer.from(c.json.content, 'base64').toString('utf8')), rev: sha };
  }
  async write(doc, parentRev, message = 'ledger update') {
    const parent = await this._api('GET', `/git/commits/${parentRev}`);
    if (parent.status !== 200) throw new Error(`parent commit unreadable (HTTP ${parent.status})`);
    const blob = await this._api('POST', '/git/blobs', { content: JSON.stringify(doc, null, 1), encoding: 'utf-8' });
    const tree = await this._api('POST', '/git/trees', { base_tree: parent.json.tree.sha, tree: [{ path: 'ledger.json', mode: '100644', type: 'blob', sha: blob.json.sha }] });
    const commit = await this._api('POST', '/git/commits', { message: `DWIE ledger: ${message}`, tree: tree.json.sha, parents: [parentRev] });
    if (![blob, tree, commit].every(x => x.status === 201)) throw new Error('could not create the ledger commit');
    const upd = await this._api('PATCH', `/git/refs/heads/${this.branch}`, { sha: commit.json.sha, force: false });
    if (upd.status === 200) return { ok: true, rev: commit.json.sha };
    if (upd.status === 422 || upd.status === 409) return { ok: false, conflict: true };
    throw new Error(`ledger ref update failed (HTTP ${upd.status})`);
  }
}
