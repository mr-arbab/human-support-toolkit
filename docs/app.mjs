import { inspect, analyze, respond, review, toMarkdown, redact, LIMITS } from './core.mjs';

const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; return node; };
const list = (items) => { const ul = el('ul'); ul.append(...(items.length ? items : ['None']).map((i) => el('li', i))); return ul; };
const table = (rows) => { const t = el('table'); for (const row of rows) { const tr = el('tr'); tr.append(...row.map((c) => el('td', String(c)))); t.append(tr); } return t; };
let last = null; // { op, input }

const demo = {
  period: { from: '2026-01-01T00:00:00Z', to: '2026-01-31T23:59:59Z' }, evaluatedAt: '2026-02-01T00:00:00Z',
  tickets: [
    { id: 'DEMO-1', subject: 'Unknown charge', message: 'I see an unauthorized payment on my statement.', createdAt: '2026-01-05T09:00:00Z', firstResponseAt: '2026-01-05T09:10:00Z', status: 'open' },
    { id: 'DEMO-2', subject: 'Export question', message: 'How do I export a monthly report?', createdAt: '2026-01-06T09:00:00Z', firstResponseAt: '2026-01-06T09:20:00Z', resolvedAt: '2026-01-06T10:00:00Z', status: 'resolved', satisfaction: 5 },
    { id: 'DEMO-3', subject: 'Date filters', message: 'How can I filter the report by date range?', createdAt: '2026-01-07T09:00:00Z', status: 'open' },
    { id: 'DEMO-4', subject: 'Sharing', message: 'Is it possible to share a report with a colleague?', createdAt: '2026-01-08T09:00:00Z', firstResponseAt: '2026-01-08T09:30:00Z', status: 'resolved', resolvedAt: '2026-01-08T11:00:00Z' },
    { id: 'DEMO-5', subject: 'Talk to someone', message: 'I need to speak to a real person about my setup.', createdAt: '2026-01-09T09:00:00Z', status: 'open' },
  ],
};

function tickets() {
  const raw = $('input').value;
  if (raw.length > LIMITS.bytes) throw new Error('Input is too large.');
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error('Input is not valid JSON.'); }
  const all = Array.isArray(data) ? data : Array.isArray(data?.tickets) ? data.tickets : [data?.ticket ?? data];
  return { data, all };
}
function run(fn) {
  $('error').textContent = '';
  try { fn(); } catch (error) { $('error').textContent = error.message; }
}
function result(op, input) {
  const out = { inspect, analyze, respond, review }[op](input);
  if (out.status === 'error') throw new Error(out.findings[0].message);
  last = { op, input };
  return out;
}
function refreshSelect() {
  let all = [];
  try { all = tickets().all.slice(0, LIMITS.tickets); } catch { /* shown on action */ }
  $('select').replaceChildren(...all.map((t, i) => { const o = el('option', redact(String(t?.id ?? `#${i + 1}`))); o.value = i; return o; }));
}
function selected() {
  const ticket = tickets().all[Number($('select').value) || 0];
  if (!ticket) throw new Error('Load a ticket first.');
  return ticket;
}
function clearDraft() { $('draft').value = ''; $('quality').replaceChildren(); }
function load(value) {
  $('input').value = value;
  last = null;
  for (const id of ['inspection', 'dashboard', 'queue', 'gaps']) $(id).replaceChildren();
  clearDraft();
  refreshSelect();
}

$('demo').onclick = () => run(() => load(JSON.stringify(demo, null, 2)));
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  if (file.size > LIMITS.bytes) { $('error').textContent = 'File is too large.'; return; }
  load(await file.text());
};
$('input').oninput = refreshSelect;
$('select').onchange = clearDraft;

$('inspect').onclick = () => run(() => {
  const r = result('inspect', { ticket: selected() }).results;
  $('inspection').replaceChildren(
    el('p', `${r.ticketId} · ${r.category} · ${r.suggestedPriority}`),
    el('p', r.escalation.required ? `Human escalation required: ${r.escalation.team}` : 'No mandatory escalation rule matched', r.escalation.required ? 'flag' : ''),
    list(r.escalation.reasons.map((reason, i) => `${reason} — evidence: ${r.escalation.evidence[i]}`)),
    el('p', `Information needed: ${r.escalation.informationNeeded.join('; ') || 'none listed'}`),
    el('p', `Next action: ${r.recommendedNextAction}`),
  );
});

