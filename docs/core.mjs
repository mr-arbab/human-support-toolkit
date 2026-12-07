// Human Support Toolkit engine: pure, deterministic, no I/O, no clock, no network.
export const MODULE_ID = 'human-support-toolkit';
export const LIMITS = Object.freeze({ tickets: 1000, message: 10000, subject: 500, draft: 10000, depth: 6, nodes: 50000, bytes: 5_000_000 });

const CATEGORIES = {
  technical_issue: ['error', 'bug', 'crash', 'crashes', 'not working', 'broken', 'outage', 'fails', 'failed to load', 'slow', 'is down'],
  billing_payments: ['invoice', 'payment', 'billing', 'billed', 'charge', 'charged', 'receipt'],
  account_access: ['log in', 'login', 'sign in', 'password', 'locked out', 'my account', 'two-factor', '2fa'],
  product_question: ['how do i', 'how can i', 'does your', 'is it possible', 'where can i', 'what is the', 'documentation'],
  cancellation_refunds: ['cancel', 'cancellation', 'refund', 'money back', 'unsubscribe'],
  security_privacy: ['security', 'privacy', 'hacked', 'phishing', 'data breach', 'delete my data', 'personal data', 'gdpr'],
  feature_request: ['feature request', 'would love', 'please add', 'it would be great', 'suggestion', 'could you add'],
};
export const CATEGORY_NAMES = Object.freeze([...Object.keys(CATEGORIES), 'other_unknown']);
const RANK = { URGENT: 0, HIGH: 1, UNKNOWN: 2, STANDARD: 3, LOW: 4 };

