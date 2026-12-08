async function runPresentationTests({ assert, equal, near }) {
  const original = getStateForExport();
  const state = NWCore.emptyState();
  state.projectionStartDate = '2030-01-01';
  state.fx = { base: 'USD', quote: 'KRW', rate: 2000, date: NWCore.today(), fetchedAt: new Date().toISOString(), source: 'manual' };
  Object.assign(state.inputs, { currentAge: '30', retireAge: '60', inflation: '0', wageGrowthRate: '0', returnRate: '0', returnVolatility: '0' });
  state.money.investAsset.USD = '1000'; state.money.annualIncome.USD = '12000'; state.money.annualExpense.USD = '6000';
  state.accounts = [{ id: 1, type: 'taxable', currency: 'USD', name: 'Synthetic account', balance: '500', rate: '0' }];
  state.finance.model.runs = 2;
  for (const c of ['USD', 'KRW']) {
    state.finance.cash[c] = { ratePct: 0, interestTaxPct: 0, confirmed: true };
    state.finance.cashReserves[c] = { emergencyAmount: 0, earmarkAmount: 0 };
  }
  const checked = (id, value) => {
    const input = document.getElementById(id); input.checked = value; input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const visible = isPresented;
  try {
    UI.tableDetails = false;
    document.getElementById('showCalculationDetails').checked = false;
    document.getElementById('showRecurringSchedules').checked = false;
    applyWorkspaceState(state); renderAll(); mTab('table');
    equal(document.querySelectorAll('#tblHead th').length, 10, 'Default table separates cash income, valuation, withdrawals and cash balance');
    equal(document.querySelectorAll('#tblBody tr:first-child td').length, 10, 'Default row aligns with its header');
    assert(!document.getElementById('tblHead').textContent.includes('ESPP'), 'Unused settlement columns do not clutter compact results');
    const rows = simulate();
    equal(document.querySelector('#tblBody tr [data-column="income"]').textContent, fmt(rows[0].income), 'Compact income matches the existing ledger');
    equal(document.querySelector('#tblBody tr [data-column="available"]').textContent, fmt(rows[0].totalLiquid), 'Available funds are not confused with net worth');
    equal(document.getElementById('sumDebt').textContent, fmt(rows.financeMeta.initial.available), 'Primary summary emphasizes available funds');
    assert(document.getElementById('sumDebt').closest('.sum-card').dataset.summaryMetric === 'available', 'Available summary is explicitly identified');
    assert(document.getElementById('loadPrivateFinanceProfile').classList.contains('primary-action'), 'Private profile import remains prominent');
    assert(!document.getElementById('workspaceTools').open, 'Exchange/recovery details start collapsed');
    assert([...document.querySelectorAll('.input-disclosure')].every(el => !el.open), 'Secondary input sections start collapsed');
    assert(!document.getElementById('financeCalculationDetails').open, 'Asset and calculation report starts collapsed');
    const snapshot = financeModelFingerprint(captureState());
    setChartMode('montecarlo'); await runMonteCarloUI();
    const result = mcResult;
    assert(result && result.runs === 2, 'Existing Monte Carlo still executes with new UI');
    checked('showCalculationDetails', true);
    assert(document.querySelectorAll('#tblHead th').length > 10, 'Detailed table reveals full calculation fields');
    assert(document.getElementById('tblHead').textContent.includes(LOCALE === 'ko' ? '임대보증금' : 'Rental deposit'), 'Detailed table retains asset reconciliation');
    equal(financeModelFingerprint(captureState()), snapshot, 'Table disclosure does not change financial inputs');
    assert(mcResult === result, 'Table disclosure does not invalidate Monte Carlo');
    renderAll();
    assert(document.querySelectorAll('#tblHead th').length > 10, 'Detailed view selection survives financial rerender');
    checked('showCalculationDetails', false);
    assert(document.querySelectorAll('#tblHead th').length === 10, 'Default view can be restored');
    assert(!document.getElementById('mcMeaning').hidden, 'Monte Carlo meaning remains visible outside disclosures');
    assert(document.getElementById('mcMeaning').textContent.includes(LOCALE === 'ko' ? '고정수익률' : 'fixed-return'), 'MC explains that table and summary are not percentile paths');
    document.querySelector('#financeProjectionStatus button').click();
    assert(document.getElementById('financeCalculationDetails').open, 'Visible assumption action opens hidden breakdown');
    renderAll();
    assert(document.getElementById('financeCalculationDetails').open, 'Opened breakdown survives rerender');
    document.getElementById('financeCalculationDetails').open = false;

    for (const panel of ['basic', 'accounts', 'events']) {
      mTab(panel);
      assert(document.getElementById('panel-' + panel).classList.contains('active'), 'Input navigation reaches ' + panel);
    }
    openFinanceSettings();
    equal(document.querySelectorAll('[role="tab"][data-finance-tab]').length, 4, 'Editor has four focused sections');
    assert(!document.getElementById('finance-panel-cashflow').hidden && document.getElementById('finance-panel-advanced').hidden, 'Editor starts with income, not expert assumptions');
    for (const tab of ['saving', 'plans', 'advanced', 'cashflow']) {
      document.getElementById('finance-tab-' + tab).click();
      assert(!document.getElementById('finance-panel-' + tab).hidden, 'Finance tab opens ' + tab);
      equal(document.querySelectorAll('[data-finance-tab][aria-selected="true"]').length, 1, 'Only one finance tab selected');
    }
    const first = document.getElementById('finance-tab-cashflow');
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    equal(document.activeElement.id, 'finance-tab-saving', 'Arrow keys navigate the tablist');
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    equal(document.activeElement.id, 'finance-tab-advanced', 'End key reaches advanced tab');
    financeToggleDetailed(true);
    financeShowTab('cashflow');
    const flow = W.state.finance.flows[0];
    const record = document.getElementById('finance-record-' + flow.id);
    record.open = true;
    assert(!document.getElementById('finance-record-advanced-' + flow.id).open, 'Connection fields stay collapsed inside an income record');
    assert(visible(document.getElementById('finance-flows-0-amount')), 'Everyday amount input is visible');
    assert(!visible(document.getElementById('finance-flows-0-payDay')), 'Optional payment details do not crowd the record');
    closeFinanceSettings();
    renderAll();
    const scheduleName = flow.name;
    assert(![...document.querySelectorAll('#eventTimeline .event-timeline-name')].some(el => el.textContent === scheduleName), 'Recurring schedules are hidden from default life events');
    checked('showRecurringSchedules', true);
    assert([...document.querySelectorAll('#eventTimeline .event-timeline-name')].some(el => el.textContent === scheduleName), 'Recurring schedules can be revealed');
    assert(!document.getElementById('eventTimeline').textContent.includes('annual_rate'), 'Timeline uses readable units instead of schema tokens');
    [...document.querySelectorAll('#eventTimeline .event-timeline-name')]
      .find(el => el.textContent === scheduleName).closest('button').click();
    assert(document.getElementById('financeModal'), 'Schedule link opens its editor');
    assert(!document.getElementById('finance-panel-cashflow').hidden, 'Direct schedule link opens correct tab');
    assert(document.getElementById('finance-record-' + flow.id).open, 'Direct link reveals the record');
    closeFinanceSettings();
    checked('showRecurringSchedules', false);
    addEvent({ type: 'deposit-pay', name: 'Synthetic lease transfer', date: '2031-03-01', currency: 'USD', value: '100' });
    assert(![...document.querySelectorAll('#eventTimeline .event-timeline-detail')].some(el => el.textContent.includes('Unnamed')), 'Deposit timeline has a real transfer-type label');
    document.getElementById('reviewLifePlans').click();
    assert(!document.getElementById('finance-panel-plans').hidden && document.getElementById('finance-group-planningItems').open, 'Undated plan shortcut opens the correct section');
    closeFinanceSettings();

    const shortage = NWCore.emptyState(); shortage.projectionStartDate = '2030-01-01'; shortage.fx = state.fx;
    Object.assign(shortage.inputs, { currentAge: '30', retireAge: '60', inflation: '0', wageGrowthRate: '0' });
    shortage.money.annualExpense.USD = '1200';
    shortage.accounts = [{ id: 1, type: 'roth', currency: 'USD', name: 'Synthetic locked', balance: '10000', rate: '0', retireDrawAge: '60' }];
    applyWorkspaceState(shortage); renderAll(); mTab('chart');
    assert(!document.getElementById('financeCalculationDetails').open, 'Advanced report remains collapsed in a shortage case');
    assert(document.getElementById('financeProjectionStatus').classList.contains('has-funding-gap'), 'Funding shortage is highlighted outside disclosures');
    assert(visible(document.getElementById('financeProjectionStatus')), 'Critical funding warning stays visible');
    assert(document.querySelector('#tblBody tr [data-column="shortfall"]').classList.contains('neg'), 'Compact table flags missing funds despite locked wealth');
    assert(document.documentElement.scrollWidth <= window.innerWidth + 1, 'Main page does not overflow the viewport');
  } finally {
    closeFinanceSettings();
    UI.tableDetails = false;
    document.getElementById('showCalculationDetails').checked = false;
    document.getElementById('showRecurringSchedules').checked = false;
    const detail = document.getElementById('financeCalculationDetails'); if (detail) detail.open = false;
    applyWorkspaceState(original); setChartMode('single'); mTab('basic');
  }
}
