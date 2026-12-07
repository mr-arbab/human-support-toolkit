#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs';
import { inspect, analyze, respond, review, redact, LIMITS } from '../docs/core.mjs';

const HELP = `Human Support Toolkit 0.1.0 (local only; nothing is sent)

Usage: human-support <inspect|analyze|respond|review> <file.json> [--json] [--include-messages]

  --json              Print the schema 1.0 result envelope
  --include-messages  Include redacted subject/message (inspect, analyze)
  --help              Show this help`;

const args = process.argv.slice(2);
const flags = args.filter((a) => a.startsWith('--'));
const [command, file] = args.filter((a) => !a.startsWith('--'));
const ops = { inspect, analyze, respond, review };

if (flags.includes('--help')) { console.log(HELP); process.exit(0); }
if (!Object.hasOwn(ops, command ?? '') || !file || flags.some((f) => !['--json', '--include-messages'].includes(f))) { console.error(HELP); process.exit(2); }

let input;
try {
  const info = statSync(file);
  if (!info.isFile() || info.size > LIMITS.bytes) throw new Error('limit');
  input = JSON.parse(readFileSync(file, 'utf8'));
} catch {
  // Parser messages can quote file content, so they are not printed.
  console.error(`Could not read ${redact(file)} as a JSON file under ${LIMITS.bytes} bytes.`);
  process.exit(1);
}
if (flags.includes('--include-messages')) {
  if (command === 'inspect') input = { ...(input?.ticket ? input : { ticket: input }), includeMessages: true };
  if (command === 'analyze') input = { ...(Array.isArray(input) ? { tickets: input } : input), includeMessages: true };
}

const out = ops[command](input);
if (flags.includes('--json')) console.log(JSON.stringify(out, null, 2));
else {
  const r = out.results;
  console.log(`${command}: ${out.status}`);
  if (r && command === 'inspect') {
    console.log(`Ticket ${r.ticketId} | ${r.category} | ${r.suggestedPriority}`);
    console.log(`Escalation: ${r.escalation.required ? `YES (${r.escalation.team})` : 'no'}\nNext: ${r.recommendedNextAction}`);
  } else if (r && command === 'analyze') {
    console.log(`Tickets: ${r.totalTickets}\nResolution rate: ${r.resolutionRate.percent ?? 'UNKNOWN'}% (${r.resolutionRate.numerator}/${r.resolutionRate.denominator})`);
    console.log(`Escalation rate: ${r.escalation.rate.percent ?? 'UNKNOWN'}% (${r.escalation.count}/${r.totalTickets})`);
    console.log(`First response avg/median min: ${r.firstResponseMinutes.average ?? 'UNKNOWN'}/${r.firstResponseMinutes.median ?? 'UNKNOWN'} (n=${r.firstResponseMinutes.sampleSize})`);
    console.log(`Satisfaction: ${r.satisfaction.average} (n=${r.satisfaction.sampleSize})`);
    r.improvementPlan.forEach((p, i) => console.log(`${i + 1}. ${p}`));
  } else if (r && command === 'respond') console.log(`\n${r.draft}\n\nHUMAN APPROVAL REQUIRED before sending.`);
  else if (r) console.log(`Issues: ${r.issueCount}. HUMAN APPROVAL REQUIRED before sending.`);
  if (command !== 'analyze' || !r) for (const f of out.findings) console.log(`- [${f.severity}] ${f.ruleId}: ${f.message}`);
}
process.exitCode = out.status === 'error' ? 1 : 0;
