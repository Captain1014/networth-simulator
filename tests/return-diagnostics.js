function runReturnDiagnosticTests({ assert, near, equal, base, account, sim }) {
  let s = base(); s.money.investAsset.USD = '1000';
  s.finance.cash.USD = { ratePct: 10, interestTaxPct: 0, confirmed: true };
  account(s, 'cash', 100, { rate: '10' });
  account(s, 'taxable', 1000, { rate: '6' });
  let r = sim(s), row = r.rows[0];
  near(row.income, 100, 'Original main-cash income remains unchanged');
  near(row.bankInterestNet, 100, 'Main bank interest diagnostic is independently known');
  near(row.namedCashInterestNet, 10, 'Named cash interest is not lost from income explanation');
  near(row.marketPriceChange, 60, 'Market price change separated from bank interest');
  near(row.netWorth, 2270, 'Display diagnostics create no additional wealth');
  s = base();
  const stock = account(s, 'taxable', 1000, { rate: '10' });
  s.finance.accounts[stock.id].dividendYieldPct = 2;
  s.finance.accounts[stock.id].dividendTaxPct = 25;
  r = sim(s); row = r.rows[0];
  assert(row.retainedDividendsNet > 0, 'Reinvested dividends have their own non-price diagnostic');
  near(row.netWorth, 1000 + row.marketPriceChange + row.retainedDividendsNet,
    'Reinvested dividends and price change reconcile once to ending wealth');
  near(row.income, 0, 'Recording retained earnings does not change main cash or allocation math');
  s = base(); s.money.annualExpense.USD = '1000';
  const selling = account(s, 'taxable', 1000);
  Object.assign(s.finance.accounts[selling.id], { costBasis: 600, capitalGainsTaxPct: 20 });
  r = sim(s); row = r.rows[0];
  near(row.withdrawals, 1000, 'Actual gross withdrawal unchanged');
  near(row.brokerageBasisSold, 600, 'Withdrawal identifies returned modeled basis');
  near(row.realizedBrokerageGain, 400, 'Withdrawal identifies gain rather than taxing all principal');
  near(row.marketPriceChange, 0, 'Realizing previously owned gain is not another valuation gain');
  near(row.paidExpense, 920, 'Net proceeds fund spending after one gain-tax charge');
  near(row.shortfall, 80, 'Display changes do not conceal an unfunded need');
  s = base();
  const toy = account(s, 'taxable', 1000, { rate: '6' });
  s.finance.accounts[toy.id].volatilityPct = 15;
  const compiled = NWFinanceTimeline.compile(s, { horizonAge: Number(s.inputs.currentAge) });
  const random = NWFinanceEngine.rng('independent-toy');
  let expected = 1000;
  for (const segment of compiled.segments) {
    const u = Math.max(1e-12, random()), v = random();
    const shock = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    expected *= Math.exp((Math.log(1.06) - .15 * .15 / 2) * segment.fraction +
      .15 * Math.sqrt(segment.fraction) * shock);
  }
  r = sim(s, { random: NWFinanceEngine.rng('independent-toy') });
  near(r.rows[0].netWorth, expected, 'MC drift and square-root time volatility match an independent trajectory');
  s = base(); s.inputs.retireAge = s.inputs.currentAge;
  s.money.annualExpense.USD = '1000';
  account(s, 'roth', 10000, { retireDrawAge: '60' });
  const mc = NWFinanceEngine.monteCarlo(s, { horizonAge: 40, runs: 3, seed: 'shortfall-diagnostics' });
  equal(mc.successCount, 0, 'Locked wealth is not a funded spending path');
  equal(mc.firstShortfallCounts, [{ year: 2030, age: 40, paths: 3 }], 'First-shortfall histogram accounts for every failed path');
  equal(mc.bridgeFailureCount, 3, 'Access-bridge failures are distinguished from post-access depletion');
  assert(mc.p50[0] > 0, 'Positive net worth does not incorrectly erase funding failure');
}
