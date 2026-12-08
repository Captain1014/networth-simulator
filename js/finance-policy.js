/* Planning estimates, not tax-return preparation. Sources: IRS RP 2025-32,
 * IRS Notice 2025-67, SSA 2026 COLA, CA FTB 2026 schedules and EDD DE201.
 * Future indexed dollar amounts use the saved assumption, not enacted limits.
 * Excludes treaty/PFIC rules, AMT, itemization, credits and loss carryforwards. */
(() => {
  'use strict';
  const FED = {
    joint: [24800, 100800, 211400, 403550, 512450, 768700],
    single: [12400, 50400, 105700, 201775, 256225, 640600],
  };
  const CA = {
    joint: [22912, 54314, 85722, 118996, 150394, 768218, 921854, 1536426],
    single: [11456, 27157, 42861, 59498, 75197, 384109, 460927, 768213],
  };
  function positive(n) { return Math.max(0, n || 0); }
  function indexed(policy, year) { return Math.pow(1 + policy.indexPct / 100, Math.max(0, year - 2026)); }
  function progressive(income, ceilings, rates, scale = 1) {
    let tax = 0, lower = 0;
    for (let i = 0; i < rates.length; i++) {
      const upper = i < ceilings.length ? ceilings[i] * scale : Infinity;
      tax += Math.max(0, Math.min(income, upper) - lower) * rates[i];
      lower = upper;
      if (income <= upper) break;
    }
    return tax;
  }
  function emptyYear() {
    return { wages: 0, business: 0, interest: 0, ordinary: 0, gains: 0, qualified: 0,
      deferred: 0, deferrals: 0, employer: 0, roth: 0, paid: 0 };
  }
  function usTax(t, policy, year) {
    const scale = indexed(policy, year), joint = policy.filingStatus === 'joint';
    const filing = joint ? 'joint' : 'single';
    const wages = positive(t.wages), business = positive(t.business);
    const seBase = business * .9235, ssCap = 184500 * scale;
    const seTax = Math.min(seBase, Math.max(0, ssCap - wages)) * .124 + seBase * .029;
    const payroll = Math.min(wages, ssCap) * .062 + wages * .0145;
    const additionalMedicare = Math.max(0, wages + seBase - (joint ? 250000 : 200000)) * .009;
    const ordinary = wages + (t.business || 0) + (t.interest || 0) + (t.ordinary || 0) +
      (t.deferred || 0) + (policy.spouseIncomeAnnual || 0) - (t.deferrals || 0) - seTax / 2;
    const preferential = positive(t.gains) + positive(t.qualified);
    const agi = Math.max(0, ordinary + preferential);
    const standard = (joint ? 32200 : 16100) * scale;
    const ordinaryTaxable = Math.max(0, ordinary - standard);
    const totalTaxable = Math.max(0, ordinary + preferential - standard);
    const preferredTaxable = Math.max(0, totalTaxable - ordinaryTaxable);
    const zero = (joint ? 98900 : 49450) * scale;
    const middle = (joint ? 613700 : 545500) * scale;
    const capitalTax = Math.max(0, Math.min(ordinaryTaxable + preferredTaxable, middle) -
      Math.max(ordinaryTaxable, zero)) * .15 +
      Math.max(0, ordinaryTaxable + preferredTaxable - Math.max(ordinaryTaxable, middle)) * .20;
    const federalOrdinary = progressive(ordinaryTaxable, FED[filing], [.1, .12, .22, .24, .32, .35, .37], scale);
    // The preferential worksheet compares this with ordinary-rate tax.
    const federal = Math.min(federalOrdinary + capitalTax,
      progressive(totalTaxable, FED[filing], [.1, .12, .22, .24, .32, .35, .37], scale));
    const stateTaxable = Math.max(0, ordinary + preferential - (joint ? 11800 : 5900) * scale);
    const california = policy.california ? progressive(stateTaxable, CA[filing],
      [.01, .02, .04, .06, .08, .093, .103, .113, .123], scale) +
      Math.max(0, stateTaxable - 1000000) * .01 : 0;
    const sdi = policy.california ? wages * policy.sdiPct / 100 : 0;
    const investment = positive(t.interest) + preferential + positive(t.investmentOrdinary);
    const niit = .038 * Math.min(investment, Math.max(0, agi - (joint ? 250000 : 200000)));
    return { federal, california, payroll, seTax, additionalMedicare, sdi, niit, agi,
      total: federal + california + payroll + seTax + additionalMedicare + sdi + niit,
      referenceYear: 2026, projected: year !== 2026 };
  }
  function rothLimit(t, policy, year, age) {
    const scale = indexed(policy, year), joint = policy.filingStatus === 'joint';
    const low = (joint ? 242000 : 153000) * scale;
    const high = (joint ? 252000 : 168000) * scale;
    const cap = (7500 + (age >= 50 ? 1100 : 0)) * scale;
    const seBase = positive(t.business) * .9235;
    const seTax = Math.min(seBase, Math.max(0, 184500 * scale - positive(t.wages))) * .124 + seBase * .029;
    const compensation = positive(t.wages) + Math.max(0, positive(t.business) - seTax / 2);
    const magi = usTax(t, policy, year).agi;
    const eligible = magi >= high - 1e-7 ? 0 : magi <= low + 1e-7 ? cap : cap * (high - magi) / (high - low);
    // Current IRA phaseout rounding is to $10, with a $200 minimum if eligible.
    const reduced = eligible > 0 ? Math.max(200, Math.ceil((eligible - 1e-7) / 10) * 10) : 0;
    return { limit: Math.max(0, Math.min(compensation, cap, reduced) - (policy.otherIraAnnual || 0)),
      magi, phaseoutFrom: low, phaseoutTo: high, referenceLimit: cap };
  }
  function addMonths(date, count) {
    const [y, m, d] = date.split('-').map(Number);
    const last = new Date(Date.UTC(y, m - 1 + count + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1 + count, Math.min(d, last))).toISOString().slice(0, 10);
  }
  function isaWithdraw(a, needed, exemption, taxRate) {
    const balance = a.balance, basis = a.costBasis ?? balance;
    const gainFraction = balance > 0 ? Math.max(0, balance - basis) / balance : 0;
    let gross = needed;
    if (gross * gainFraction > exemption) gross = Math.max(0, needed - exemption * taxRate) / (1 - gainFraction * taxRate);
    gross = Math.min(balance, gross);
    const gain = gross * gainFraction, used = Math.min(gain, exemption);
    const tax = Math.max(0, gain - used) * taxRate;
    return { gross, tax, net: gross - tax, balance: Math.max(0, balance - gross),
      costBasis: Math.max(0, basis * (1 - (balance > 0 ? gross / balance : 0))),
      deferredCompensation: 0, ordinaryIncome: 0, isaExemptionUsed: used,
      shortfall: Math.max(0, needed - gross + tax) };
  }
  window.NWFinancePolicy = { progressive, indexed, usTax, rothLimit, emptyYear, addMonths, isaWithdraw };
})();