$('analyze').onclick = () => run(() => {
  const { data, all } = tickets();
  const r = result('analyze', Array.isArray(data?.tickets) ? data : all).results;
  const pct = (x) => (x.percent === null ? 'UNKNOWN' : `${x.percent}% (${x.numerator}/${x.denominator})`);
  const mins = (x) => (x.sampleSize ? `avg ${x.average} / median ${x.median} min (n=${x.sampleSize})` : 'UNKNOWN');
  $('dashboard').replaceChildren(
    table([['Total tickets', r.totalTickets], ['Open / resolved / unknown', `${r.status.open} / ${r.status.resolved} / ${r.status.unknown}`],
      ['Resolution rate', pct(r.resolutionRate)], ['Escalation rate', pct(r.escalation.rate)], ['First response', mins(r.firstResponseMinutes)],
      ['Resolution time', mins(r.resolutionMinutes)], ['Satisfaction', `${r.satisfaction.average} (n=${r.satisfaction.sampleSize})`], ['Outside period', r.excludedOutsidePeriod]]),
    el('h3', 'Categories'), table(Object.entries(r.categories)),
    el('h3', 'Suggested priorities'), table(Object.entries(r.priorities)),
    el('h3', 'Missing information'), table(Object.entries(r.missingInformation)),
    el('h3', 'Invalid values'), table(Object.entries(r.invalidValues)),
  );
  $('queue').replaceChildren(list(r.escalationQueue.map((q) => `${q.urgency} · ${q.ticketId} · ${q.team} · ${q.reasons.join(', ')} (${q.state})`)));
  $('gaps').replaceChildren(
    el('h3', 'Repeated categories'), list(r.repeatedCategories.map((c) => `${c.category}: ${c.count}`)),
    el('h3', 'Candidate knowledge gaps'), list(r.knowledgeGaps.map((g) => `${g.category} (${g.tickets}): ${g.note}`)),
    el('h3', 'Improvement plan'), list(r.improvementPlan),
  );
});

$('respond').onclick = () => run(() => {
  const r = result('respond', { ticket: selected() }).results;
  $('draft').value = r.draft;
  $('quality').replaceChildren(el('p', r.mandatoryHumanReview ? 'Mandatory human review. Not approved.' : 'Not approved. Review before sending.', 'flag'));
});
$('review').onclick = () => run(() => {
  const out = result('review', { ticket: selected(), draft: $('draft').value });
  $('quality').replaceChildren(
    el('p', `${out.results.issueCount} issue(s) flagged. Human approval is still required.`, 'flag'),
    list(out.findings.map((f) => `${f.severity}: ${f.message}${f.evidence.length ? ` — "${f.evidence.join('", "')}"` : ''}`)),
  );
});

function exported() {
  if (!last) throw new Error('Run an inspection, analysis, draft or review first.');
  const include = $('include').checked;
  const input = ['inspect', 'analyze'].includes(last.op)
    ? { ...(Array.isArray(last.input) ? { tickets: last.input } : last.input), includeMessages: include }
    : last.input;
  const out = { inspect, analyze, respond, review }[last.op](input);
  if (last.op === 'respond') out.results.draft = redact($('draft').value);
  return out;
}
async function copy(text) {
  await navigator.clipboard.writeText(text);
  $('status').textContent = 'Copied.';
}
$('copy').onclick = () => run(() => { copy(toMarkdown(exported())).catch(() => { $('status').textContent = 'Copy failed.'; }); });
$('copy-draft').onclick = () => { copy($('draft').value).catch(() => { $('status').textContent = 'Copy failed.'; }); };
for (const button of document.querySelectorAll('[data-export]')) {
  button.onclick = () => run(() => {
    const type = button.dataset.export;
    const out = exported();
    const body = type === 'md' ? toMarkdown(out) : JSON.stringify(out, null, 2);
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/plain' }));
    a.download = `support-report.${type}`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
}
