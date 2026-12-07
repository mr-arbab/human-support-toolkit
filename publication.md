# Keeping people in charge of AI-assisted support

*PhynixClub Explore. All examples are synthetic.*

Support tools can sort and draft quickly. They should not decide who gets a refund or whether an account is safe. Human Support Toolkit is a small, local example of that division of work.

## 1. Triage with visible evidence

A synthetic ticket says: "I see an unauthorized payment on my statement and I would like to speak to a person."

`node bin/human-support.mjs inspect examples/ticket.json`

The result is URGENT, routed to billing and fraud, and quotes the phrases that triggered it. An agent can see why, and disagree.

## 2. Drafts that promise nothing

`respond` produces a template that acknowledges the concern, names the next step and asks only for relevant details. It is marked unapproved. The tool cannot send it.

## 3. Check the human draft too

"Your refund has been processed. Please send your full card number." `review` flags the unverified refund claim, the contradiction with the supplied facts and the request for card details.

## 4. Measure honestly

`analyze` reports each rate with its denominator. Missing satisfaction stays UNKNOWN rather than being guessed from tone.

## A working agreement

- Software suggests; people decide.
- Escalate when unsure.
- Show the evidence.
- Collect less data.

The rules are simple English patterns. They will miss things, so agents still need to read tickets. Faster triage does not guarantee retention or revenue.

- [Repository](https://github.com/mr-arbab/human-support-toolkit)
- [Online toolkit](https://mr-arbab.github.io/human-support-toolkit/)
- [Agent Skill](https://github.com/mr-arbab/human-support-toolkit/blob/main/skills/human-support-toolkit/SKILL.md)
- [PhynixClub Explore Resource](https://joinphynixclub.com/explore/p/7843c377-4e1a-42ef-8b51-f5d468448125)