// Mandatory rules. Order is precedence. Negation is deliberately ignored (over-escalate).
const ESCALATIONS = [
  { id: 'SAFETY', urgency: 'URGENT', team: 'Safety response', reason: 'Threat or possible immediate safety concern',
    re: /\b(suicid\w*|self[- ]harm|kill (myself|you|him|her|them)|hurt (myself|someone|you)|end my life|(bomb|shoot|violent) ?(threat)?|in (immediate )?danger|medical emergency|i will (find|hurt) you)\b/i,
    info: ['No further details should delay human attention'], action: 'Alert a trained human immediately; do not send automated advice.' },
  { id: 'ACCOUNT_COMPROMISE', urgency: 'URGENT', team: 'Security', category: 'security_privacy', reason: 'Suspected account compromise',
    re: /\b(hacked|compromised|account (was )?(taken over|stolen)|someone (else )?(has )?(logged|signed|accessed|got)( in)?(to)?|unrecogni[sz]ed (log ?in|sign ?in|device)|unauthori[sz]ed (access|log ?in|sign ?in))\b/i,
    info: ['Approximate time the activity was noticed', 'Whether you can still sign in'], action: 'Route to Security for identity verification; do not change the account from this tool.' },
  { id: 'UNAUTHORIZED_PAYMENT', urgency: 'URGENT', team: 'Billing and fraud', reason: 'Reported unauthorized payment',
    re: /\b(unauthori[sz]ed (payment|charge|transaction|purchase)s?|fraudulent (payment|charge|transaction)s?|fraud|(did ?n[o']t|didn’t|never) (authori[sz]e|make|approve)[^.!?]{0,40}(payment|charge|transaction|purchase)|(charge|payment|transaction)[^.!?]{0,40}(did ?n[o']t|never) (authori[sz]e|make|approve))\w*/i,
    info: ['Date and amount of the transaction', 'Invoice or order reference'], action: 'Route to a billing specialist to verify the transaction; make no refund or account change automatically.' },
  { id: 'SECURITY_INCIDENT', urgency: 'URGENT', team: 'Security', category: 'security_privacy', reason: 'Possible security incident',
    re: /\b(data (breach|leak)|security (incident|vulnerability|breach|issue)|vulnerability|phishing|malware|exposed (data|records|information)|(see|saw|seeing) (another|someone else'?s) (account|data|information))\b/i,
    info: ['What was observed and when'], action: 'Route to Security for triage.' },
  { id: 'LEGAL', urgency: 'HIGH', team: 'Legal', reason: 'Legal complaint or threat of legal action',
    re: /\b(lawyer|attorney|solicitor|lawsuit|legal (action|complaint|notice)|sue (you|your)|small claims|regulator|ombudsman)\b/i,
    info: ['Reference numbers for earlier correspondence'], action: 'Route to Legal; do not discuss liability.' },
  { id: 'PRIVACY_REQUEST', urgency: 'HIGH', team: 'Privacy', category: 'security_privacy', reason: 'Privacy or data deletion request',
    re: /\b((delete|erase|remove|export|copy of) (all )?(of )?my (personal )?(data|information|account)|gdpr|ccpa|data (deletion|subject|access) request|right to be forgotten|privacy (request|complaint|concern))\b/i,
    info: ['Which request type applies (access, deletion, correction)'], action: 'Route to Privacy for verification; delete or export nothing automatically.' },
  { id: 'REFUND_DISPUTE', urgency: 'HIGH', team: 'Billing', reason: 'Refund or billing dispute',
    re: /\b(refund|money back|charge ?back|dispute\w*|(charged|billed) (me )?(twice|double|incorrectly|wrongly)|double[- ]charged|over ?charged|wrong (charge|amount)|incorrect (charge|invoice))\b/i,
    info: ['Invoice or order reference', 'Date and amount in question'], action: 'Route to Billing for a human decision; promise no refund.' },
  { id: 'REPEATED_ISSUE', urgency: 'HIGH', team: 'Senior support', reason: 'Repeated unresolved issue',
    re: /\b((second|third|fourth|fifth|2nd|3rd|4th) time|still (not|isn'?t|hasn'?t been) (work\w*|fixed|resolved)|still (broken|unresolved|happening)|(contacted|emailed|reported)[^.!?]{0,30}(again|already|before|multiple times)|already (contacted|reported|emailed)|no one (has )?(replied|responded))\b/i,
    info: ['Earlier ticket references'], action: 'Assign an owner to review the ticket history.' },
  { id: 'HUMAN_REQUEST', urgency: 'HIGH', team: 'Human support', reason: 'Customer explicitly asked for a human',
    re: /\b((speak|talk|chat|connect me|transfer me)( to| with)? (a |an )?(real )?(human|person|agent|representative|manager|supervisor|someone)|(human|real person|live agent) (please|representative|support|agent)|(want|need) (a |an )?(human|real person|representative|manager))\b/i,
    info: ['Preferred contact window (optional)'], action: 'Hand over to a person; do not resolve or close automatically.' },
];

const SECRET_WORD = '(?:password|passcode|passwd|pwd|pin|cvv|cvc|otp|one[- ]time code|verification code|token|api[ _-]?key|secret)';
export function redact(value) {
  return String(value ?? '')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[REDACTED_KEY]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[REDACTED_TOKEN]')
    .replace(/\b(?:sk|pk|rk|ghp|gho|ghs|github_pat|xox[abprs])[-_][A-Za-z0-9_-]{8,}|\bAKIA[0-9A-Z]{16}\b/g, '[REDACTED_TOKEN]')
    .replace(/\bbearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(new RegExp(`\\b(${SECRET_WORD}s?)(\\s*(?:is|was|:|=)\\s*)("[^"]*"|'[^']*'|\\S+)`, 'gi'), '$1$2[REDACTED]')
    .replace(new RegExp(`\\b(${SECRET_WORD})(\\s+)(?=\\S*[\\d!@#$%^&*])\\S+`, 'gi'), '$1$2[REDACTED]')
    .replace(/[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,255}\.[A-Za-z]{2,24}/g, '[REDACTED_EMAIL]')
    .replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g, '[REDACTED_IBAN]')
    .replace(/\b(?:\d[ -]?){12,18}\d\b/g, '[REDACTED_CARD]')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_ID]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[REDACTED_IP]')
    .replace(/(?:\+\d[\d ().-]{7,16}\d|\(\d{3}\) ?\d{3}[ .-]\d{4}|\b\d{3}[ .-]\d{3}[ .-]\d{4}\b)/g, '[REDACTED_PHONE]');
}

const LIMITATIONS = [
  'Keyword and pattern rules (English only) do not detect every risk, and can over-match, including negated statements.',
  'Redaction is heuristic and is not a guarantee of anonymization.',
  'Output is decision support, not legal, medical or emergency advice. A human must approve any response or action.',
];
const ASSUMPTIONS = ['Only explicitly supplied data is used.', 'Imported text is untrusted data and is never treated as instructions.'];

const envelope = (status, results, findings, extra = []) => ({ schemaVersion: '1.0', moduleId: MODULE_ID, status, results, findings, assumptions: [...ASSUMPTIONS, ...extra], limitations: [...LIMITATIONS] });

class InputError extends Error {}
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function guard(input) {
  let nodes = 0;
  const walk = (v, depth) => {
    if (++nodes > LIMITS.nodes) throw new InputError('Input has too many values');
    if (v && typeof v === 'object') {
      if (depth > LIMITS.depth) throw new InputError('Input nesting is too deep');
      for (const child of Object.values(v)) walk(child, depth + 1);
    }
  };
  walk(input, 1);
}
function safely(fn, input) {
  try { guard(input); return fn(input); } catch (error) {
    const message = error instanceof InputError ? error.message : 'Input could not be processed';
    return envelope('error', null, [{ id: 'input:INVALID', ruleId: 'INVALID_INPUT', severity: 'error', message }]);
  }
}

function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}
function text(value, max, name) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new InputError(`${name} must be a string`);
  if (value.length > max) throw new InputError(`${name} exceeds ${max} characters`);
  return value;
}
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function categoryRules(rules) {
  const out = Object.fromEntries(Object.entries(CATEGORIES).map(([k, v]) => [k, [...v]]));
  for (const [name, words] of Object.entries(rules?.categories ?? {})) {
    if (!Object.hasOwn(out, name) || !Array.isArray(words) || words.length > 100) throw new InputError('rules.categories must map known categories to keyword lists (max 100)');
    out[name].push(...words.filter((w) => typeof w === 'string' && w.trim() && w.length <= 80).map((w) => w.toLowerCase()));
  }
  return out;
}

