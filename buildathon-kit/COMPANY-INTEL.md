# Company intel - SBL / Revrag / MagicRoll (researched 8-9 Dec 2026)

Confidence tags: [SITE] from the company's own pages (a claim, not proof), [PRESS] from third-party reporting, [INFER] my inference. Conflicting numbers are shown as conflicts. Re-check anything before it goes on a slide. Never present a vendor number as a verified result.

---
## 1. SBL (sbl.so, Second Brain Labs) - Autonomous AI SDR

**What it sells:** LinkedIn + WhatsApp + email outreach driven by buying signals; public REST API and MCP server; 314 public case studies. [SITE]

**Business / revenue model [SITE]:** self-serve SaaS subscription: Starter $99/mo (2 outreach seats, 1,000 ICP leads), Pro $189 (most customers), Agency $499. Add-ons: extra LinkedIn seat $39, "fractional SDR" real-human profile $59-65/profile/mo, pre-warmed mailbox from $6. Flat, credit-free pricing positioned against credit-based rivals (AiSDR). So revenue = seats + add-ons + agency tier, expansion by seats/profiles.

**GTM motion today [SITE/INFER]:** content-led and search-led. Heavy SEO/AEO: "best AI SDR tools" listicles, SBL-vs-11x / vs-AiSDR / complaints pages, a Q&A "questions" section, 314 case studies, signal pages. Self-serve trial, named customers are small/mid teams (Topmate, Periskope, Clinikk, Growth School...). Claims: 5,000+ teams, 15-25% meeting rate vs 2-5%, 0 bans (all unverified).

**Funding/founders:** I could NOT find reliable funding or founder info. Search hits conflict (a US "2nd Brain Labs" with $400K is probably a different company). Do not state either.

**Gaps a judge/founder would recognize [INFER]:**
- Proof is self-reported and undated; no independent benchmark.
- Only 7 shipped signal types; every rival (HeyReach, Gojiberry, Expandi) copies the common ones.
- LinkedIn automation has ban/compliance risk and a crowded, price-compressed market.
- 74% of meetings claimed to come from non-repliers => follow-up/reactivation is the value, yet it is the least productized.
- API + MCP is an under-used distribution channel.

**How to make SBL's GTM better (ideas to pitch):**
1. **Proof-first GTM:** publish a dated, method-stated benchmark (signal type -> reply/meeting rate) using their own 314 case studies; replace "15-25%" with a number we can recompute.
2. **Mine the 314 case studies for ICP patterns** (industry, role, signal that worked) and use them as lookalike targeting for new outbound (audit-as-outreach: "teams like Topmate got X").
3. **New signal types beyond the 7:** podcast guests, conference speakers, Product Hunt launches, G2/Trustpilot competitor complaints, job-post tech stack, GitHub/hiring velocity. Each with url + quote + date.
4. **Reply triage + safe next message** (SBL archetype C): classify replies, never auto-send, escalate buying intent.
5. **Distribute through API/MCP:** list in MCP directories, ship a Claude/Cursor skill, "build on SBL" templates for agencies ($499 tier).
6. **Agency/partner channel:** white-label reports for agencies.

**Best builds for an SBL problem:** (a) Signal Lab = new signal detector + backtest recall@N on known winners from the case studies + evidence-cited drafts (workflow `prospect-radar`); (b) Case-study ICP miner (ingested data already in `data/raw/sbl_case_studies.json`); (c) reply triage with accuracy on labeled data (`reply-triage`); (d) agent built on api.sbl.so / sbl-mcp if the organizers give access.

---
## 2. Revrag (revrag.ai) - AI relationship managers for BFSI

**What it sells:** in-app screen-aware co-pilot (Web/iOS/Android SDK) plus voice and WhatsApp agents (22+ languages) for lenders, card issuers, insurers, wealth/brokers: onboarding, sales, support, adoption, retention, collections. [SITE]

**Business / revenue model:** enterprise, usage-based: voice billed per minute, chat/text per response; mostly enterprise BFSI clients. [PRESS/directories] Paid pilots are a sales tool (reported refunding $100K of paid pilots after a product-focus change; 19+ design partners co-created onboarding). The CEO argues for **outcome-based pricing** (per EMI recovered, per policy renewed) - an argument in a blog, not confirmed deals. [PRESS]

