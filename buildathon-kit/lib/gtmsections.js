// Builds the presentation sections for a GTM plan: audience mirror, research vs guesstimate, Fermi, rubric + 2x2, inflection, what-if, pilot.
// Every number comes from lib/gtmplan.js (code). The LLM only rates segments (judgments) and picks verbatim audience quotes.
import { projectPlan, withVars, grid, tornado, inflection, RUBRIC, scoreRubric, quadrant, pilotPlan, timeline, withBoost, channelMix, rubricRobust, scoreRisks, assumptionRegister, fermiRange } from './gtmplan.js';
import { verifyQuotes } from '../engine/loops.js';
import { provider } from './llm.js';

const SEG_SCHEMA = { type: 'object', required: ['segments'], properties: { segments: { type: 'array', items: { type: 'object', required: ['name', 'impact', 'reachability', 'evidence', 'urgency'], properties: { name: { type: 'string' }, impact: { type: 'number' }, reachability: { type: 'number' }, evidence: { type: 'number' }, urgency: { type: 'number' }, reason: { type: 'string' } } } } } };
const MIRROR_SCHEMA = { type: 'object', required: ['mirrors'], properties: { mirrors: { type: 'array', items: { type: 'object', required: ['quote', 'we_answer'], properties: { quote: { type: 'string' }, we_answer: { type: 'string' } } } } } };
export const SIGNAL_LIFT = 1.5; // our guess: signal-led lists beat generic cold lists; ASSUMPTION, to be tested in the pilot
const PLAYS_SCHEMA = { type: 'object', required: ['plays'], properties: { plays: { type: 'array', items: { type: 'object', required: ['name', 'what', 'cost', 'reach', 'paid_low', 'paid_base', 'paid_high', 'impact', 'feasibility'], properties: { name: { type: 'string' }, what: { type: 'string' }, why_it_works: { type: 'string' }, audience_quote: { type: 'string' }, cost: { type: 'number' }, reach: { type: 'number' }, paid_low: { type: 'number' }, paid_base: { type: 'number' }, paid_high: { type: 'number' }, impact: { type: 'number' }, feasibility: { type: 'number' }, safety_note: { type: 'string' } } } } } };
const MSG_SCHEMA = { type: 'object', required: ['messages'], properties: { messages: { type: 'array', items: { type: 'object', required: ['segment', 'pain', 'message', 'proof', 'objection', 'reply'], properties: { segment: { type: 'string' }, pain: { type: 'string' }, message: { type: 'string' }, proof: { type: 'string' }, objection: { type: 'string' }, reply: { type: 'string' } } } } } };
const RISK_SCHEMA = { type: 'object', required: ['risks'], properties: { risks: { type: 'array', items: { type: 'object', required: ['risk', 'likelihood', 'impact', 'early_warning', 'mitigation'], properties: { risk: { type: 'string' }, likelihood: { type: 'number' }, impact: { type: 'number' }, early_warning: { type: 'string' }, mitigation: { type: 'string' } } } } } };
// copy may not smuggle in statistics: any number of 2+ digits (or a %) in LLM copy is flagged for the human to check
const hasStat = (s) => /\d{2,}|%/.test(String(s || ''));
const pct = (x) => (x * 100).toFixed(x < 0.1 ? 1 : 0) + '%';

