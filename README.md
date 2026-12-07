# Human Support Toolkit

Better technology. Better human support. By [PhynixClub](https://joinphynixclub.com). Version 0.1.0.

A local, deterministic helper for support teams: triage, escalation, reply drafts, reply checks and metrics. No backend, AI API, database, dependencies or messaging.

## Release links

- [Repository](https://github.com/mr-arbab/human-support-toolkit)
- [Online toolkit](https://mr-arbab.github.io/human-support-toolkit/)
- [Agent Skill](https://github.com/mr-arbab/human-support-toolkit/blob/main/skills/human-support-toolkit/SKILL.md)
- [PhynixClub Explore Resource](https://joinphynixclub.com/explore/p/7843c377-4e1a-42ef-8b51-f5d468448125)

## Quick start (Node 20+)

```
node bin/human-support.mjs inspect examples/ticket.json
node bin/human-support.mjs analyze examples/tickets.json
node bin/human-support.mjs respond examples/ticket.json
node bin/human-support.mjs review examples/response.json
npm test
```

Add `--json` for the schema 1.0 envelope, `--help` for usage.

Browser app (ES modules need a local server): `python3 -m http.server -d docs 8000`, then open http://localhost:8000.

## Library

`import { inspect, analyze, respond, review } from './docs/core.mjs'`. See `module.json` for the contract.

## Classification rules

Categories: technical_issue, billing_payments, account_access, product_question, cancellation_refunds, security_privacy, feature_request, other_unknown. Whole-phrase keyword matches are counted; the highest count wins; a tie or no match is `other_unknown` and needs human review. Add keywords with `rules: { categories: { technical_issue: ["..."] } }`. A valid supplied category is kept (a mismatch is reported), unless a security or privacy escalation overrides it.

Priority: the most urgent escalation rule, otherwise account access HIGH; technical STANDARD (HIGH for outage, crash, cannot, data loss, urgent); billing and cancellation STANDARD; product and feature LOW; unknown UNKNOWN. A supplied priority is reported separately and never lowers the suggestion.

## Escalation methodology

Mandatory rules take precedence and cannot be disabled:

| Urgency | Rules |
| --- | --- |
| URGENT | safety threats, account compromise, unauthorized payment, security incident |
| HIGH | legal, privacy/deletion, refund or billing dispute, repeated issue (`previousContacts >= 2` or wording), request for a human |
| UNKNOWN | insufficient information (message under 4 words) |

Each result gives evidence, reason, team, information needed and a safe next action. Nothing is approved, changed, paid, closed or sent.

## Analytics

Timestamps must be ISO 8601 with a timezone. Invalid, negative-duration or post-`evaluatedAt` values are excluded and counted. Resolution rate uses tickets with a known status; escalation rate uses all included tickets. Satisfaction uses only integer 1–5 ratings, else UNKNOWN. A category with 3+ tickets is "repeated"; knowledge gaps are candidates to check, not conclusions.

Limits: 1000 tickets, 10,000 characters per message or draft, 500 per subject, nesting depth 6, 5 MB files.

## Privacy

Processing is local: no tracking, storage or network requests during analysis. Outputs omit subject and message unless you opt in (`--include-messages` or the app checkbox). Common secrets and identifiers are redacted. **Redaction is heuristic and not a guarantee of anonymization**: names, addresses and unusual formats can pass through, including in drafts you edit and in your input. Matched evidence phrases appear in outputs. Use synthetic or properly authorized data.

## Limitations

English keyword and pattern rules only. They miss risks and over-match (negation is ignored). This is not comprehensive risk detection, nor legal, medical or emergency advice. Reply checks cannot verify facts. A human must review and approve every response.

MIT License.
