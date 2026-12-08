async function runYearDetailTests({ assert, equal, near }) {
  const original = captureState();
  const state = NWCore.emptyState();
  state.projectionStartDate = '2030-11-25';
  state.fx = { base: 'USD', quote: 'KRW', rate: 2000, date: NWCore.today(), fetchedAt: new Date().toISOString(), source: 'manual' };
  Object.assign(state.inputs, { currentAge: '30', retireAge: '60', inflation: '0', wageGrowthRate: '0', returnRate: '0', returnVolatility: '0' });
  state.money.investAsset.USD = '1000'; state.money.rentalDepositAsset.USD = '200';
  state.finance.useDetailedFlows = true; state.finance.model.runs = 2;
  for (const c of ['USD', 'KRW']) {
    state.finance.cash[c] = { ratePct: 0, interestTaxPct: 0, confirmed: true };
    state.finance.cashReserves[c] = { emergencyAmount: c === 'USD' ? 300 : 0, earmarkAmount: 0 };
  }
  function account(s, type, amount, cfg = {}, extra = {}) {
    const a = { id: s.accounts.length + 1, name: 'Synthetic ' + type, type, currency: 'USD', balance: String(amount), rate: '0', ...extra };
    s.accounts.push(a); s.finance.accounts[a.id] = { costBasis: amount, taxConfirmed: true, effectiveTaxPct: 0,
      capitalGainsTaxPct: 0, dividendTaxPct: 0, interestTaxPct: 0, volatilityPct: 0, ...cfg };
    return a;
  }
  function flow(kind, amount, extra = {}) {
    const f = NWFinanceState.newRecord('flows');
    Object.assign(f, { name: 'Synthetic ' + kind, status: 'confirmed', kind, currency: 'USD', amount,
      frequency: 'monthly', start: state.projectionStartDate, taxTreatment: 'net', growthPct: 0, ...extra });
    state.finance.flows.push(f); return f;
  }
  const broker = account(state, 'taxable', 500);
  account(state, 'dc_kr', 0, { employerFixedAnnual: 1200, employerPayMonth: 12, employerPayDay: 31, employerScheduleConfirmed: true });
  const salary = flow('salary', 1000, { payDay: 31 });
  const business = flow('business', 250, { taxTreatment: 'gross', taxPct: 20, businessCost: 50 });
  flow('expense', 200);
  const rule = NWFinanceState.newRecord('allocations');
  Object.assign(rule, { name: 'Synthetic auto', enabled: true, status: 'confirmed', currency: 'USD', accountId: broker.id, percentPct: 50 });
  state.finance.allocations.push(rule);
  state.events = [
    { id: 1, type: 'deposit-return', currency: 'USD', value: '200', date: '2031-01-01', name: 'Synthetic refund', depositId: 'initial-USD' },
    { id: 2, type: 'deposit-pay', currency: 'USD', value: '500', date: '2031-01-01', name: 'Synthetic new lease', depositId: 'new-test-lease' },
  ];
  const calculate = (s, options = {}) => {
    const r = NWFinanceEngine.simulate(s, { horizonAge: 31, ...options }); r.rows.financeMeta = r.meta; return r.rows;
  };
  const sum = list => list.reduce((a, n) => a + n, 0);
  try {
    const normalized = NWCore.validate(state), rows = calculate(normalized);
    const first = annualDetailData(rows, 2030, normalized), next = annualDetailData(rows, 2031, normalized);
    equal(first.income.find(g => g.label === salary.name).entries.length, 2, 'First-year detail counts full scheduled payroll twice');
    near(first.income.find(g => g.label === salary.name).amount, 2000, 'First-year payroll is not prorated a second time');
    near(first.income.find(g => g.label === business.name).gross, 300, 'Business detail separates partial-month gross receipts');
    near(first.income.find(g => g.label === business.name).businessCost, 60, 'Business costs are deducted once');
    near(first.income.find(g => g.label === business.name).tax, 48, 'Business deductions agree with positive profit');
    near(first.row.income, 2192, 'Annual cash income reconciles to salary plus business net');
    near(first.row.expense, 240, 'Partial first-year spending uses month overlap');
    near(first.row.autoInvested, 976, 'Detail investment transfer agrees with two monthly surplus checks');
    near(first.row.invest, 1976, 'Independent first-year bank-cash balance');
    near(first.assetChange, 0, 'Transfers and employer compensation are not fabricated investment gains');
    near(first.row.netWorth, 1700 + 2192 - 240 + 1200 * 37 / 365, 'Independent first-year net worth with employer contribution');
    near(sum(first.cashEquation), first.row.invest, 'First-year cash waterfall sums to bank cash');
    near(sum(first.wealthEquation), first.row.netWorth, 'First-year wealth waterfall sums to net worth');
    near(first.incomeRemainder, 0, 'Known source income exhausts annual income');
    near(first.expenseRemainder, 0, 'Known spending sources exhaust annual expense');
    near(next.opening.netWorth, first.row.netWorth, 'Later year starts at previous year-end, not initial balance');
    near(next.assetCash, -300, 'Refund and payment produce a net asset transfer, not consumption');
    near(next.assetCashAdjustment, 0, 'Dated asset movements independently match cash adjustment');
    near(next.row.autoInvested, 230 + 11 * 480, 'Deposit funding lowers January eligible surplus; refund is not new earnings');
    near(next.assetChange, 0, 'Deposit asset movement preserves wealth');
    near(next.row.netWorth, first.row.netWorth + 11520 + 1200, 'Independent second-year net-worth balance');

    const withdrawal = NWCore.emptyState(); withdrawal.projectionStartDate = '2030-01-01'; withdrawal.fx = state.fx;
    Object.assign(withdrawal.inputs, { currentAge: '30', retireAge: '60', inflation: '0' });
    withdrawal.money.annualExpense.USD = '1000';
    account(withdrawal, 'taxable', 500);
    account(withdrawal, 'traditional', 1000, { effectiveTaxPct: 20 }, { retireDrawAge: '30' });
    const w = annualDetailData(calculate(withdrawal), 2030, NWCore.validate(withdrawal));
    near(w.withdrawalTax, 125, 'Withdrawal tax is distinguished from already-net payroll deductions');
    near(w.assetChange, 0, 'Withdrawal principal and tax do not become spurious market returns');
    near(w.row.netWorth, 375, 'Withdrawal reconciliation has independent expected ending wealth');
    near(w.assetCashAdjustment, 0, 'Asset-funded expenses match cash bridge without phantom bank income');

    const loan = NWCore.emptyState(); loan.projectionStartDate = '2030-01-01'; loan.fx = state.fx;
    Object.assign(loan.inputs, { currentAge: '30', retireAge: '60', mortgageRate: '10', inflation: '0' });
    loan.money.investAsset.USD = '10000'; loan.money.mortgage.USD = '1000';
    const debt = annualDetailData(calculate(loan), 2030, NWCore.validate(loan));
    near(debt.assetChange, 0, 'Loan principal payments are not investment losses');
    near(debt.row.netWorth, 9000 - debt.row.debtInterest, 'Only accrued interest reduces debt-case wealth');
    near(debt.assetCashAdjustment, 0, 'Loan payments appear once in bank cash');

    const tc = structuredClone(state); tc.finance.flows = []; tc.events = []; tc.finance.allocations = [];
    const parent = NWFinanceState.newRecord('flows');
    Object.assign(parent, { name: 'Synthetic total compensation', kind: 'gross_tc', amount: 12000,
      currency: 'USD', frequency: 'annual_rate', start: '2030-01-01', status: 'confirmed',
      taxTreatment: 'gross', taxPct: 20, cashSharePct: 50, growthPct: 0 });
    tc.projectionStartDate = '2030-01-01'; tc.finance.flows.push(parent);
    const comp = annualDetailData(calculate(tc), 2030, NWCore.validate(tc));
    near(comp.income[0].gross, 6000, 'TC explanation shows settled cash gross, not entire compensation target');
    near(comp.income[0].amount, 4800, 'TC cash gross minus deductions equals actual income');

    const rewards = structuredClone(state);
    for (const [id, amount, settlement, destination] of [
      ['cash-award', 1000, 'cash', null], ['retirement-award', 500, 'retirement_account', 2],
    ]) {
      const benefit = NWFinanceState.newRecord('dbBenefits');
      Object.assign(benefit, { id, name: id, enabled: true, status: 'confirmed', currency: 'USD',
        expectedAmount: amount, effectiveTaxPct: 20, paymentDate: '2030-12-31',
        settlement, destinationAccountId: destination, separateEntitlementConfirmed: true });
      rewards.finance.dbBenefits.push(benefit);
    }
    const grant = NWFinanceState.newRecord('rsu');
    Object.assign(grant, { name: 'Synthetic stock award', status: 'confirmed', currency: 'USD',
      grantTotal: 400, accountId: 1, taxPct: 25, saleMode: 'hold',
      schedule: [{ date: '2030-12-31', amount: 400 }] });
    rewards.finance.rsu.push(grant);
    const held = annualDetailData(calculate(rewards), 2030, NWCore.validate(rewards));
    near(held.incomeRemainder, 0, 'Cash retirement award is included once in the income breakdown');
    near(held.income.find(g => g.kind === 'db-new-benefit').gross, 1000, 'DB gross and net are not confused');
    near(held.assetChange, 0, 'Held shares and retirement-directed benefit are not market gains');
    near(held.row.netWorth, first.row.netWorth + 1500, 'Net award wealth increases by independently calculated value');
    near(held.assetCashAdjustment, 0, 'Non-cash awards do not create bank cash');
    grant.saleMode = 'sell';
    const soldAward = annualDetailData(calculate(rewards), 2030, NWCore.validate(rewards));
    near(soldAward.income.find(g => g.kind === 'rsu-vesting').amount, 300, 'Sold-at-vest RSU adds only net cash to income');
    near(soldAward.incomeRemainder, 0, 'RSU cash reconciles without duplicate compensation');
    near(soldAward.assetChange, 0, 'RSU withholding is not subtracted from net cash twice');
    assert(!annualDetailData(calculate(state, { recordJournal: false }), 2030, NWCore.validate(state)).complete,
      'Disabled journal is not mistaken for an empty but complete breakdown');

    applyWorkspaceState(state); renderAll(); mTab('table');
    const fingerprint = financeModelFingerprint(captureState());
    const button = document.querySelector('#tblBody tr .year-detail-button');
    equal(button.tagName, 'BUTTON', 'Annual row has native keyboard-accessible button');
    button.focus(); button.click();
    assert(document.querySelector('#yearDetailOverlay [role="dialog"]'), 'Year detail has dialog semantics');
    assert(document.querySelector('.app').inert, 'Background is inert while reviewing annual detail');
    assert(document.querySelector('#yearIncome [data-component="income-total"]').textContent.includes(nativeMoney(2192, 'USD')), 'Detail displays exact currency totals, not compact K/M');
    assert(document.getElementById('yearIncome').textContent.includes('2'), 'Salary deposit count is visible');
    near(Number(document.querySelector('#yearCashBridge [data-component="ending"]').dataset.value), 1976, 'Visible cash bridge matches actual row');
    equal(financeModelFingerprint(captureState()), fingerprint, 'Opening detail does not change financial assumptions');
    const last = [...document.querySelectorAll('#yearDetailOverlay button, #yearDetailOverlay summary')].filter(isPresented).at(-1);
    last.focus(); last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    assert(document.activeElement.classList.contains('year-detail-back'), 'Annual dialog traps keyboard focus');
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert(!document.getElementById('yearDetailOverlay') && !document.querySelector('.app').inert, 'Escape closes annual review');
    assert(document.activeElement === button, 'Closing returns keyboard focus to the year');
    document.querySelector('#tblBody tr [data-column="income"]').click();
    assert(document.getElementById('yearDetailOverlay'), 'Clicking any non-control cell opens its annual detail');
    closeYearDetail();
    const detail = document.getElementById('showCalculationDetails'); detail.checked = true; detail.dispatchEvent(new Event('change'));
    document.querySelector('#tblBody tr .year-detail-button').click();
    assert(document.getElementById('yearDetailOverlay'), 'Full calculation table also supports annual review');
    closeYearDetail(); detail.checked = false; detail.dispatchEvent(new Event('change'));
    document.getElementById('showRetireOnly').checked = true; renderAll();
    const filteredYear = Number(document.querySelector('#tblBody tr').dataset.year);
    const filtered = annualDetailData(UI.rows, filteredYear, captureState());
    near(filtered.opening.netWorth, UI.rows.find(r => r.year === filteredYear - 1).netWorth, 'Retirement-only filter keeps correct opening-year balance');
    document.getElementById('showRetireOnly').checked = false; renderAll();

    const unknown = structuredClone(state);
    Object.assign(unknown.finance.flows.find(x => x.kind === 'business'), { taxPct: null, businessCost: null });
    applyWorkspaceState(unknown); renderAll(); openYearDetail(2030);
    assert(document.querySelector('#yearIncome .year-detail-warning'), 'Unverified business revenue is not silently called profit');
    assert(document.getElementById('yearDetailOverlay').scrollWidth <= window.innerWidth, 'Annual detail fits mobile/desktop viewport');
    closeYearDetail();
    const savedRows = UI.rows;
    UI.rows = savedRows.slice(); UI.rows.financeMeta = { ...savedRows.financeMeta, journal: savedRows.financeMeta.journal.slice(0, 2),
      assumptions: { ...savedRows.financeMeta.assumptions, recordLimit: 2 } };
    assert(!annualDetailData(UI.rows, 2030, captureState()).complete, 'Truncated journal is detected');
    openYearDetail(2030);
    equal(document.querySelectorAll('#yearIncome .year-source-card').length, 0, 'Partial journal does not fabricate a complete source breakdown');
    assert(document.querySelector('#yearIncome [data-component="income-total"]'), 'Authoritative annual totals remain available without journal');
    closeYearDetail(); UI.rows = savedRows;
    const shortage = NWCore.emptyState(); shortage.projectionStartDate = '2030-01-01'; shortage.fx = state.fx;
    Object.assign(shortage.inputs, { currentAge: '30', retireAge: '60', inflation: '0' });
    shortage.money.annualExpense.USD = '1000'; account(shortage, 'roth', 1000);
    applyWorkspaceState(shortage); renderAll(); openYearDetail(2030);
    const unfunded = annualDetailData(UI.rows, 2030, captureState());
    near(unfunded.row.expense, 1000, 'Unfunded detail still shows full spending need');
    near(unfunded.row.paidExpense, 0, 'Unfunded detail does not pretend spending was paid');
    assert(document.querySelector('#yearDetailOverlay .year-detail-danger'), 'Annual review warns when locked wealth cannot pay bills');
    closeYearDetail();
    const split = NWCore.emptyState(); split.projectionStartDate = '2030-01-01'; split.fx = state.fx;
    Object.assign(split.inputs, { currentAge: '30', retireAge: '60', inflation: '0', wageGrowthRate: '0', returnVolatility: '0' });
    split.money.investAsset.USD = '1000';
    split.finance.cash.USD = { ratePct: 10, interestTaxPct: 0, confirmed: true };
    split.finance.cash.KRW = { ratePct: 0, interestTaxPct: 0, confirmed: true };
    account(split, 'cash', 100, {}, { rate: '10' });
    account(split, 'taxable', 1000, {}, { rate: '6' });
    applyWorkspaceState(split); renderAll();
    const unchanged = financeModelFingerprint(captureState());
    equal(document.querySelector('#tblBody tr [data-column=\"income\"]').textContent, fmt(110), 'Cash-income column includes interest retained in another cash account');
    equal(document.querySelector('#tblBody tr [data-column=\"marketChange\"]').textContent, fmt(60), 'Price-change column excludes cash interest');
    equal(document.querySelector('#tblBody tr [data-column=\"cash\"]').textContent, fmt(1210), 'Cash-balance column includes accessible cash pots');
    const exportLines = financeExportTable(UI.rows, false).split(String.fromCharCode(10));
    equal(exportLines[0].split('|').length, exportLines[2].split('|').length, 'Return/withdrawal export headers align with values');
    openYearDetail(2030);
    near(Number(document.querySelector('#yearIncome [data-component=\"income-total\"]').dataset.value), 110, 'Detail cash-income total matches default column');
    near(Number(document.querySelector('#yearReturns [data-component=\"market-change\"]').dataset.value), 60, 'Detail price change matches default column');
    near(Number(document.querySelector('#yearCashBridge [data-component=\"ending\"]').dataset.value), 1100, 'Main-cash waterfall does not double count named-account interest');
    const wealthLines = [...document.querySelectorAll('#yearWealthBridge [data-component]')].filter(e => e.dataset.component !== 'ending');
    near(wealthLines.reduce((sum, e) => sum + Number(e.dataset.value), 0), 2270, 'Visible wealth bridge reconciles interest and price change once');
    equal(financeModelFingerprint(captureState()), unchanged, 'New explanations change no financial input');
    closeYearDetail();
    const payout = NWCore.emptyState(); payout.projectionStartDate = '2030-01-01'; payout.fx = state.fx;
    Object.assign(payout.inputs, { currentAge: '60', retireAge: '60', inflation: '0', returnVolatility: '0' });
    for (const c of ['USD', 'KRW']) payout.finance.cash[c] = { ratePct: 0, interestTaxPct: 0, confirmed: true };
    account(payout, 'taxable', 10000, { dividendYieldPct: 1.5, dividendTaxPct: 20,
      dividendSettlement: 'reinvest_until_retirement' }, { rate: '1.5' });
    applyWorkspaceState(payout); renderAll(); openYearDetail(2030);
    const paid = annualDetailData(UI.rows, 2030, captureState());
    near(paid.display.cashIncome, 120, 'Yearly table counts paid net dividend only once');
    near(paid.income.find(g => g.kind === 'dividend-cash').amount, 120, 'Annual source breakdown identifies cash dividends');
    near(paid.incomeRemainder, 0, 'Cash dividends are not left as unexplained other income');
    near(paid.valuationAdjustment, 0, 'Cash payout is not also treated as valuation gain');
    near(paid.display.dividends, 0, 'Paid dividend is not labeled as reinvested');
    near(sum(paid.wealthEquation), 10120, 'Payout wealth bridge reconciles once');
    near(Number(document.querySelector('#yearIncome [data-component="income-total"]').dataset.value),
      120, 'Visible dividend cash-income total agrees with annual ledger');
    closeYearDetail(); openFinanceSettings();
    const settlement = document.getElementById('finance-accounts-1-dividendSettlement');
    equal(settlement.value, 'reinvest_until_retirement', 'Editor displays saved retirement dividend settlement');
    closeFinanceSettings();
  } finally {
    closeYearDetail();
    UI.tableDetails = false; document.getElementById('showCalculationDetails').checked = false;
    applyWorkspaceState(original); renderAll(); mTab('basic');
  }
}