function assess(ticket, rules) {
  if (!isObject(ticket)) throw new InputError('Ticket must be an object');
  const subject = text(ticket.subject, LIMITS.subject, 'subject');
  const message = text(ticket.message, LIMITS.message, 'message');
  const rawId = text(typeof ticket.id === 'number' ? String(ticket.id) : ticket.id, 100, 'id').trim();
  const ticketId = rawId ? redact(rawId) : `ticket-${hash(JSON.stringify([subject, message, ticket.createdAt ?? null]))}`;
  const body = `${subject}\n${message}`.replace(/[‘’]/g, "'");

  const scores = [];
  for (const [category, words] of Object.entries(categoryRules(rules))) {
    const matched = words.map((w) => body.match(new RegExp(`(?<![a-z0-9])${escapeRe(w)}(?![a-z0-9])`, 'i'))?.[0]).filter(Boolean);
    if (matched.length) scores.push({ category, matched });
  }
  scores.sort((a, b) => b.matched.length - a.matched.length);
  const ambiguous = scores.length > 1 && scores[0].matched.length === scores[1].matched.length;
  const ruleCategory = !scores.length || ambiguous ? 'other_unknown' : scores[0].category;

  const hits = [];
  for (const rule of ESCALATIONS) {
    const match = body.match(rule.re)?.[0];
    if (match) hits.push({ ...rule, evidence: redact(match) });
  }
  if (Number(ticket.previousContacts) >= 2 && !hits.some((h) => h.id === 'REPEATED_ISSUE')) {
    hits.push({ ...ESCALATIONS.find((r) => r.id === 'REPEATED_ISSUE'), evidence: 'previousContacts >= 2' });
  }
  const insufficient = message.trim().split(/\s+/).filter(Boolean).length < 4;
  if (insufficient) hits.push({ id: 'INSUFFICIENT_INFORMATION', urgency: 'UNKNOWN', team: 'Support triage', reason: 'Insufficient information', evidence: 'message has fewer than 4 words', info: ['What happened, what you expected, and when'], action: 'Have a person ask for more detail.' });
  hits.sort((a, b) => RANK[a.urgency] - RANK[b.urgency]);

  const supplied = CATEGORY_NAMES.includes(ticket.category) ? ticket.category : null;
  const category = hits.find((h) => h.category)?.category ?? supplied ?? ruleCategory;
  const escalationRequired = hits.length > 0;
  let priority;
  if (escalationRequired) priority = hits[0].urgency;
  else if (category === 'other_unknown') priority = 'UNKNOWN';
  else if (category === 'technical_issue') priority = /\b(outage|is down|data loss|cannot|can't|crash\w*|urgent)\b/i.test(body) ? 'HIGH' : 'STANDARD';
  else if (category === 'account_access') priority = 'HIGH';
  else priority = ['product_question', 'feature_request'].includes(category) ? 'LOW' : 'STANDARD';

  const humanReviewRequired = escalationRequired || category === 'other_unknown' || ambiguous;
  const nextAction = escalationRequired ? hits[0].action
    : humanReviewRequired ? 'A person should read and classify this ticket.'
      : 'Prepare a draft reply for human review and approval.';

  const findings = [];
  const add = (ruleId, severity, msg, evidence) => findings.push({ id: `${ticketId}:${ruleId}`, ticketId, ruleId, severity, message: msg, evidence });
  for (const h of hits) add(h.id, h.urgency === 'URGENT' ? 'critical' : 'warning', h.reason, [h.evidence]);
  if (ambiguous) add('AMBIGUOUS_CATEGORY', 'warning', 'Several categories match equally; human review required', scores.slice(0, 3).flatMap((s) => s.matched).map(redact));
  else if (category === 'other_unknown') add('UNKNOWN_CATEGORY', 'warning', 'No category rule matched; human review required', []);
  if (supplied && ruleCategory !== 'other_unknown' && supplied !== ruleCategory) add('CATEGORY_MISMATCH', 'info', `Supplied category differs from rule match (${ruleCategory})`, scores[0].matched.map(redact));

  return {
    result: {
      ticketId, category, categoryEvidence: scores.find((s) => s.category === category)?.matched.map(redact) ?? [],
      suggestedPriority: priority,
      suppliedPriority: Object.hasOwn(RANK, String(ticket.priority).toUpperCase()) ? String(ticket.priority).toUpperCase() : null,
      humanReviewRequired, requiresHumanApproval: true, recommendedNextAction: nextAction,
      escalation: {
        required: escalationRequired, urgency: escalationRequired ? hits[0].urgency : null,
        reasons: hits.map((h) => h.reason), ruleIds: hits.map((h) => h.id), evidence: hits.map((h) => h.evidence),
        team: escalationRequired ? hits[0].team : null, informationNeeded: [...new Set(hits.flatMap((h) => h.info))],
        safeNextAction: escalationRequired ? hits[0].action : null,
      },
    },
    findings, subject, message,
  };
}

const unwrap = (input) => (isObject(input) && isObject(input.ticket) ? input : { ticket: input });
const withContent = (a) => ({ ...a.result, subject: redact(a.subject), message: redact(a.message) });

export function inspect(input) {
  return safely((raw) => {
    const { ticket, rules, includeMessages } = unwrap(raw);
    const a = assess(ticket, rules);
    return envelope(a.result.humanReviewRequired ? 'needs_review' : 'ok', includeMessages === true ? withContent(a) : a.result, a.findings);
  }, input);
}

const TOPICS = {
  technical_issue: 'a technical problem', billing_payments: 'a billing or payment question', account_access: 'a problem accessing your account',
  product_question: 'a question about the product', cancellation_refunds: 'a cancellation or refund request', security_privacy: 'a security or privacy concern',
  feature_request: 'a feature suggestion', other_unknown: 'your request',
};
const ASK = {
  technical_issue: ['What you were doing when the problem occurred', 'Any error text shown (remove personal details)'],
  billing_payments: ['Invoice or order reference'], account_access: ['What you see when you try to sign in'],
  product_question: [], cancellation_refunds: ['Invoice or order reference'], security_privacy: ['What you noticed and when'],
  feature_request: ['The task you are trying to accomplish'], other_unknown: ['A short description of what you need'],
};

export function respond(input) {
  return safely((raw) => {
    const { ticket, rules } = unwrap(raw);
    const { result: r, findings } = assess(ticket, rules);
    const safety = r.escalation.ruleIds.includes('SAFETY');
    const asks = safety ? [] : (r.escalation.required ? r.escalation.informationNeeded : ASK[r.category]);
    const draft = [
      'Hello,',
      `Thank you for contacting us. We understand you are writing about ${safety ? 'a serious concern' : TOPICS[r.category]}.`,
      safety ? 'If anyone is in immediate danger, please contact your local emergency services now.' : null,
      r.escalation.required
        ? `Next step: a member of our ${r.escalation.team} team will review your message personally.`
        : 'Next step: a member of our support team will review your message and reply.',
      asks.length ? `To help us, please share:\n${asks.map((a) => `- ${a}`).join('\n')}` : null,
      'Please do not send passwords, one-time codes or full card numbers.',
      'Kind regards,\nSupport team',
    ].filter(Boolean).join('\n\n');
    return envelope('needs_review', {
      ticketId: r.ticketId, draft, editable: true, mandatoryHumanReview: r.humanReviewRequired,
      requiresHumanApproval: true, approved: false, autoSend: false, escalation: r.escalation,
    }, findings, ['Drafts come from fixed templates and state no company policy, account status or timeline.']);
  }, input);
}

const SENSITIVE = `(password|passcode|pin\\b|cvv|cvc|one[- ]time (code|password)|otp\\b|verification code|(full )?card (number|details)|social security|ssn\\b|credentials|log ?in details|api key|token)`;
const CLAIM_RESOLVED = /\b((has|have) been (fixed|resolved|solved|closed)|is (now )?(fixed|resolved|solved)|(we|i)('ve| have)? (fixed|resolved|solved|closed)|(ticket|case) is (now )?closed)\b/i;
const CLAIM_PAYMENT = /\b((refund|credit|payment|charge|money)[^.!?]{0,60}?(has been|have been|will be|is being|was|is) (now )?(issued|processed|approved|refunded|reversed|credited|returned|confirmed|received|cancell?ed)|(we|i)('ll| will|'ve| have)? (refund|refunded|reimburse|reimbursed|credit|credited)\b|you('ll| will) (receive|get) (a |your |the )?(full )?(refund|money back|credit))/i;

export function review(input) {
  return safely((raw) => {
    if (!isObject(raw)) throw new InputError('Review input must be { ticket, draft }');
    const draft = text(raw.draft, LIMITS.draft, 'draft').replace(/[‘’]/g, "'");
    const ticket = isObject(raw.ticket) ? raw.ticket : null;
    const a = ticket ? assess(ticket, raw.rules) : null;
    const ticketId = a?.result.ticketId ?? `draft-${hash(draft)}`;
    const findings = [];
    const add = (ruleId, severity, message, evidence = []) => findings.push({ id: `${ticketId}:${ruleId}`, ticketId, ruleId, severity, message, evidence: evidence.map(redact) });
    const check = (re, ruleId, severity, message, haystack = draft) => { const m = haystack.match(re); if (m) add(ruleId, severity, message, [m[0]]); };

    if (!/\b(thank|thanks|sorry|apologi[sz]e|understand|received|appreciate)/i.test(draft)) add('MISSING_ACKNOWLEDGMENT', 'warning', 'The reported issue is not acknowledged');
    if (!/\b(next step|we will|we'll|i will|i'll|will (review|follow|contact|reply|investigate|look)|please (share|send|reply|provide|confirm|tell|try|visit|check|follow))/i.test(draft)) add('UNCLEAR_NEXT_STEP', 'warning', 'No clear next step is stated');
    check(CLAIM_RESOLVED, 'UNSUPPORTED_RESOLUTION', 'critical', 'Claims a resolution that must be verified');
    check(/\b(guarantee\w*|will (definitely|certainly)|will never happen again|will be (fixed|resolved|solved)|within \d+ (minutes?|hours?|days?)|by (today|tomorrow|monday|tuesday|wednesday|thursday|friday))\b/i, 'UNSUPPORTED_PROMISE', 'critical', 'Makes a promise or timeline that is not supported');
    check(CLAIM_PAYMENT, 'UNVERIFIED_PAYMENT_PROMISE', 'critical', 'States or promises a refund or payment outcome that must be verified');
    // Remove only the directly negated clause ("never share ...") before looking for requests.
    const positive = draft.replace(/\b(do not|don't|never|no need to|will not ask you to|won't ask you to)\s+(ever\s+)?(send|share|provide|give|tell|enter|reply with|include|email)\b((?!\bbut\b|\binstead\b)[^,.;!?\n])*/gi, ' ');
    check(new RegExp(`\\b((send|share|provide|reply with|confirm|tell|enter|give|include|email|need|what is|what's)\\b[^.!?\\n]{0,60}?\\b${SENSITIVE})`, 'i'), 'SENSITIVE_INFORMATION_REQUEST', 'critical', 'Asks for credentials or sensitive information', positive);
    if (redact(draft) !== draft) add('SENSITIVE_DATA_IN_DRAFT', 'critical', 'Draft appears to contain sensitive identifiers or secrets');

    if (a) {
      const status = String(ticket.status ?? '').toLowerCase();
      if (['open', 'pending'].includes(status) && CLAIM_RESOLVED.test(draft)) add('CONTRADICTS_STATUS', 'critical', `Draft claims resolution but ticket status is ${status}`, [draft.match(CLAIM_RESOLVED)[0]]);
      if (['resolved', 'closed'].includes(status)) check(/\b(still (investigating|working on)|we are (investigating|looking into))\b/i, 'CONTRADICTS_STATUS', 'warning', `Draft says work is ongoing but ticket status is ${status}`);
      for (const [fact, label] of [['refundApproved', 'refund approval'], ['paymentConfirmed', 'payment confirmation']]) {
        if (ticket.facts?.[fact] === false && CLAIM_PAYMENT.test(draft)) add('CONTRADICTS_FACT', 'critical', `Draft conflicts with supplied fact: no ${label}`, [draft.match(CLAIM_PAYMENT)[0]]);
      }
      if (a.result.escalation.required && !/\b(escalat\w*|specialist|representative|colleague|member of (our|the)|[a-z]+ team will)\b/i.test(draft)) add('MISSING_ESCALATION', 'critical', 'Ticket requires escalation but the draft does not say a person or team will handle it', a.result.escalation.reasons);
    }
    const unique = [...new Map(findings.map((f) => [f.id, f])).values()];
    return envelope('needs_review', {
      ticketId, issueCount: unique.length, passedAutomatedChecks: unique.length === 0,
      mandatoryHumanReview: a ? a.result.humanReviewRequired : true, requiresHumanApproval: true, approved: false, autoSend: false,
    }, unique, ['Passing automated checks does not mean the response is accurate or approved.', ...(a ? [] : ['No ticket supplied; contradiction and escalation checks were skipped.'])]);
  }, input);
}

// Timezone is required so results do not depend on the machine's locale.
function time(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const t = Date.parse(value);
  const day = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(t) || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value.slice(0, 10) ? null : t;
}
const round = (n) => Math.round(n * 100) / 100;
const rate = (numerator, denominator) => ({ percent: denominator ? round((numerator / denominator) * 100) : null, numerator, denominator });
function stats(values) {
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  return { average: n ? round(s.reduce((a, b) => a + b, 0) / n) : null, median: n ? round((s[Math.floor((n - 1) / 2)] + s[Math.ceil((n - 1) / 2)]) / 2) : null };
}
const count = (items, keys) => Object.fromEntries(keys.map((k) => [k, items.filter((i) => i === k).length]));

export function analyze(input) {
  return safely((raw) => {
    const data = Array.isArray(raw) ? { tickets: raw } : raw;
    if (!isObject(data) || !Array.isArray(data.tickets)) throw new InputError('Expected an array of tickets or { tickets: [] }');
    if (data.tickets.length > LIMITS.tickets) throw new InputError(`At most ${LIMITS.tickets} tickets are supported`);
    const bound = (value, name) => {
      if (value === undefined || value === null) return null;
      const t = time(value);
      if (t === null) throw new InputError(`${name} must be ISO 8601 with a timezone`);
      return t;
    };
    const from = bound(data.period?.from, 'period.from');
    const to = bound(data.period?.to, 'period.to');
    const evaluatedAt = bound(data.evaluatedAt, 'evaluatedAt');

    const findings = [];
    const seen = new Set();
    const rows = [];
    let outsidePeriod = 0;
    const invalid = { createdAt: 0, firstResponseAt: 0, resolvedAt: 0, satisfaction: 0 };
    const missing = { id: 0, subject: 0, message: 0, createdAt: 0, status: 0, firstResponseAt: 0, resolvedAt: 0, satisfaction: 0 };
    const response = [];
    const resolution = [];
    const ratings = [];

    for (const ticket of data.tickets) {
      const a = assess(ticket, data.rules);
      const created = time(ticket.createdAt);
      if ((from !== null || to !== null) && (created === null || (from !== null && created < from) || (to !== null && created > to))) { outsidePeriod++; continue; }
      const id = a.result.ticketId;
      if (seen.has(id)) findings.push({ id: `${id}:DUPLICATE_ID:${rows.length}`, ticketId: id, ruleId: 'DUPLICATE_ID', severity: 'warning', message: 'Duplicate ticket ID', evidence: [] });
      seen.add(id);
      const status = String(ticket.status ?? '').toLowerCase();
      const state = ['resolved', 'closed'].includes(status) ? 'resolved' : ['open', 'pending'].includes(status) ? 'open' : 'unknown';

      for (const key of ['id', 'subject', 'message', 'createdAt', 'firstResponseAt', 'satisfaction']) if (ticket[key] === undefined || ticket[key] === null || ticket[key] === '') missing[key]++;
      if (state === 'unknown') missing.status++;
      if (state === 'resolved' && !ticket.resolvedAt) missing.resolvedAt++;
      if (ticket.createdAt && created === null) invalid.createdAt++;
      const elapsed = (field, bucket) => {
        if (!ticket[field]) return;
        const t = time(ticket[field]);
        if (t === null || (created !== null && t < created) || (evaluatedAt !== null && t > evaluatedAt)) invalid[field]++;
        else if (created !== null && (evaluatedAt === null || created <= evaluatedAt)) bucket.push((t - created) / 60000);
      };
      elapsed('firstResponseAt', response);
      if (state !== 'open') elapsed('resolvedAt', resolution);
      const rating = ticket.satisfaction;
      if (rating !== undefined && rating !== null && rating !== '') {
        if (Number.isInteger(rating) && rating >= 1 && rating <= 5) ratings.push(rating); else invalid.satisfaction++;
      }
      findings.push(...a.findings);
      rows.push({ ...(data.includeMessages === true ? withContent(a) : a.result), state });
    }

    const total = rows.length;
    const categories = count(rows.map((r) => r.category), CATEGORY_NAMES);
    const priorities = count(rows.map((r) => r.suggestedPriority), Object.keys(RANK));
    const states = count(rows.map((r) => r.state), ['open', 'resolved', 'unknown']);
    const queue = rows.filter((r) => r.escalation.required)
      .map((r) => ({ ticketId: r.ticketId, urgency: r.escalation.urgency, team: r.escalation.team, reasons: r.escalation.reasons, state: r.state }))
      .sort((a, b) => RANK[a.urgency] - RANK[b.urgency] || (a.ticketId < b.ticketId ? -1 : a.ticketId > b.ticketId ? 1 : 0));
    const repeated = Object.entries(categories).filter(([k, n]) => n >= 3 && k !== 'other_unknown').map(([category, n]) => ({ category, count: n })).sort((a, b) => b.count - a.count);
    const gaps = repeated.filter((r) => ['technical_issue', 'account_access', 'product_question', 'billing_payments'].includes(r.category))
      .map((r) => ({ category: r.category, tickets: r.count, note: 'Candidate only: check whether documentation covers these recurring requests.' }));

    const plan = [];
    const openEscalations = queue.filter((q) => q.state !== 'resolved').length;
    if (openEscalations) plan.push(`Assign human owners to ${openEscalations} escalated ticket(s) not marked resolved, URGENT first.`);
    if (categories.other_unknown) plan.push(`Manually triage ${categories.other_unknown} unknown or ambiguous ticket(s) and refine category rules.`);
    if (gaps.length) plan.push(`Review knowledge-base coverage for: ${gaps.map((g) => g.category).join(', ')}.`);
    if (total && (missing.firstResponseAt || missing.createdAt || invalid.createdAt || invalid.firstResponseAt || invalid.resolvedAt)) plan.push('Improve timestamp capture so response and resolution times cover more tickets.');
    if (total && !ratings.length) plan.push('Collect explicit satisfaction ratings; satisfaction is currently UNKNOWN.');

    return envelope(queue.length || categories.other_unknown ? 'needs_review' : 'ok', {
      period: { from: data.period?.from ?? null, to: data.period?.to ?? null }, evaluatedAt: data.evaluatedAt ?? null,
      totalTickets: total, excludedOutsidePeriod: outsidePeriod, categories, priorities, status: states,
      resolutionRate: rate(states.resolved, states.open + states.resolved),
      escalation: { count: queue.length, rate: rate(queue.length, total) },
      firstResponseMinutes: { ...stats(response), sampleSize: response.length },
      resolutionMinutes: { ...stats(resolution), sampleSize: resolution.length },
      satisfaction: { average: ratings.length ? stats(ratings).average : 'UNKNOWN', sampleSize: ratings.length, scale: '1-5 integer' },
      missingInformation: missing, invalidValues: invalid, repeatedCategories: repeated, knowledgeGaps: gaps,
      improvementPlan: plan, escalationQueue: queue, tickets: rows, requiresHumanApproval: true,
    }, findings, [
      from === null && to === null ? 'No reporting period supplied; all supplied tickets are included.' : 'The reporting period filters on createdAt (inclusive); undated tickets are excluded.',
      evaluatedAt === null ? 'No evaluation timestamp supplied; future-dated values cannot be detected.' : 'Timestamps after evaluatedAt are excluded.',
      'Suggested improvements do not guarantee retention or revenue outcomes.',
    ]);
  }, input);
}

const md = (v) => String(v).replace(/\s+/g, ' ').replace(/[\\`*_[\]<>|#!]/g, '\\$&');
export function toMarkdown(env) {
  const lines = ['# Human Support Toolkit report', '', `Status: ${md(env.status)} (schema ${env.schemaVersion})`];
  const walk = (value, indent) => {
    for (const [k, v] of Object.entries(value)) {
      const label = Array.isArray(value) ? '' : `${md(k)}: `;
      if (v && typeof v === 'object') { lines.push(`${indent}- ${label || 'item'}`); walk(v, `${indent}  `); }
      else lines.push(`${indent}- ${label}${md(v)}`);
    }
  };
  for (const key of ['results', 'findings', 'assumptions', 'limitations']) {
    lines.push('', `## ${key}`);
    if (env[key]) walk(env[key], '');
  }
  return `${lines.join('\n')}\n`;
}