**Traction/funding [PRESS, conflicting]:** $2.5M seed led by Accion Ventures (one report says co-led with Cedar Hill Capital; others also name Wyser, Venture Catalysts); earlier pre-seed $600K-$1M (Powerhouse Ventures, angels incl. Kunal Shah); one headline says "$25 Mn" - looks like a typo, do not use. Reported 45+ customers incl. PhonePe, Razorpay, Bajaj Finance, Motilal Oswal, IIFL (from one aggregator profile - only Motilal Oswal, InPrime and Ring by Kissht are named case studies on their own site). Target: $50M ARR by FY28, US entry planned. Founding year inconsistent (2022 vs 2025). Security: SOC 2 Type II, ISO 27001, VPC option. [SITE]

**GTM motion today [INFER]:** founder-led enterprise sales into BFSI; design-partner pilots -> case studies (Motilal +12%, Ring by Kissht 60% move forward); awards/pitch visibility (Top 5, RAISE'26); content on outcome pricing and hidden AI deployment cost; compare page vs Retell, Vapi, Bolna, SquadStack, Yellow.ai, Whatfix, Docket.

**Gaps [INFER]:** long BFSI procurement and compliance cycles; few named logos publicly; crowded voice-agent market competing on price per minute; "cost saved / conversion lift" claims are anonymized; US expansion needs a new playbook.

**How to make Revrag's GTM better:**
1. **Outcome-priced pilot offer** built from the prospect's own public numbers: an ROI model with VERIFIED/CLAIM/ASSUMPTION tags and break-even lift, so the CFO sees risk-free economics.
2. **Account teardown as outreach:** per target (NBFC, insurer, broker, card issuer) analyze public app-store listing + reviews for onboarding/KYC/support complaints, with quotes; pitch "your KYC drop-off is the problem we remove".
3. **Target universe from public registers:** RBI NBFC list, IRDAI insurers, SEBI intermediaries, Play Store Finance top apps; rank by fit x pain x recency.
4. **Compliance-ready sales kit:** one-page security pack (SOC 2/ISO/VPC) and RBI-aware guardrail claims to cut procurement friction.
5. **Partner channels:** LOS/LMS vendors, DSAs, aggregators.
6. **Competitive battlecard** vs the 10 named rivals, evidence-cited.

**Best builds for a Revrag problem:** (a) Pilot-in-a-box = target discovery + app-review teardown + tagged ROI model + mock co-pilot script (workflows `account-audit` + `roi-model`); (b) proof pack generator from their 3 named case studies; (c) mock in-app co-pilot demo on a public finance app (clearly labeled mock). No real calls to strangers, no real PAN/Aadhaar/OTP.

---
## 3. MagicRoll (magicroll.ai, Bigbuddy Technology Solutions, Bengaluru)

**What it sells:** AI avatar/news-anchor video, text-to-video, AI Studio (auto B-roll, captions), AI clipping, Magic Agent; solutions for Media & News, EdTech, D2C (50 UGC ad variants/day), Creators & Agencies; Indian languages. [SITE]

**Business / revenue model:** self-serve subscription + credits/"coins": Spark $29, Flow $49 per month, free coins on signup (8), enterprise custom; INR pricing for Indian media; a third-party listing shows a free tier and $19/$25 plans (may be stale). [SITE/PRESS] Revenue = subscriptions + credit top-ups + custom enterprise newsroom deals.

**Traction/funding [PRESS, conflicting]:** tiny: Tracxn $145K across 5 rounds, PitchBook $100K, Wellfound a Jan 2024 pre-seed. Claims 500+ businesses, 10,000+ videos, 65% production-time cut [SITE]. No individual customer named on its site. Partner logos (NVIDIA Inception, Microsoft for Startups, MeitY Startup Hub, ElevenLabs) are programs, not customers. "Backed by MIB" is self-reported, unverified.

**Market reality check [PRESS]:** Indian AI anchors are already common (India Today's Sana, regional anchors Lisa, Soundarya, Maya, SAIli/NAIna/AIna, BharatGen Sutra at the 2026 AI summit), built mostly by Indian vendors (Personate AI, Justbaat) rather than Synthesia/HeyGen. One quoted cost comparison: human anchor INR 70-80K/month vs AI ~INR 7-8K/month (single source). So the real competition for MagicRoll is local vendors, not just global tools.

**GTM motion today [INFER]:** product-led self-serve + SEO battle cards (vs Synthesia, HeyGen, OpusClip, Veed, Captions); free coins; unlaunched channels: **Affiliate Program ("Soon") and Academy ("Soon")**.

**Gaps [INFER]:** no named customers; very small funding means GTM must be nearly free; credit pricing is hard to explain to a newsroom; trust/disclosure concerns around AI anchors.

**How to make MagicRoll's GTM better:**
1. **Per-account sample asset (audit-as-outreach):** take a regional publisher's own latest public headline, produce a short script in their language + a bulletin storyboard, and send that with a cost comparison.
2. **Launch the affiliate program** for creators/agencies with trackable links; **launch the Academy** as the content engine (also AEO answers).
3. **Free "article URL -> 30-sec news video script" tool** as lead magnet (engineering as marketing).
4. **D2C ad-fatigue radar:** use public ad libraries to find brands running few creative variants, pitch "50 UGC variants/day" with evidence.
5. **Channel to EdTech/corporate trainers:** convert a course page into a lesson-video pack.
6. **Trust kit for newsrooms:** disclosure labels, language QA by native reviewers, INR per-bulletin pricing.

**Best builds for a MagicRoll problem:** (a) Bulletin-from-URL outbound (workflow `prospect-radar` + writerCritic; proof = native-speaker accuracy check on N outputs); (b) video-moments for clip recommendations (public video with embed start/end; never download); (c) D2C creative-gap radar; (d) affiliate/creator matching list.

---
## 4. Cross-company decision guide (use at kickoff)

| If the problem is about... | Use | Proof to build by 3:30 |
|---|---|---|
| finding and prioritizing accounts | `prospect-radar` + deterministic score | recall@N / precision@N against known winners or hand-verified top 20 |
| researching one account and writing a pitch | `account-audit` + `writerCritic` | % claims with a verified quote; blind rating of drafts |
| replies / follow-ups | `reply-triage` | accuracy on labeled set; zero unsafe sends |
| economics / pricing / ROI | `roi-model` | tagged inputs, break-even lift, sensitivity |
| clips / video / content | `video-moments` | N hand-checked moments |

**Winning shape regardless of company:** (1) one narrow slice, (2) real public data, (3) every claim has url + quote + date or is dropped, (4) one big hand-verified number with its limitation, (5) a GTM answer: who uses it Monday, what it replaces, cost per output, how it plugs into the founder's stack, (6) 3-minute demo on an input the judge supplies, with a recorded backup.

**Risks to avoid:** fabricated customers or numbers; vendor claims presented as results; LinkedIn automation or sending to strangers; real calls or real identity data (Revrag); downloading or republishing others' videos (MagicRoll); claiming third-party code as yours; showing mock/synthetic output as results.

**Open facts (do not state on stage):** SBL founders and funding; MagicRoll's true funding; Revrag's exact round structure and whether the 45+ customer list is accurate.

## 5. Sources
- SBL: https://sbl.so/pricing/ , https://sbl.so/blog/best-ai-sdr-tools/ , https://sbl.so/linkedin/sbl-vs-11x-comparison/
- Revrag: https://inc42.com/company/revrag-ai/ , https://inc42.com/buzz/fintech-saas-startup-revrag-ai-nets-2-5-mn-to-build-ai-relationship-managers-for-lenders-and-insurers/ , https://www.revrag.ai/resources/blog/outcome-based-pricing-ai-agents-bfsi , https://raising.fi/news/revrag-ai-seed-october-2026
- MagicRoll: https://tracxn.com/d/companies/magicrollai/__Ufkw6uXuS-rUEpPpslNn18uXXk_dht_BdjcoDi81kUc , https://magicroll.ai/solutions/media , https://www.newslaundry.com/2025/03/17/ai-anchors-in-newsrooms-the-tech-the-business-and-the-biases-that-run-them , https://analyticsindiamag.com/deep-tech/meet-the-brains-behind-ai-anchors-on-doordarshan-and-aaj-tak/
