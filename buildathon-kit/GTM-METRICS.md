# GTM metrics, benchmarks and extra revenue streams (researched 9 Dec 2026)

All benchmark numbers are **vendor-reported and directional** (no independent controlled benchmark exists for most of them). Use them as ranges, tag them CLAIM, and replace with the founder's own data the moment you have it. The `gtm-plan` workflow uses exactly these ranges (`lib/gtmplan.js`).

## 1. Benchmarks to plan with

| Funnel step | Low / Base / High | Notes + source |
|---|---|---|
| Cold email reply rate | 1% / 2% / 3.7% | Definitions differ: 0.45% (strict net-new, Belkins) to 3.4-3.7% (incl. follow-up replies). [Myntmore](https://www.myntmore.com/resources/blogs/b2b-outbound-benchmark-report-2026), [Saleshandy via Buzz](https://buzz.ai/blog/linkedin-automation-cold-outreach-statistics-2026/) |
| Cold email -> meeting (per email sent) | 0.3% / 1% / 2.5% | Gong: ~344 cold emails per meeting; ~2.9% meeting rate claimed elsewhere. [Levelup](https://levelupleads.io/blog/b2b-outbound-benchmarks/), [Warmysender](https://warmysender.com/blog/posts/email-vs-linkedin-response-rates-2026-benchmarks) |
| LinkedIn invite accept | 18.7% (Belkins) to 28.5% (Expandi) | [Expandi/Belkins via Modern Inbound](https://moderninbound.com/blog/cold-email-vs-linkedin-outreach-2026) |
| LinkedIn reply after connect | 10-17.6% | same |
| LinkedIn -> meeting (per request sent) | 0.3% / 1% / 2.1% | [Warmysender](https://warmysender.com/blog/posts/email-vs-linkedin-response-rates-2026-benchmarks) |
| Meeting -> paid (sales-assisted) | 10% / 20% / 30% | 15-25% sales-assisted trial-to-paid. [Flint](https://www.flint.com/articles/b2b-saas-free-trial-conversion-rate-statistics) |
| Visitor -> signup (free tool / freemium) | 2% / 5% / 13% | 13.3% organic is the best-case ChartMogul-based figure. [Coding Capybaras](https://codingcapybaras.com/blog/free-trial-vs-freemium-vs-paid) |
| Signup -> paid (freemium) | 2.6% / 4.5% / 8% | median 4.5%, top quartile 8%+. [Orbix](https://www.orbix.studio/blogs/b2b-saas-conversion-rate-benchmarks) |
| Trial -> paid (opt-in, no card) | 8% / 14-18% / 35-45% top | with card required: 35-55%. same source |
| Referral/affiliate lead -> paid | 3% / 6% / 12% | OUR ASSUMPTION (warmer than cold) |

India BFSI voice (Revrag's world) - all vendor claims, no controlled study:
- Cost per contact: human INR 22-65 vs AI INR 3-18 depending on source (named NBFC case: INR 18 -> 2.40, -86%, SparkTG). Check how unanswered attempts are billed (effective cost can be 2-3x headline). [Caller.digital](https://www.caller.digital/blog/ai-voice-agent-vs-human-india-cost-roi), [SparkTG](https://sparktg.com/case-study/nbfc-ai-voice-bot-collection-cost-reduction)
- Recovery/conversion uplift claims range from +5-9 points (modest) to +25-35% soft-bucket (vendor-high). [Carmaone](https://www.carmaone.ai/blog/agentic-ai-debt-collection-india-2026)
- Voice AI price in India: roughly INR 2-12 per minute. [Caller.digital](https://caller.digital/voice-ai-pricing-india)
- Compliance: RBI Fair Practices Code (call windows ~8am-7pm, identity disclosure, recording with disclosure, grievance redressal).
- Defensible proof = a pilot with a control group, measured as promise-to-pay / cure rate and all-in cost per recovered rupee.

India creator / D2C video (MagicRoll's world) - market size is not reliable:
- "India creator economy" estimates range from about $1B to $15B+ for 2026 depending on definition; BCG: 2-2.5M monetised creators; influencer marketing spend ~INR 3,375-3,500 crore in 2026. Use as a range, never one number. [Hobo.video](https://hobo.video/blog/the-creator-economy-in-2026-key-statistics-and-insights/), [FluxNote](https://fluxnote.io/guides/creator-economy-india-statistics-2026)
- AI news anchor economics (single source): human anchor INR 70-80K/month vs AI ~INR 7-8K/month. [Newslaundry](https://www.newslaundry.com/2025/03/17/ai-anchors-in-newsrooms-the-tech-the-business-and-the-biases-that-run-them)
- No reliable AI-vs-human UGC cost-per-video benchmark found: measure it yourself on the day (time + cost of one real example).

## 2. Additional revenue streams per company (proposals to validate, not facts)

**SBL** (today: seat subscription + $65 fractional-SDR profiles + $6 mailboxes + API/MCP)
1. Usage/credits for enrichment and signal packs (premium signals: podcast guest, speaker, G2 complaint).
2. Agency / white-label tier with client reporting (they already sell $499 Agency).
3. Done-for-you SDR service layer (setup + weekly tuning) on top of fractional profiles.
4. API/MCP metered usage and a marketplace of "signal recipes" with rev-share.
5. Outcome fee per booked meeting for high-ACV teams (needs reliable attribution - risky).
6. Partner/affiliate commission program for sales-agency owners and LinkedIn creators.

**Revrag** (today: per-minute / per-response usage, paid pilots, enterprise)
1. Outcome-based fee (per EMI recovered, per policy renewed, per KYC completed) alongside the usage floor.
2. Platform/SDK license fee (annual minimum) for in-app co-pilot, separate from minutes.
3. Analytics/observability add-on (drop-off diagnostics, QA scoring) sold to CX/risk heads.
4. Compliance pack (audit trails, call recording review, RBI-aware guardrails) as a premium tier.
5. Implementation + guardrail-tuning services; per-language/voice-persona packs.
6. Channel/rev-share through LOS/LMS vendors, DSAs, aggregators; US expansion via BFSI BPO partners.

**MagicRoll** (today: INR/USD subscription $29/$49 + coins, enterprise custom)
1. Per-bulletin / per-seat newsroom plans (INR, annual) with a regional-language premium.
2. Credit top-ups and a "UGC variant pack" (e.g. 50 ad variants/day) for D2C brands.
3. Agency / reseller white-label with client workspaces.
4. Template and avatar marketplace with creator rev-share.
5. Academy (paid course/certification) and affiliate program (both "Soon" on their site).
6. Syndication/licensing: licensed anchor personas and branded voices; API for CMS auto-video.

## 3. What a winning GTM answer contains (rubric: 20 GTM thinking + 15 real proof)

1. **Segment and trigger:** who exactly, and the public signal that says "now" (url + quote + date).
2. **Channel mix with numbers:** use the `gtm-plan` workflow: reach -> users -> paying -> MRR, low/base/high, each rate tagged CLAIM or ASSUMPTION.
3. **Extra revenue streams** with price and attach rate (ASSUMPTION), and the one test that would validate each.
4. **Unit economics:** CAC, LTV, LTV:CAC, payback months (computed in code), and the single assumption that moves them most (sensitivity).
5. **First 30 days plan:** 3 experiments, a success threshold for each, and the kill criterion.
6. **Proof:** one hand-verified number from today's build (precision@N, % claims with a verified quote, accuracy on a labeled set) and its limitation.
7. **Risks said out loud:** vendor benchmarks, ban risk (LinkedIn), compliance (RBI), no real calls, mock data labeled.

## 4. Crazy-but-defensible tactics (pair each with a number you can compute)

- **Audit-as-outreach:** send the prospect their own audit (evidence-quoted), not a pitch.
- **Free tool as lead magnet:** HubSpot Website Grader / Ahrefs backlink checker pattern; for SBL "signal score your ICP", for MagicRoll "article URL -> news-video script", for Revrag "KYC drop-off estimator".
- **Competitor-switch radar:** public complaints and reviews -> quote -> timely reach-out.
- **Per-account asset:** a sample bulletin from the publisher's own headline; a mock in-app co-pilot on the lender's public app (labeled MOCK).
- **Case-study mining:** SBL's 314 case studies -> lookalike ICP list.
- **Viral loop:** "made with X" credit on every output (MagicRoll watermark/credit).
- **Public proof drop:** publish the backtest and its limitation; honesty is the differentiator.

## 5. Deliverable checklist (user requirement, 9 Dec) - the `gtm-plan` workflow produces all of these
1. **Mirror the audience:** paste the founder's/judge's exact words; the plan quotes them back (quote-verified, fabricated ones dropped) with what answers each.
2. **Research vs guesstimate:** each rate shown as published benchmark (with source + tag) beside our guess, plus a Fermi bottom-up market guess and a sanity check against the plan.
3. **Inflection points:** customers needed to cover cost, month MRR covers cost, new customers/month for LTV:CAC 3x, minimum conversion and maximum churn before it breaks.
4. **Rubric + selection criteria:** weighted criteria (impact 30, reachability 25, evidence 25, urgency 20) -> ranked segments.
5. **2x2 + heatmaps:** reachability vs impact; MRR by conversion x churn; LTV:CAC by volume x price.
6. **What-if:** tornado of drivers and named scenarios (conversion halves, churn doubles, spray-and-pray, streams do not sell).
7. **Pilot:** 4 weeks, budget, volume, kill / expect / stretch thresholds from the model, scale rule from the inflection.
Say out loud: "benchmarks are vendor-reported ranges; the guesstimate is our hypothesis; the pilot decides."
