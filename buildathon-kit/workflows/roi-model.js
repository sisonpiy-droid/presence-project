// Funnel/ROI business case with tagged inputs, break-even and sensitivity. Arithmetic is code; the narrative may not change the numbers.
import { input as tagged, recoveryModel, sensitivity, breakEvenLift, provenance } from '../lib/funnel.js';
import { provider } from '../lib/llm.js';

const inr = (n) => (n < 0 ? '-' : '') + 'Rs ' + Math.abs(Math.round(n)).toLocaleString('en-IN');

export default {
  id: 'roi-model',
  title: 'ROI Business Case',
  description: 'Turn funnel numbers into a defensible business case: every input tagged VERIFIED/CLAIM/ASSUMPTION, break-even lift, zero/half/full-lift sensitivity.',
  inputs: [
    { key: 'monthlyStarts', label: 'Monthly funnel starts', type: 'number', required: true, default: 10000 },
    { key: 'completionRate', label: 'Current completion rate (0-1)', type: 'number', required: true, default: 0.4 },
    { key: 'valuePerCompletion', label: 'Value per completion (Rs)', type: 'number', required: true, default: 500 },
    { key: 'liftRelative', label: 'Claimed relative lift (0.15 = +15%)', type: 'number', required: true, default: 0.15 },
    { key: 'monthlyCost', label: 'Monthly cost of the solution (Rs)', type: 'number', required: true, default: 200000 },
    { key: 'liftSource', label: 'Source of the lift number (URL or "assumption")', type: 'text', default: 'assumption' },
    { key: 'startsSource', label: 'Source of the funnel numbers', type: 'text', default: 'assumption' },
    { key: 'audience', label: 'Audience for the narrative', type: 'text', default: 'CFO' },
  ],
  async run(input, ctx) {
    const isUrl = (s) => /^https?:\/\//.test(s);
    const i = {
      monthlyStarts: tagged(input.monthlyStarts, isUrl(input.startsSource) ? 'VERIFIED' : 'ASSUMPTION', input.startsSource),
      completionRate: tagged(input.completionRate, isUrl(input.startsSource) ? 'VERIFIED' : 'ASSUMPTION', input.startsSource),
      valuePerCompletion: tagged(input.valuePerCompletion, 'ASSUMPTION'),
      liftRelative: tagged(input.liftRelative, isUrl(input.liftSource) ? 'CLAIM' : 'ASSUMPTION', input.liftSource),
      monthlyCost: tagged(input.monthlyCost, 'ASSUMPTION'),
    };
    const sens = await ctx.step('compute scenarios', async () => sensitivity(i));
    const be = breakEvenLift(i);
    const base = recoveryModel(i);
    const rows = sens.map((s, k) => ({
      rank: k + 1, name: s.liftScale === 0 ? 'No lift' : s.liftScale === 1 ? 'Claimed lift' : `${s.liftScale * 100}% of claimed lift`,
      extra_completions: s.extraCompletionsPerMonth, monthly_net: inr(s.monthlyNet), npv_12m: inr(s.npv), positive: s.positive ? 'yes' : 'no',
      why_now: `Net ${inr(s.monthlyNet)}/month`, evidence: provenance(i).map((p) => ({ claim: `${p.input} = ${p.value}`, url: isUrl(p.source) ? p.source : undefined, quote: p.source && !isUrl(p.source) ? p.source : undefined, tag: p.tag })),
    }));

    let report = `Base case: ${base.extraCompletionsPerMonth} extra completions/month, net ${inr(base.monthlyNet)}/month, 12-month NPV ${inr(base.npv)}. The solution pays for itself if relative lift is at least ${(be * 100).toFixed(1)}% (claimed: ${(input.liftRelative * 100).toFixed(1)}%).`;
    if (provider() !== 'none') {
      report = await ctx.step('write narrative', () => ctx.llmText({
        system: 'Write a 120-word business-case summary. Use ONLY the numbers provided; do not change, round differently or add numbers. Flag which inputs are ASSUMPTION or CLAIM.',
        prompt: `Audience: ${input.audience}\nNumbers: ${JSON.stringify({ base: { ...base, _payback: undefined }, breakEvenLift: be, inputs: provenance(i) })}`, label: 'roi-narrative',
      }));
    }
    return {
      columns: ['rank', 'name', 'extra_completions', 'monthly_net', 'npv_12m', 'positive'], rows, report,
      proof: { stats: [{ label: 'break-even lift', value: `${(be * 100).toFixed(1)}%` }, { label: 'base monthly net', value: inr(base.monthlyNet) }, { label: 'inputs from a cited source', value: String(provenance(i).filter((p) => p.tag !== 'ASSUMPTION').length) + '/5' }], limitation: 'Lift is a claim or assumption until a pilot measures it. Treat as a range, not a forecast.' },
    };
  },
};
