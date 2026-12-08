function runPolicyModelTests({ assert, near, equal, throws, base, account, flow, sim }) {
  function policy(s, k, roth, extra = {}) {
    Object.assign(s.finance.usPolicy, { enabled: true, start: s.projectionStartDate, indexPct: 0,
      california: false, sdiPct: 0, spouseIncomeAnnual: 0, kAccountId: k?.id ?? null,
      kEmployeeAnnual: k ? 2000 : null, matchPct: 100, matchCapAnnual: k ? 2000 : null,
      rothAccountId: roth?.id ?? null, rothMaximize: !!roth, ...extra });
  }
  let s = base('2026-01-01'); s.finance.useDetailedFlows = true;
  const k = account(s, 'traditional', 0), roth = account(s, 'roth', 0);
  policy(s, k, roth);
  const salary = flow(s, 'salary', 150000, { frequency: 'annual_rate', payDay: 31,
    start: '2026-01-01', taxTreatment: 'gross', taxPct: 30 });
  let r = sim(s), row = r.rows[0];
  near(row.usTax.federal, 2480 + 76000 * .12 + 15000 * .22, 'Federal standard deduction and pre-tax deferral applied once');
  near(row.usTax.payroll, 150000 * .0765, '401k does not reduce Social Security or Medicare wages');
  near(row.usTax.deferrals, 2000, 'Employee annual pre-tax target bounded once');
  near(row.usTax.employer, 2000, 'Annual company match capped once, not each month');
  near(row.usTax.roth, 7500, 'Eligible Roth contribution at reference annual IRA limit');
  near(row.employeeContributions, 9500, '401k and IRA each debit principal once');
  near(row.invest, row.income - 9500, 'Cash bridge includes retirement saving exactly once');
  near(row.netWorth, 150000 - row.taxes + 2000, 'Retirement principal is not new wealth; match is new compensation');
  near(row.grossIncome, 150000, 'Company match and employee saving do not inflate known gross wages');
  equal(r.meta.journal.filter(x => x.label === 'Roth IRA annual eligible contribution').length, 1, 'Roth qualification settles once at year end');
  salary.amount = 254000; r = sim(s);
  near(r.rows[0].usTax.roth, 0, 'MAGI above Roth phaseout blocks direct IRA deposits');
  salary.amount = 253000; r = sim(s);
  near(r.rows[0].usTax.roth, 750, 'Partial Roth income eligibility uses reduced annual limit');
  salary.amount = 150000;
  s.finance.usPolicy.california = true; s.finance.usPolicy.sdiPct = 1.3; r = sim(s);
  near(r.rows[0].usTax.california, 4109.92 + (136200 - 118996) * .08, 'California uses its own standard deduction and brackets');
  near(r.rows[0].usTax.sdi, 1950, 'CA SDI remains based on gross wages');
  const p = NWFinanceState.defaults().usPolicy;
  Object.assign(p, { indexPct: 0, california: false, filingStatus: 'joint', spouseIncomeAnnual: 0 });
  let t = NWFinancePolicy.emptyYear(); t.wages = 200000;
  near(NWFinancePolicy.usTax(t, p, 2026).payroll, 184500 * .062 + 200000 * .0145, 'Social Security cap is annual, Medicare uncapped');
  t.business = 20000;
  near(NWFinancePolicy.usTax(t, p, 2026).seTax, 20000 * .9235 * .029, 'Employment and business share Social Security wage cap');
  t = NWFinancePolicy.emptyYear(); t.wages = 260000; t.interest = 10000;
  near(NWFinancePolicy.usTax(t, p, 2026).niit, 380, 'Investment surtax applied once to qualifying income');
  near(NWFinancePolicy.usTax(t, p, 2026).additionalMedicare, 90, 'Joint additional Medicare threshold is not withholding threshold');
  t = NWFinancePolicy.emptyYear(); t.wages = 122200; t.gains = 20000;
  near(NWFinancePolicy.usTax(t, p, 2026).federal, 10304 + 11100 * .15, 'Long-term gains stack above ordinary taxable income');
  const old = JSON.stringify(s); sim(s);
  equal(JSON.stringify(s), old, 'Policy simulation does not mutate personal assumptions');
  k.contribSelf = '1';
  throws(() => NWCore.validate(s), 'Pre-tax plan cannot duplicate legacy contribution');
  k.contribSelf = '';
  s.finance.usPolicy.kAccountId = roth.id;
  throws(() => NWCore.validate(s), '401k requires an eligible deferred USD account');
  s.finance.usPolicy.kAccountId = k.id;
  const sc = NWFinanceState.newRecord('scenarios');
  Object.assign(sc, { name: 'Synthetic US scenario', enabled: false, status: 'confirmed', start: '2026-01-01' });
  s.finance.scenarios.push(sc); s.finance.usPolicy.scenarioId = sc.id;
  near(sim(s).rows[0].taxes, 45000, 'Disabled US scenario leaves original effective tax behavior intact');
  s = base('2026-01-01'); Object.assign(s.inputs, { currentAge: '60', retireAge: '60' });
  let retirement = account(s, 'traditional', 200000);
  s.money.annualExpense.USD = '50000'; policy(s, null, null);
  r = sim(s);
  near(r.rows[0].withdrawals, (50000 - 3220) / .9, 'Deferred withdrawal grosses up annual progressive income tax');
  near(r.rows[0].taxes, r.rows[0].withdrawals - 50000, 'Withdrawal tax is not charged twice');
  near(r.rows[0].netWorth, 200000 - r.rows[0].withdrawals, 'Snapshot tax quotes do not mutate owned balances or tax paid');
  s.accounts[0].type = 'taxable'; s.finance.accounts[retirement.id].costBasis = 100000;
  r = sim(s);
  near(r.rows[0].taxes, 0, 'Low-income long-term gains do not tax returned principal');
  near(r.rows[0].accSnapshot[0].costBasis, 75000, 'Sales retain proportional remaining basis');
  s.finance.useDetailedFlows = true; s.finance.usPolicy.gainsTreatment = 'long_term';
  flow(s, 'other', 120000, { frequency: 'annual_rate', taxTreatment: 'gross', payDay: 31 });
  flow(s, 'expense', 150000, { frequency: 'annual_rate', retirementRole: 'additional' });
  r = sim(s);
  near(r.rows[0].taxes, r.rows[0].usTax.total, 'Realized gains and ordinary income share one annual tax ledger');
  near(r.rows[0].netWorth, 200000 + 120000 - 150000 - r.rows[0].taxes,
    'Mixed-income withdrawal preserves wealth before exactly one tax charge');
  s = base('2026-01-01'); s.finance.useDetailedFlows = true;
  retirement = account(s, 'traditional', 0);
  policy(s, retirement, null, { kEmployeeAnnual: 12000, matchCapAnnual: 12000, matchSalaryPct: 10 });
  flow(s, 'salary', 60000, { frequency: 'annual_rate', payDay: 31, taxTreatment: 'gross' });
  near(sim(s).rows[0].employerContributions, 6000, 'Alternative match obeys salary percentage as well as annual dollar cap');
  s = base(); s.money.investAsset.USD = '10000';
  let pot = account(s, 'cash', 0, { rate: '50' });
  const saving = { ...NWFinanceState.newRecord('savingsPlans'), name: 'Synthetic term saving',
    enabled: true, status: 'confirmed', accountId: pot.id, start: '2030-01-01', months: 36,
    amount: 100, interestPct: 5, matchPct: 6, eligibilityAssumed: true, interestTaxPct: 15.4 };
  s.finance.savingsPlans.push(saving);
  r = sim(s, { horizonAge: 43 });
  near(r.rows[2].accSnapshot[0].balance, 3600, 'Term has exactly 36 monthly deposits');
  near(r.rows[2].netWorth, 10000, 'Conditional future grant not invented as currently owned principal');
  near(r.rows[2].income, 0, 'Term interest does not also compound as bank cash');
  const maturity = r.meta.journal.find(x => x.kind === 'income' && x.label === saving.name);
  near(maturity.conditionalGrant, 216, 'Grant is six percent of paid principal, not annual return');
  near(maturity.principalExcluded, 3600, 'Maturity principal excluded from new income');
  let interest = 0;
  for (let i = 0; i < 36; i++) {
    let begin = new Date(Date.UTC(2030, i + 1, 1)), end = new Date(Date.UTC(2033, 0, 1));
    while (begin < end) {
      const y = begin.getUTCFullYear(), next = new Date(Math.min(end.getTime(), Date.UTC(y + 1, 0, 1)));
      interest += 106 * .05 * (next - begin) / (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1));
      begin = next;
    }
  }
  near(maturity.interest, interest, 'Simple interest matches an independent dated-deposit reconstruction');
  near(r.rows[3].netWorth, 10000 + 216 + interest, 'Maturity adds only earned interest and conditional grant');
  near(r.rows[3].accSnapshot[0].balance, 0, 'Matured principal not retained in the old saving pot');
  equal(maturity.date, '2033-01-01', 'Maturity follows opening plus 36 months');
  saving.eligibilityAssumed = false; r = sim(s, { horizonAge: 43 });
  near(r.meta.journal.find(x => x.kind === 'income' && x.label === saving.name).conditionalGrant, 0, 'No grant without assumed eligibility');
  saving.months = 1.5;
  throws(() => NWCore.validate(s), 'Fractional savings terms rejected');
  s = base(); s.money.investAsset.USD = '100';
  pot = account(s, 'cash', 1000);
  const v = { ...NWFinanceState.newRecord('vehicles'), name: 'Synthetic car', enabled: true,
    status: 'confirmed', currency: 'USD', date: '2030-01-01', price: 1000, fees: 20,
    sourceAccountId: pot.id, depreciationPct: 10 };
  s.finance.vehicles.push(v); r = sim(s);
  near(r.rows[0].invest, 80, 'Vehicle uses earmarked cash pot before ordinary cash');
  near(r.rows[0].accSnapshot[0].balance, 0, 'Car purchase does not leave duplicated preparation principal');
  near(r.rows[0].realAssets, 900, 'Vehicle depreciates instead of earning stock-market returns');
  near(r.rows[0].expense, 20, 'Only acquisition fees are consumption at the purchase date');
  near(r.rows[0].netWorth, 980, 'Vehicle purchase conserves principal before fees and depreciation');
  near(r.rows[0].income, 0, 'Vehicle asset transfer is not income');
  v.price = 5000; r = sim(s);
  near(r.rows[0].realAssets, 0, 'Unfunded vehicle cannot create an asset');
  assert(r.rows[0].shortfall > 0, 'Unfunded vehicle need reported');
  pot.balance = '1200'; s.finance.accounts[pot.id].costBasis = 1200;
  s.finance.accounts[pot.id].protectBalance = true;
  v.price = 1000; v.releaseRemainder = true;
  r = sim(s);
  near(r.rows[0].invest, 280, 'Successful purchase releases only unused vehicle source cash');
  near(r.rows[0].accSnapshot[0].balance, 0, 'Released vehicle pot has no residual balance');
  near(r.rows[0].accSnapshot[0].costBasis, 0, 'Released vehicle pot has no residual basis');
  near(r.rows[0].income, 0, 'Vehicle reserve release is not new earnings');
  near(r.rows[0].netWorth, 1180, 'Reserve release does not create or destroy wealth');
  equal(r.meta.journal.filter(e => e.kind === 'vehicle-reserve-release').length, 1, 'Reserve released once after purchase');
  v.price = 5000; r = sim(s);
  near(r.rows[0].accSnapshot[0].balance, 1200, 'Unfunded purchase leaves its protected reserve intact');
  equal(r.meta.journal.filter(e => e.kind === 'vehicle-reserve-release').length, 0, 'Unfunded purchase cannot release reserve');
  v.price = 1000; v.releaseRemainder = false; r = sim(s);
  near(r.rows[0].accSnapshot[0].balance, 180, 'Legacy purchase leaves reserve intact unless release selected');
  v.releaseRemainder = true; pot.currency = 'KRW'; pot.balance = '2400000';
  s.finance.accounts[pot.id].costBasis = 2400000;
  s.finance.cash.KRW = { ratePct: 10, interestTaxPct: 0, confirmed: true };
  const otherPot = account(s, 'cash', 500);
  r = sim(s);
  near(r.rows[0].invest, 100 + 180 * 1.1, 'Released reserve stays in source currency and earns its bank rate');
  near(r.rows[0].accSnapshot.find(a => a.id === otherPot.id).balance, 500, 'Unrelated cash pot is not swept');
  const savedVehicle = NWCore.validate(JSON.parse(JSON.stringify(NWCore.validate(s)))).finance.vehicles[0];
  equal(savedVehicle.releaseRemainder, true, 'Vehicle release setting survives backup round trip');
  const ordinary = account(s, 'taxable', 0);
  for (const c of ['USD', 'KRW']) s.finance.cashReserves[c] = { emergencyAmount: 0, earmarkAmount: 0 };
  s.finance.allocations.push({ ...NWFinanceState.newRecord('allocations'), name: 'Synthetic surplus',
    enabled: true, status: 'confirmed', currency: 'USD', accountId: ordinary.id, percentPct: 100 });
  near(sim(s).rows[0].autoInvested, 0, 'Reserve principal release cannot initiate surplus investing');
  s.finance.savingsPlans.push({ ...NWFinanceState.newRecord('savingsPlans'), name: 'Synthetic locked source',
    enabled: true, status: 'confirmed', accountId: pot.id, start: '2030-01-01', months: 36,
    amount: 0, interestPct: 0, matchPct: 0, interestTaxPct: 0 });
  s.money.investAsset.USD = '2000';
  r = sim(s);
  near(r.rows[0].accSnapshot.find(a => a.id === pot.id).balance, 1200, 'Vehicle cleanup does not sweep locked term savings');
  equal(r.meta.journal.filter(e => e.kind === 'vehicle-reserve-release').length, 0, 'Locked source is excluded from reserve release');
  s = base('2026-01-01'); s.inputs.retireAge = '40'; s.finance.useDetailedFlows = true;
  const dividendAccount = account(s, 'taxable', 1000000, { rate: '1.5' });
  Object.assign(s.finance.accounts[dividendAccount.id], { dividendYieldPct: 1.5, dividendTaxPct: 80,
    dividendSettlement: 'reinvest_until_retirement', qualifiedDividends: false });
  policy(s, null, null);
  flow(s, 'other', 100000, { frequency: 'annual_rate', taxTreatment: 'gross', continueAfterRetirement: true });
  r = sim(s); row = r.rows[0];
  near(row.investmentIncome, 15000, 'Annual US ledger recognizes gross dividends once');
  near(row.usTax.agi, 115000, 'Cash dividends enter MAGI exactly once');
  near(row.accSnapshot[0].costBasis, 1000000, 'US tax settlement does not reduce original basis on cash dividends');
  near(row.accSnapshot[0].balance, 1000000, 'US cash dividend pays tax from the distribution, not share principal');
  near(row.netWorth, 1115000 - row.taxes, 'US tax replaces effective rate instead of charging both');
  near(row.taxes, row.usTax.total, 'Cash-dividend tax matches the single progressive ledger');
  s.finance.accounts[dividendAccount.id].wrapper = 'isa_kr';
  s.finance.accounts[dividendAccount.id].isaStart = '2026-01-01';
  near(sim(s).rows[0].paidDividendsNet, 0, 'ISA approximation under US policy also retains dividends internally');
  s = base('2040-01-01'); s.finance.useDetailedFlows = true; s.money.investAsset.USD = '100000';
  flow(s, 'expense', 100, { start: '2036-01-01', end: '2041-01-01', retirementRole: 'additional' });
  flow(s, 'expense', 100, { start: '2036-01-01', end: '2042-01-01', retirementRole: 'additional' });
  r = sim(s, { horizonAge: 42 });
  near(r.rows[0].expense, 2400, 'Both synthetic parent support streams remain in the first year');
  near(r.rows[1].expense, 1200, 'Only the second synthetic parent stream remains in the second year');
  near(r.rows[2].expense, 0, 'Both synthetic parent support streams end before the third year');
  const isa = NWFinancePolicy.isaWithdraw({ balance: 1000, costBasis: 500 }, 1000, 100, .099);
  near(isa.tax, 39.6, 'ISA tax applies only to modeled eligible gain beyond remaining exemption');
  near(isa.costBasis, 0, 'ISA full settlement consumes basis once');
  const partial = NWFinancePolicy.isaWithdraw({ balance: 1000, costBasis: 500 }, 100, 100, .099);
  near(partial.tax, 0, 'ISA partial settlement can use remaining exemption');
  near(partial.isaExemptionUsed, 50, 'ISA exemption consumed by gain rather than principal');
  equal(NWFinancePolicy.addMonths('2032-01-31', 1), '2032-02-29', 'Term date helper clamps leap-month days');
}