export async function buildSections({ input, ctx, cur, channels, plan, p }) {
  const B = plan.base, out = [];
  let kept = [], scored = [];
  const money = (n) => (n == null ? 'n/a' : cur + ' ' + Math.round(n).toLocaleString('en-IN'));

  // 1. Mirror what the audience wants to hear (quotes verified against their own words)
  const words = String(input.audienceWords || '').trim();
  if (words && provider() !== 'none') {
    const r = await ctx.step('mirror audience words', () => ctx.llmJson({
      system: 'You are preparing a pitch for an audience. From THEIR OWN WORDS choose up to 5 exact phrases (copied verbatim) that show what they want. For each, say in one sentence what this plan answers it with (a metric, a feature, a pilot step). Never invent phrases.',
      prompt: `Company: ${input.company}\nWORDS:\n${words}\n\nReturn {"mirrors":[{"quote","we_answer"}]}`, schema: MIRROR_SCHEMA, label: 'mirror',
    }));
    const v = verifyQuotes(r.mirrors || [], words), dropped = v.dropped; kept = v.kept;
    if (dropped.length) ctx.log(`${dropped.length} mirrored quote(s) dropped: not in the audience's words`);
    if (kept.length) out.push({ title: 'What you told us -> what this plan answers', kind: 'table', columns: ['You said (verbatim)', 'We answer with'], rows: kept.map((k) => [k.quote, k.we_answer]) });
  }

  const lines = String(input.segments || '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 8);

  // 1b. Messaging matrix per segment (draft copy; no statistics allowed)
  if (lines.length && provider() !== 'none') {
    const r = await ctx.step('draft messaging per segment', () => ctx.llmJson({
      system: 'You are a GTM copywriter. For each segment give: the pain in plain words, a one-sentence message, the proof asset that would convince them, the likeliest objection, and a one-sentence reply. NO statistics, NO invented customers, NO numbers. Short.',
      prompt: `Company: ${input.company}\nOffer: ${input.offer}\nBuyer: ${input.icp}\nSEGMENTS:\n${lines.slice(0, 3).join('\n')}\n\nReturn {"messages":[{"segment","pain","message","proof","objection","reply"}]}`, schema: MSG_SCHEMA, label: 'messaging',
    }));
    const m = (r.messages || []).slice(0, 3), flagged = m.filter((x) => hasStat(x.pain + x.message + x.reply)).length;
    if (flagged) ctx.log(`${flagged} messaging row(s) contain a number or % - verify before using`);
    if (m.length) out.push({ title: 'Messaging by segment (draft copy - check before sending)', kind: 'table', columns: ['Segment', 'Pain', 'Message', 'Proof to show', 'Objection', 'Our reply'], rows: m.map((x) => [x.segment, x.pain, hasStat(x.pain + x.message + x.reply) ? x.message + ' [CHECK NUMBERS]' : x.message, x.proof, x.objection, x.reply]) });
  }

  // 2. Research vs guesstimate
  const rg = [];
  channels.forEach((c) => c.stages.forEach((s, i) => {
    const sig = i === 0 && (c.id === 'email' || c.id === 'linkedin');
    rg.push([c.name + ' - ' + s.name, `${pct(s.rate.low)} / ${pct(s.rate.base)} / ${pct(s.rate.high)}`, s.tag, (s.source || '').split(' ; ')[0].replace(/^high end /, ''), sig ? `${pct(s.rate.base * SIGNAL_LIFT)} (x${SIGNAL_LIFT}: signal-led list)` : `${pct(s.rate.base)} (= research base)`]);
  }));
  out.push({ title: 'Numbers: published research vs our guesstimate', kind: 'table', columns: ['Stage', 'Research low / base / high', 'Tag', 'Source', 'Our guesstimate'], rows: rg, note: 'Research = vendor-reported benchmarks (directional). Guesstimate = our hypothesis to test in the pilot; never shown as evidence.' });
  const blended = B.customersAtEnd ? B.totalMrr / B.customersAtEnd : +input.arpa;
  const fr = fermiRange({ universe: +input.targetAccounts || 0, reachablePct: +input.reachablePct || 0.3, painPct: +input.painPct || 0.2, winPct: +input.winPct || 0.05, blended }), f = fr.base;
  out.push({ title: 'Fermi guesstimate (bottom-up) vs research-based plan', kind: 'bullets', items: [
    f.steps.join('  '),
    `=> about ${f.wins} winnable customers (range ${fr.low.wins} to ${fr.high.wins}), about ${money(f.mrr)} MRR (range ${money(fr.low.mrr)} to ${money(fr.high.mrr)}) - a chain of ASSUMPTIONS`,
    `Research-based plan: ${B.customersAtEnd} customers and ${money(B.totalMrr)} MRR after 12 months (base). It uses ${f.wins ? Math.round((B.customersAtEnd / f.wins) * 100) : 0}% of the Fermi ceiling.`,
    B.customersAtEnd > f.wins ? 'WARNING: the research-based plan exceeds the guesstimated market - lower reach or widen the universe.' : 'Sanity check passed: the plan fits inside the guesstimated market.',
  ] });

  // 2b. Channel mix + concentration
  const mix = channelMix(plan);
  out.push({ title: 'Where the customers come from (base case)', kind: 'table', columns: ['Channel', 'Users / month', 'New paying / month', 'Share'], rows: mix.rows.map((m) => [m.name, m.users, m.newCustomers, Math.round(m.share * 100) + '%']), note: mix.concentrated ? `Concentration risk: ${mix.concentrated} carries over 60% of customers. If it fails, the plan fails - pilot a second channel early.` : 'No single channel carries more than 60% of customers.' });

  // 3. Rubric + 2x2 selection
  if (lines.length && provider() !== 'none') {
    const r = await ctx.step('score segments on the rubric', () => ctx.llmJson({
      system: 'Rate each segment 1-5 on impact, reachability, evidence and urgency for this company, using only what is plausible from public information. Short reason each. These are judgments, not facts.',
      prompt: `Company: ${input.company}\nOffer: ${input.offer}\nSEGMENTS:\n${lines.join('\n')}\n\nReturn {"segments":[{"name","impact","reachability","evidence","urgency","reason"}]}`, schema: SEG_SCHEMA, label: 'segments',
    }));
    scored = scoreRubric(r.segments || []);
    const rob = scored.length ? rubricRobust(scored) : null;
    out.push({ title: 'Selection rubric (weights and ranking are code; ratings are our judgments)', kind: 'table', columns: ['Segment', ...RUBRIC.map((c) => `${c.label} (${Math.round(c.weight * 100)}%)`), 'Weighted score', 'Quadrant'], rows: scored.map((s) => [s.name, ...RUBRIC.map((c) => s[c.key]), s.total, quadrant(s.reachability, s.impact)]), note: scored[0] ? `Pick: ${scored[0].name} - ${scored[0].reason || ''}. Robustness: the same pick wins under ${rob.agree} of ${rob.of} weightings (${rob.res.map((x) => x.scheme + ': ' + x.winner).join('; ')}).` : '' });
    out.push({ title: '2x2: reachability vs impact', kind: 'quad', xLabel: 'Reachability today (1-5)', yLabel: 'Revenue impact (1-5)', quadrants: ['Big bet', 'Start here', 'Skip', 'Quick win'], points: scored.map((s) => ({ label: s.name, x: s.reachability, y: s.impact })) });
  }

  // 4. Inflection point
  const inf = inflection(p);
  out.push({ title: 'Inflection points (where the model flips)', kind: 'bullets', items: [
    `Each customer is worth about ${money(inf.blendedMrrPerCustomer)}/month (core + extra streams). You need ${inf.customersToCoverCost} paying customers for MRR to cover the ${money(p.monthlyCost)} monthly GTM cost.`,
    inf.monthMrrCoversCost ? `Base case: MRR covers GTM cost in month ${inf.monthMrrCoversCost}; cumulative cash turns positive in month ${inf.monthCumulativeCashPositive ?? 'beyond 60'}.` : 'Base case: MRR never covers GTM cost within 60 months - cut cost or raise conversion.',
    `LTV:CAC reaches ${inf.targetLtvCac}x at ${inf.minNewCustomersPerMonthForTarget} new customers/month (base case brings ${B.newCustomersPerMonth}). Conversion can fall to ${inf.convMultiplierForTarget}x of plan before it breaks.`,
    `Churn can rise to ${inf.maxChurnForTarget == null ? 'n/a' : pct(inf.maxChurnForTarget)}/month before LTV:CAC drops below ${inf.targetLtvCac}x.`,
  ] });

  const tl = timeline(p);
  out.push({ title: 'Month by month (base case)', kind: 'table', columns: ['Month', 'Paying customers', `MRR (${cur})`, `Cumulative cash vs GTM cost (${cur})`], rows: tl.filter((t) => [1, 2, 3, 6, 9, 12].includes(t.month)).map((t) => [t.month, t.customers, money(t.mrr), money(t.cumCash)]), note: 'Cumulative cash = revenue minus GTM cost since month 1. Negative is the money you must fund before the model pays back.' });

  // 5. What-if: heatmaps, tornado, named scenarios
  const cm = [0.5, 0.75, 1, 1.5, 2], ch = [0.02, 0.035, p.churn, 0.08, 0.12].sort((a, b) => a - b);
  const mrrGrid = grid(p, 'conv', cm, 'churn', ch);
  out.push({ title: 'Heatmap: 12-month MRR by conversion and churn', kind: 'heatmap', xLabel: 'Conversion vs plan', yLabel: 'Monthly churn', xs: cm.map((x) => x + 'x'), ys: ch.map(pct), values: mrrGrid, labels: mrrGrid.map((r) => r.map(money)), threshold: p.monthlyCost, note: `Cells below the monthly GTM cost (${money(p.monthlyCost)}) are red-tinted.` });
  const am = [0.7, 1, 1.3, 1.6].map((k) => k * p.arpa), rm = [0.5, 1, 2, 4];
  const ltvGrid = grid(p, 'reach', rm, 'arpa', am, (r) => r.ltvToCac || 0);
  out.push({ title: 'Heatmap: LTV:CAC by volume and price', kind: 'heatmap', xLabel: 'Outreach volume vs plan', yLabel: 'Core price', xs: rm.map((x) => x + 'x'), ys: am.map(money), values: ltvGrid, labels: ltvGrid.map((r) => r.map((v) => v + 'x')), threshold: 3, note: 'Cells below 3x are red-tinted. GTM cost is held fixed, so more volume is only free if it costs nothing extra.' });
  out.push({ title: 'What matters most (12-month MRR, each driver +-30%)', kind: 'bars', unit: cur, items: tornado(p).map((t) => ({ label: t.label, down: t.down, up: t.up })) });
  const scen = [['Conversion halves', { conv: 0.5 }], ['Churn doubles', { churn: p.churn * 2 }], ['Volume doubles, conversion halves (spray)', { reach: 2, conv: 0.5 }], ['Price +30% and churn +30%', { arpa: p.arpa * 1.3, churn: p.churn * 1.3 }], ['Extra streams do not sell', { attach: 0 }]];
  out.push({ title: 'What-if scenarios (vs base)', kind: 'table', columns: ['Scenario', 'MRR @12 mo', 'vs base', 'LTV:CAC'], rows: [['Base case', money(B.totalMrr), '-', String(B.ltvToCac)], ...scen.map(([n, v]) => { const r = projectPlan(withVars(p, v)).base; return [n, money(r.totalMrr), (r.totalMrr >= B.totalMrr ? '+' : '') + Math.round(((r.totalMrr - B.totalMrr) / (B.totalMrr || 1)) * 100) + '%', String(r.ltvToCac)]; })] });

  // 6. Pilot
  const pil = pilotPlan(p);
  out.push({ title: `Pilot plan (${pil.weeks} weeks, budget ${money(pil.budget)})`, kind: 'table', columns: ['Channel', 'Volume', 'Leading metric', 'Kill below', 'Expect', 'Stretch', 'Paying (low / base)'], rows: pil.channels.map((c) => [c.channel, c.volume, c.firstStage, c.kill, c.expect, c.stretch, `${c.payingLow} / ${c.payingBase}`]), note: `Scale only if the run-rate of new customers reaches ${pil.scaleIf}/month. With so few paying customers, judge the pilot on the leading metric (${pil.channels.map((c) => c.firstStage).join(' / ')}); kill a channel below its kill line, double down at or above stretch. Rates are directional benchmarks - record the real ones.` });

  // 7. 30-60-90 roadmap (template: dates and thresholds come from the pilot and inflection, no LLM)
  const lead = pil.channels.map((c) => c.channel).join(' + ') || 'top channels';
  out.push({ title: '30-60-90 day plan', kind: 'table', columns: ['Window', 'Do', 'Decision rule'], rows: [
    ['Days 1-30', `Run the pilot on ${lead}; log every touch and reply; interview 5 customers about the extra streams.`, `Kill a channel below its kill line; keep at or above expect.`],
    ['Days 31-60', 'Double down on the winning channel; add one new segment from the rubric; start the extra stream customers said they would pay for.', `Continue only if new customers run at ${pil.scaleIf}/month or more.`],
    ['Days 61-90', 'Write the first case study from real customers; add a referral/partner loop; re-run this plan with measured rates.', `Re-check inflection: ${inf.customersToCoverCost} customers cover GTM cost.`],
  ] });

  // 7b. Crazy plays: unconventional, memorable GTM stunts. Ideas + ratings are the model's; reach/conversion are clamped ASSUMPTIONS; ranking, totals and the with/without comparison are code.
  let crazy = null;
  if (provider() !== 'none') {
    const r = await ctx.step('crazy GTM plays', () => ctx.llmJson({
      system: `You are a GTM growth hacker. Propose exactly 5 unconventional, memorable go-to-market plays for this company (e.g. public teardown of a prospect's funnel, free tool or calculator as bait, a challenge or competition, live demo stunt, product-as-marketing, partner swap, data report people quote, a contest with a real prize). Each must be LEGAL, HONEST and consented: no spam, no impersonation, no fake reviews, no scraping personal data, no deception. Cost is one-off in ${cur}; reach = people who realistically see or try it in 30 days; paid_* = fraction of reach that becomes paying (0 to 0.03, conservative). If a phrase the audience used fits, copy it verbatim into audience_quote, else leave it empty. impact and feasibility are 1-5 (feasibility = can one person ship it in a day). One safety_note each.`,
      prompt: `Company: ${input.company}\nOffer: ${input.offer}\nBuyer: ${input.icp}\nAUDIENCE WORDS:\n${words || '(none)'}\n\nReturn exactly {plays:[{name,what,why_it_works,audience_quote,cost,reach,paid_low,paid_base,paid_high,impact,feasibility,safety_note}]}`, schema: PLAYS_SCHEMA, label: 'plays',
    }));
    const norm = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim(), nw = norm(words);
    const clamp01 = (x, hi) => Math.min(hi, Math.max(0, +x || 0));
    const plays = (r.plays || []).slice(0, 5).map((x) => { const pr = [clamp01(x.paid_low, 0.03), clamp01(x.paid_base, 0.03), clamp01(x.paid_high, 0.03)].sort((a, b) => a - b), reach = Math.min(20000, Math.max(0, Math.round(+x.reach || 0))); const q = norm(x.audience_quote); return { ...x, reach, cost: Math.max(0, Math.round(+x.cost || 0)), pr, score: Math.min(5, Math.max(1, +x.impact || 1)) * Math.min(5, Math.max(1, +x.feasibility || 1)), quote: q.length >= 12 && nw.includes(q) ? x.audience_quote : '' }; }).sort((a, b) => b.score - a.score);
    if (plays.length) {
      const top = plays.slice(0, 3), cust = (k) => top.reduce((a, x) => a + x.reach * x.pr[k], 0), cost = top.reduce((a, x) => a + x.cost, 0), bst = withBoost(p, cust(1), cost);
      crazy = { top, boost: cust(1), cost, bst };
      out.push({ title: 'Crazy plays (ideas and ratings are model judgments; reach and conversion are ASSUMPTIONS; ranking is code)', kind: 'table', columns: ['Play', 'What', 'Why it fits what you said', 'Cost', 'Reach (30d)', 'Paying (low / base / high)', 'Score (of 25)', 'Safety'], rows: plays.map((x) => [x.name, x.what, x.quote ? '"' + x.quote + '" - ' + (x.why_it_works || '') : x.why_it_works || '', money(x.cost), x.reach, [0, 1, 2].map((k) => +(x.reach * x.pr[k]).toFixed(1)).join(' / '), x.score, x.safety_note || ''] ) });
      out.push({ title: 'With vs without the top 3 crazy plays (base case)', kind: 'table', columns: ['', 'Month MRR covers GTM cost', 'Customers @12 mo', 'MRR @12 mo', 'Cumulative cash @12 mo'], rows: [['Plan as is', bst.without.cover ?? 'beyond 60', bst.without.customers, money(bst.without.mrr), money(bst.without.cum)], ['Plus top 3 plays (one-off, month 1)', bst.with.cover ?? 'beyond 60', bst.with.customers, money(bst.with.mrr), money(bst.with.cum)]], note: `The plays add about ${crazy.boost.toFixed(1)} customers once (range ${cust(0).toFixed(1)} to ${cust(2).toFixed(1)}) for ${money(cost)}. Stunts do not repeat on their own, so they are modelled as a one-off that then churns like everyone else.` });
    }
  }

  // 8. Risks / premortem (LLM judgments, ranked in code)
  if (provider() !== 'none') {
    const r = await ctx.step('premortem: why this plan fails', () => ctx.llmJson({
      system: 'Imagine this GTM plan failed after 90 days. List up to 5 distinct reasons. Rate likelihood and impact 1-5 (judgments), one early-warning signal and one mitigation each. No statistics.',
      prompt: `Company: ${input.company}\nOffer: ${input.offer}\nBuyer: ${input.icp}\nMain channel: ${mix.rows[0]?.name}\n\nReturn {"risks":[{"risk","likelihood","impact","early_warning","mitigation"}]}`, schema: RISK_SCHEMA, label: 'risks',
    }));
    const rk = scoreRisks((r.risks || []).slice(0, 5));
    if (rk.length) out.push({ title: 'Premortem: how this fails (ranked by likelihood x impact)', kind: 'table', columns: ['Risk', 'Score (of 25)', 'Early warning', 'Mitigation'], rows: rk.map((x) => [x.risk, x.score, x.early_warning, x.mitigation]), note: 'Likelihood and impact are our judgments; the ranking is code.' });
  }

  // 9. Assumption register: everything not verified, and how to test it
  out.push({ title: 'Assumption register (what is NOT proven)', kind: 'table', columns: ['Assumption', 'Tag', 'Where it came from', 'Cheapest test'], rows: assumptionRegister({ channels, streams: p.streams, signalLift: SIGNAL_LIFT }) });

  // 10. Pitch script from the real numbers (template, so no number can drift)
  const top = mix.rows[0];
  out.unshift({ title: 'The answer in 30 seconds', kind: 'bullets', items: [
    scored[0] ? `Go after: ${scored[0].name} (rubric score ${scored[0].total}).` : 'Go after the segment with the best reachability and impact (add segments to rank them).',
    `Lead channel: ${top?.name} (${Math.round((top?.share || 0) * 100)}% of base-case customers).`,
    `Base case after 12 months: ${B.customersAtEnd} paying customers, MRR ${money(B.totalMrr)}, of which extra streams ${money(B.streamMrr)}.`,
    `Breaks even on GTM cost with ${inf.customersToCoverCost} customers (month ${inf.monthMrrCoversCost ?? 'beyond 60'}); LTV:CAC ${B.ltvToCac}.`,
    ...(crazy ? [`Crazy play to lead with: ${crazy.top[0].name} - top 3 plays add about ${crazy.boost.toFixed(1)} customers for ${money(crazy.cost)} (assumption, test it).`] : []),
    `Biggest unknown: ${tornado(p)[0].label}. First test: the ${pil.weeks}-week pilot, kill line set before we start.`,
    ...(kept.length ? [`You said: "${kept[0].quote}" - this plan answers it with: ${kept[0].we_answer}.`] : []),
  ] });
  return out;
}
