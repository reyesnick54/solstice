// P9.9 civic explorer pages. Read-only. Every value is rendered as escaped text; responses are
// cip.api_envelope.v1 bodies that the "Verify" buttons check in the browser (civic-verify.js).
import { verifyEnvelope, verifyInclusion } from '/civic-verify.js';

const app = document.getElementById('app');
const nav = [...document.querySelectorAll('#civic-nav button')];

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function pre(value) {
  return `<pre>${esc(JSON.stringify(value, null, 2))}</pre>`;
}

async function get(path) {
  const response = await fetch(path, { headers: { accept: 'application/json' } });
  return { status: response.status, body: await response.json() };
}

function envelopeMeta(body) {
  if (!body || body.schema !== 'cip.api_envelope.v1') return '';
  return `<p class="live">dataState=${esc(body.dataState)} networkState=${esc(body.networkState)} asOf=${esc(body.asOf)} mode=${esc(body.mode)} labels=${esc((body.labels ?? []).join(','))}</p>`;
}

function outcomeLine(label, outcome) {
  return `<li class="${outcome.ok ? 'ok' : 'fail'}">${esc(label)}: ${outcome.ok ? 'VERIFIED' : 'FAILED'} — ${esc(outcome.reason)}</li>`;
}

let capabilities = { pages: [], production: true, defaultClaimId: '' };

async function renderSubjects() {
  const { body } = await get('/v1/civic/subjects');
  const rows = [...(body.data?.subjects ?? [])].sort((a, b) => (a.subjectNodeId < b.subjectNodeId ? -1 : a.subjectNodeId > b.subjectNodeId ? 1 : 0));
  app.innerHTML = `
    <h2>Institutions</h2>
    <p class="notice">Alphabetical. Not a ranking. No scores or measures are shown.</p>
    ${envelopeMeta(body)}
    <ul class="subjects">${rows.map((r) => `<li><code>${esc(r.subjectNodeId)}</code></li>`).join('')}</ul>
  `;
}

async function renderClaim(claimId = capabilities.defaultClaimId) {
  app.innerHTML = `
    <h2>Claim</h2>
    <form id="claim-form"><input id="claim-id" maxlength="200" value="${esc(claimId)}" /><button type="submit">Open</button></form>
    <div id="claim-body">Loading…</div>`;
  document.getElementById('claim-form').addEventListener('submit', (event) => {
    event.preventDefault();
    void renderClaim(document.getElementById('claim-id').value.trim());
  });
  const id = encodeURIComponent(claimId);
  const [claim, gate, rebuttals] = await Promise.all([
    get(`/v1/civic/claims/${id}`),
    get(`/v1/civic/claims/${id}/gate`),
    get(`/v1/civic/claims/${id}/rebuttals`),
  ]);
  const target = document.getElementById('claim-body');
  target.innerHTML = `
    ${envelopeMeta(claim.body)}
    <button id="verify-claim">Verify</button>
    <ul id="verify-results"></ul>
    <h3>Dossier</h3>${pre(claim.body.data ?? claim.body)}
    <h3>Gate decision</h3>${pre(gate.body.data ?? gate.body)}
    <h3>Right of reply</h3>${pre(rebuttals.body.data ?? rebuttals.body)}`;
  document.getElementById('verify-claim').addEventListener('click', async () => {
    const results = [];
    for (const [label, response] of [['dossier envelope', claim], ['gate decision envelope', gate], ['rebuttals envelope', rebuttals]]) {
      if (response.status === 200) results.push(outcomeLine(label, await verifyEnvelope(response.body)));
    }
    document.getElementById('verify-results').innerHTML = results.join('');
  });
}

async function renderInclusion() {
  const anchors = await get('/v1/civic/anchors');
  const roots = anchors.body.anchoredRoots ?? [];
  app.innerHTML = `
    <h2>Inclusion checker</h2>
    <p>Checks a leaf against an evidence batch root in your browser, then checks that the root was anchored on chain.</p>
    <form id="inclusion-form">
      <label>Batch root <input id="batch-root" maxlength="64" value="${esc(roots[0] ?? '')}" /></label>
      <label>Leaf digest <input id="leaf" maxlength="64" placeholder="64 hex characters (blank: pick the first leaf)" /></label>
      <button type="submit">Check</button>
    </form>
    <ul id="inclusion-results"></ul>`;
  document.getElementById('inclusion-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const root = document.getElementById('batch-root').value.trim();
    let leaf = document.getElementById('leaf').value.trim();
    const out = document.getElementById('inclusion-results');
    if (!leaf) {
      const batch = await get(`/v1/civic/evidence-batches/${encodeURIComponent(root)}`);
      leaf = batch.body.data?.leaves?.[0] ?? '';
    }
    const { status, body } = await get(`/v1/civic/evidence-batches/${encodeURIComponent(root)}?leaf=${encodeURIComponent(leaf)}`);
    if (status !== 200 || !body.data?.inclusionProof) {
      out.innerHTML = `<li class="fail">${esc(body.error?.message ?? 'no proof')}</li>`;
      return;
    }
    const proof = { ...body.data.inclusionProof, leafCount: body.data.leafCount ?? body.data.leaves.length };
    out.innerHTML = [
      outcomeLine('response envelope', await verifyEnvelope(body)),
      outcomeLine(`leaf ${leaf.slice(0, 12)}…`, await verifyInclusion(proof, body.data.batchRoot, roots)),
    ].join('');
  });
}

async function renderEpochs() {
  const { body } = await get('/v1/civic/epochs');
  const events = body.events ?? [];
  app.innerHTML = `
    <h2>Verification epochs</h2>
    <p>Epoch counts are released with differential privacy; no voter, ballot or reward is shown.</p>
    <table><thead><tr><th>Sequence</th><th>Channel</th><th>Payload</th></tr></thead><tbody>
    ${events.map((e) => `<tr><td>${esc(e.data?.sequence)}</td><td>${esc(e.data?.channel)}</td><td><code>${esc(JSON.stringify(e.data?.payload))}</code></td></tr>`).join('')}
    </tbody></table>`;
}

async function renderBoard() {
  const [lenses, decisions] = await Promise.all([get('/v1/civic/lenses'), get('/v1/civic/board-decisions')]);
  app.innerHTML = `
    <h2>Board &amp; lenses</h2>
    <p class="notice">Development build only. Lens specifications and board decisions; no measure results. NOT_A_RANKING.</p>
    <h3>Lenses</h3>${pre(lenses.body.data ?? lenses.body)}
    <h3>Board decisions</h3>${pre(decisions.body.data ?? decisions.body)}`;
}

const pages = { subjects: renderSubjects, claim: () => renderClaim(), inclusion: renderInclusion, epochs: renderEpochs, board: renderBoard };

async function init() {
  capabilities = (await get('/v1/civic/capabilities')).body;
  for (const button of nav) {
    const page = button.dataset.civicPage;
    button.hidden = !(capabilities.pages ?? []).includes(page);
    button.addEventListener('click', () => {
      for (const b of nav) b.setAttribute('aria-current', b === button ? 'page' : 'false');
      void pages[page]();
    });
  }
}

void init();
