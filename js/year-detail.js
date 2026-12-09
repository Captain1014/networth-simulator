/* Read-only explanations of the existing annual rows and dated ledger. */
function annualDetailData(rows, year, state) {
  const index = rows.findIndex(r => r.year === Number(year));
  if (index < 0 || !rows.financeMeta) return null;
  const row = rows[index], previous = rows[index - 1], meta = rows.financeMeta;
  const journal = meta.journal || [];
  const entries = journal.filter(e => e.date >= row.periodStart && e.date <= row.periodEnd);
  const limit = meta.assumptions?.recordLimit ?? 15000;
  const activity = Math.abs(row.income) + row.expense + row.nonCashCompensation +
    row.debtPayments + row.employeeContributions + row.autoInvested + Math.abs(row.transfers);
  const complete = journal.length === 0 ? activity < 1e-7 :
    journal.length < limit || journal.at(-1)?.date > row.periodEnd;
  const sum = (list, key = 'amount') => list.reduce((a, e) => a + (Number(e[key]) || 0), 0);
  function group(list) {
    const result = new Map();
    for (const entry of list) {
      const key = JSON.stringify([entry.kind, entry.label, entry.currency || '']);
      if (!result.has(key)) result.set(key, { label: entry.label, kind: entry.kind, currency: entry.currency, entries: [] });
      result.get(key).entries.push(entry);
    }
    return [...result.values()].map(g => {
      const matches = state.finance.flows.filter(f => f.name === g.label && (!g.currency || f.currency === g.currency));
      let source = matches.length === 1 ? matches[0] : null;
      if (!source && ['rsu-vesting', 'db-new-benefit'].includes(g.kind)) {
        const candidates = state.finance[g.kind === 'rsu-vesting' ? 'rsu' : 'dbBenefits'].filter(x => x.name === g.label);
        if (candidates.length === 1) source = { ...candidates[0],
          taxTreatment: g.kind === 'rsu-vesting' ? 'gross' : candidates[0].amountBasis,
          taxPct: g.kind === 'rsu-vesting' ? candidates[0].taxPct : candidates[0].effectiveTaxPct };
      }
      return { ...g, source, currency: g.currency || source?.currency,
        amount: sum(g.entries), gross: sum(g.entries, 'gross') * (source?.kind === 'gross_tc' ? (source.cashSharePct ?? 0) / 100 : 1), tax: sum(g.entries, 'tax'),
        businessCost: sum(g.entries, 'businessCost'), paid: sum(g.entries, 'paid') };
    }).filter(g => Math.abs(g.amount) > 1e-7);
  }
  const income = group(entries.flatMap(e => {
    if (['income', 'lump-income', 'dividend-cash'].includes(e.kind)) return [e];
    if (['rsu-vesting', 'db-new-benefit'].includes(e.kind) && e.cash > 0) {
      return [{ ...e, gross: e.kind === 'rsu-vesting' ? e.amount : e.knownGross, amount: e.cash }];
    }
    return [];
  }));
  const expense = group(entries.flatMap(e => e.kind === 'expense' ? [e] :
    e.kind === 'home-purchase' && e.closingCost > 0
      ? [{ ...e, label: L('Home closing costs', '주택 취득 부대비용'), amount: e.closingCost, paid: e.closingCost }] : []));
  const assetMoves = entries.flatMap(e => {
    let amount;
    if (e.kind === 'deposit-return') amount = e.amount;
    if (e.kind === 'deposit-pay') amount = -e.amount;
    if (e.kind === 'withdrawal') amount = e.net;
    if (['account-transfer', 'db-existing-asset-payment'].includes(e.kind)) amount = e.amount;
    if (e.kind === 'home-purchase') amount = -e.downPayment;
    if (e.kind === 'vehicle-purchase') amount = -e.amount;
    if (['vehicle-sale', 'earmarked-cash-transfer', 'vehicle-reserve-release', 'savings-principal-return'].includes(e.kind)) amount = e.amount;
    if (e.kind === 'espp-purchase' && e.cash > 0) amount = e.cash;
    return Number.isFinite(amount) && Math.abs(amount) > 1e-7 ? [{ ...e, amount }] : [];
  });
  const opening = { netWorth: previous?.netWorth ?? meta.initial.netWorth, cash: previous?.invest ?? meta.initial.cash };
  const withdrawalTax = sum(row.accSnapshot, 'taxes');
  const assetCash = row.invest - opening.cash - row.income + row.paidExpense +
    row.debtPayments + row.employeeContributions + row.autoInvested + row.esppDeductions;
  const assetChange = row.netWorth - opening.netWorth - row.income + row.paidExpense -
    row.nonCashCompensation + row.debtInterest + withdrawalTax;
  const display = financeAnnualDisplay(row, state);
  const valuationAdjustment = assetChange - display.namedCashInterest - display.dividends -
    (display.marketChange ?? 0) - (row.otherAssetValuation || 0);
  return { row, previous, meta, opening, entries, complete, income, expense, assetMoves, display, valuationAdjustment,
    incomeRemainder: row.income - sum(income), expenseRemainder: row.expense - sum(expense),
    withdrawalTax, assetCash, assetCashAdjustment: assetCash - sum(assetMoves), assetChange,
    autoEntries: entries.filter(e => e.kind === 'automatic-investment'),
    wealthEquation: [opening.netWorth, row.income, -row.paidExpense, row.nonCashCompensation,
      -row.debtInterest, -withdrawalTax, assetChange],
    cashEquation: [opening.cash, row.income, -row.paidExpense, -row.debtPayments,
      -row.employeeContributions, -row.autoInvested, -row.esppDeductions, assetCash] };
}
function annualEntryLabel(label) {
  if (label?.startsWith('retirement-target-')) return L('Retirement spending target', '은퇴 목표 생활비') + ' · ' + label.slice(-3);
  if (label?.startsWith('legacy-income-')) return L('Annual income input', '연간 수입 입력') + ' · ' + label.slice(-3);
  if (label?.startsWith('legacy-expense-')) return L('Annual spending input', '연간 지출 입력') + ' · ' + label.slice(-3);
  if (label === 'external-pension') return L('Government pension', '공적연금');
  return label;
}
function attachYearDetail(line, year) {
  line.dataset.year = year; line.classList.add('year-detail-row');
  const cell = line.cells[0], button = document.createElement('button');
  button.type = 'button'; button.className = 'year-detail-button'; button.textContent = cell.textContent + ' ›';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-label', `${year} ${L('calculation details', '계산 상세 보기')}`);
  button.addEventListener('click', () => openYearDetail(year));
  cell.replaceChildren(button);
  line.addEventListener('click', e => {
    if (e.target.closest('button, a, input, select, textarea, summary') || window.getSelection()?.toString()) return;
    button.focus({ preventScroll: true }); openYearDetail(year);
  });
}
function closeYearDetail() {
  releaseDialog('yearDetailOverlay');
  document.getElementById('yearDetailOverlay')?.remove();
}
function openYearDetail(year) {
  closeYearDetail();
  const state = captureState(), data = annualDetailData(UI.rows, year, state);
  if (!data) return;
  const { row, opening, display } = data;
  const money = value => value == null ? L('Unknown', '미확인') :
    nativeMoney(NWCore.fromUSD(Math.abs(value) < 1e-8 ? 0 : value, state.displayCurrency, state.fx), state.displayCurrency);
  const native = (value, currency) => nativeMoney(NWCore.fromUSD(value, currency || state.displayCurrency, state.fx), currency || state.displayCurrency);
  function node(tag, className, text) {
    const el = document.createElement(tag); if (className) el.className = className;
    if (text != null) el.textContent = text; return el;
  }
  function text(parent, value, className = '') { parent.appendChild(node('p', className, value)); }
  const overlay = node('div', 'import-modal-overlay'); overlay.id = 'yearDetailOverlay';
  const page = node('div', 'import-modal year-detail-modal'); overlay.appendChild(page);
  const header = node('div', 'year-detail-header');
  const back = node('button', 'year-detail-back', L('Back to yearly table', '연도별 표로 돌아가기'));
  back.type = 'button'; back.addEventListener('click', closeYearDetail);
  const heading = node('h2', 'import-modal-title', `${row.year} · ${row.age}${t('ageSfx')} ${L('calculation', '계산 내역')}`);
  header.append(back, heading); page.appendChild(header);
  text(page, `${row.periodStart} → ${row.periodEnd} · ${row.periodDays}${L(' modeled days', '일 계산')}`, 'year-detail-period');
  text(page, L('The same table values without compact K/M units, rounded to currency precision. No input is changed.',
    '표와 같은 계산값을 K/M 단위 축약 없이 원·센트 단위로 보여줍니다. 표시 반올림은 있지만 입력값은 바꾸지 않습니다.'), 'year-detail-intro');
  if (chartMode === 'montecarlo') text(page, L('This explains the table’s deterministic path, not a Monte Carlo percentile.',
    '표의 단일 경로 계산을 설명하는 화면이며 몬테카를로 분위수별 계산 내역은 아닙니다.'), 'year-detail-intro');
  if (data.meta.provisional) text(page, L('Estimated inputs are included. Tax, business costs and future events may be incomplete.',
    '추정 가정이 포함돼 있습니다. 세금·사업비·미정 계획이 모두 확정된 예측은 아닙니다.'), 'year-detail-warning');
  if (row.shortfall > 1e-7) text(page, `${L('Unfunded needs', '충당하지 못한 필요자금')}: ${money(row.shortfall)}. ` +
    L('Unpaid spending is not deducted as though it was funded. Do not treat later positive balances as a fully funded plan.',
      '미지급 지출은 충당된 것처럼 자산에서 차감되지 않습니다. 이후 잔액이 양수여도 생활비를 충당한 계획이라는 뜻은 아닙니다.'), 'year-detail-danger');
  if (!data.complete) text(page, L('The dated journal is unavailable or reached its limit. Annual totals are available, but incomplete source breakdowns are not guessed.',
    '날짜별 원장이 없거나 표시 한도에 도달했습니다. 연간 합계는 있지만 불완전한 항목별 원장을 추측해서 채우지 않습니다.'), 'year-detail-warning');
  const metrics = node('div', 'year-detail-metrics');
  for (const [key, label, value] of [
    ['income', L('Cash income / interest / dividends', '현금수입·이자·배당'), display.cashIncome],
    ['marketChange', L('Investment price change', '투자 평가손익'), display.marketChange],
    ['expense', L('Spending needs', '필요 지출'), row.expense],
    ['investment', L('Personal saving / investment deposits', '본인 저축·투자 납입'), row.autoInvested + row.employeeContributions],
    ['withdrawals', L('Net account withdrawals', '계좌 인출 (세후)'), display.netWithdrawals],
    ['netWorth', L('Ending net worth', '연말 총순자산'), row.netWorth],
  ]) {
    const card = node('button', 'year-detail-metric'); card.type = 'button'; card.dataset.metric = key;
    const target = { income: 'yearIncome', marketChange: 'yearReturns', withdrawals: 'yearReturns',
      expense: 'yearExpenses', investment: 'yearInvestments', netWorth: 'yearWealthBridge' }[key];
    card.setAttribute('aria-controls', target);
    card.setAttribute('aria-label', label + ' · ' + L('explain this amount', '계산 설명으로 이동'));
    card.addEventListener('click', () => document.getElementById(target).scrollIntoView({ block: 'start' }));
    card.append(node('span', '', label), node('strong', '', money(value))); metrics.appendChild(card);
  }
  page.appendChild(metrics);
  function section(id, title) {
    const el = node('section', 'year-detail-section'); el.id = id;
    el.appendChild(node('h3', '', title)); page.appendChild(el); return el;
  }
  function amountLine(parent, label, value, key) {
    const line = node('div', 'year-amount-line');
    if (key) { line.dataset.component = key; line.dataset.value = value; }
    line.append(node('span', '', label), node('strong', value < 0 ? 'neg' : '', money(value)));
    parent.appendChild(line); return line;
  }
  function payments(parent, list, value = e => e.amount) {
    if (!list.length) return;
    const detail = node('details', 'year-payments');
    detail.appendChild(node('summary', '', `${L('Dated entries', '날짜별 정산')} · ${list.length}`));
    for (const e of list) {
      amountLine(detail, `${formatEventDate(e.date)}${e.currency ? ' · ' + native(value(e), e.currency) : ''}`, value(e));
      if (Number.isFinite(e.eligibleSurplus) && e.eligibleSurplus > 0) text(detail,
        `${L('Eligible new surplus', '투자 대상 신규 잉여')} ${native(e.eligibleSurplus, e.currency)} × ${(e.amount / e.eligibleSurplus * 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%` +
        ` · ${L('cash floor', '남겨둘 현금 기준')} ${native(e.protectedFloor, e.currency)}`);
    }
    parent.appendChild(detail);
  }
  const income = section('yearIncome', L('1. Where did the income come from?', '1. 수입은 어디에서 나왔나요?'));
  if (data.complete) {
    for (const group of data.income) {
      const card = node('article', 'year-source-card');
      card.appendChild(node('h4', '', annualEntryLabel(group.label)));
      amountLine(card, L('Cash received in this period', '이 기간에 반영한 현금'), group.amount);
      if (group.entries.some(e => e.principalExcluded != null)) {
        const sum = key => group.entries.reduce((n, e) => n + (e[key] || 0), 0);
        amountLine(card, L('Returned owned principal (excluded from income)', '반환된 기존 원금 (수입 합계에서 제외)'), sum('principalExcluded'));
        amountLine(card, L('Modeled simple interest', '추정 단리 이자'), sum('interest'));
        amountLine(card, L('Conditional government grant', '자격 충족 가정의 정부 기여금'), sum('conditionalGrant'));
        text(card, L('Maturity is not another deposit of all contributed principal. Grant and tax eligibility are assumptions, not approval or guaranteed benefits.',
          '만기 원금을 새로운 소득으로 다시 더하지 않습니다. 가입·기여금·비과세 자격은 가정이며 승인·혜택 보장이 아닙니다.'));
      }
      const source = group.source;
      if (source?.incomeClass === 'channel_goal') text(card,
        L('Own-channel goal, not salary or guaranteed earnings. Included only in the Goal income plan when income plans are enabled.',
          '급여·확정 수입이 아닌 개인 채널 목표입니다. 소득 계획 사용 시 목표 계획에만 포함합니다.'), 'year-detail-warning');
      if (source?.replacesIncomeId && state.finance.incomePlan.enabled) text(card,
        L('Replaces the linked salary during its active dates; the previous salary is not added again.',
          '적용 기간에는 연결한 기존 급여를 대체하며 이전 급여를 다시 더하지 않습니다.'));
      if (group.kind === 'dividend-cash') {
        amountLine(card, L('Gross dividend included in total return', '총수익률에 포함된 세전 배당'), group.gross);
        amountLine(card, L('Modeled dividend tax (already deducted)', '추정 배당세 (이미 차감됨)'), -group.tax);
        text(card, L('Paid into same-currency bank cash after retirement; not also reinvested or added to share basis. Existing surplus-investment rules still apply to unspent cash.',
          '은퇴 후 같은 통화의 은행 현금으로 지급하며 주식 잔액·취득원가에 중복 반영하지 않습니다. 쓰고 남은 현금에는 기존 잉여자금 자동 투자 규칙이 적용됩니다.'));
      }
      if (source?.taxTreatment === 'gross') {
        amountLine(card, L('Before modeled deductions', '공제 전 지급액'), group.gross);
        if (group.businessCost) amountLine(card, L('Business costs deducted first', '먼저 차감한 사업비'), -group.businessCost);
        amountLine(card, L('Modeled deductions (already subtracted above)', '추정 공제 (위 현금에 이미 차감됨)'), -group.tax);
        if (group.entries.some(e => e.taxModel === 'us_ca_ytd')) text(card,
          L('US/California year-to-date tax estimate replaces the old fixed deduction rate. Pre-tax 401(k) transfers are shown separately below.',
            '미국·CA 연간 누계 세금 추정이 기존 고정 공제율을 대체합니다. 세전401(k) 이체는 아래에 별도로 표시합니다.'));
        else if (source.taxPct != null) text(card, `${L('Saved deduction assumption', '저장된 공제 가정')}: ≈${source.taxPct.toLocaleString(undefined, { maximumFractionDigits: 4 })}%. ` +
          L('A planning assumption, not confirmation of actual tax withheld.', '계획에 사용한 가정이며 실제 원천징수·납부 세액을 확정한 것은 아닙니다.'));
        if (source.kind === 'gross_tc') text(card, `${L('Only the cash portion settles here', '여기서는 현금 비중만 정산')}: ${source.cashSharePct}%`);
        if (source.taxPct == null && source.kind !== 'business' && !group.entries.some(e => e.taxModel === 'us_ca_ytd')) text(card,
          L('No deduction rate was entered, so no withholding was modeled here. This is not confirmation of tax-free income.',
            '공제율 미입력으로 이 정산에는 공제를 반영하지 않았습니다. 실제 비과세라는 뜻이 아닙니다.'), 'year-detail-warning');
      } else if (source?.taxTreatment === 'net') {
        text(card, L('Entered as an after-deduction amount: no second deduction is applied.',
          '실수령·공제 후 금액으로 입력했으므로 공제를 다시 빼지 않습니다.'));
      }
      if (source?.frequency === 'annual_rate') text(card,
        `${L('Input annual rate', '입력한 연간 기준액')}: ${native(NWCore.toUSD(source.amount, source.currency, state.fx), source.currency)}. ` +
        L('This is not a one-off deposit on the start date.', '시작일에 전액 입금되는 목돈이 아닙니다.'));
      if (source?.frequency === 'monthly') text(card,
        `${L('Monthly input', '입력 월 금액')}: ${native(NWCore.toUSD(source.amount, source.currency, state.fx), source.currency)}. ` +
        (source.payDay == null ? L('With no payment date, a partial month is accrued only for its active days.',
          '지급일 미지정 항목은 부분월의 적용 일수만 비례 정산합니다.') : ''));
      const list = group.entries;
      const equal = list.length > 0 && list.every(e => Math.abs(e.amount - list[0].amount) < 1e-7);
      const currency = group.currency || state.displayCurrency, precision = currency === 'KRW' ? 1 : 100;
      const rounded = amount => Math.round(NWCore.fromUSD(amount, currency, state.fx) * precision) / precision;
      const symbol = equal && Math.abs(rounded(list[0].amount) * list.length - rounded(group.amount)) > .5 / precision ? '≈' : '=';
      text(card, equal
        ? `${list.length}${L(' settlements', '회 정산')} × ${native(list[0].amount, group.currency)} ${symbol} ${native(group.amount, group.currency)}`
        : `${L('Settlements in this period', '이 기간 정산 횟수')}: ${list.length}${group.currency ? ' · ' + native(group.amount, group.currency) : ''}`);
      if (source?.kind === 'salary' && source.payDay != null) text(card, L('Full scheduled paycheck on each entered payment date; not prorated by the projection’s remaining days.',
        '입력한 급여일마다 해당 월급을 전액 반영합니다. 예측 시작 후 남은 일수로 월급을 다시 줄이지 않습니다.'));
      if (source?.kind === 'business' && (source.businessCost == null || source.taxPct == null)) text(card,
        L('Business costs or tax are unknown. The cash figure may currently include untaxed revenue; it is not verified business profit.',
          '사업비 또는 세금이 미확인입니다. 현재 현금수입에 미공제 매출이 포함될 수 있으며 확정 순이익이 아닙니다.'), 'year-detail-warning');
      payments(card, list); income.appendChild(card);
    }
    if (Math.abs(row.bankInterestNet || 0) > 1e-8) amountLine(income,
      L('Main bank-bucket interest after modeled tax', '주 예금 이자 (추정 세후)'), row.bankInterestNet);
    const other = data.incomeRemainder - (row.bankInterestNet || 0);
    if (Math.abs(other) > 1e-6) amountLine(income,
      L('Other modeled main-bucket cash income / adjustments', '기타 주 현금수입·조정'), other);
  }
  if (Math.abs(display.namedCashInterest) > 1e-8) amountLine(income,
    L('Interest retained in named cash accounts', '목적자금 등 현금계좌에 남은 이자'), display.namedCashInterest);
  if (Math.abs(display.dividends) > 1e-8) amountLine(income,
    L('Net dividends reinvested in brokerage accounts', '일반 투자계좌에서 재투자한 세후 배당'), display.dividends);
  amountLine(income, L('Total cash income including retained interest/dividends', '현금수입 합계 (계좌 내 이자·배당 포함)'), display.cashIncome, 'income-total');
  text(income, L('Retained interest and reinvested dividends are already in account balances, not another asset deposit. Unrealized price changes and withdrawal principal are not added as cash income.',
    '계좌 내 이자·재투자 배당은 이미 해당 잔액에 포함돼 있으므로 자산에 다시 더하지 않습니다. 미실현 평가손익과 인출 원금은 현금수입에 합치지 않습니다.'));
  if (row.usTax) {
    const tax = node('article', 'year-source-card'); tax.id = 'yearUsTax';
    tax.appendChild(node('h4', '', L('US/California estimated tax and saving', '미국·CA 세금과 은퇴저축 추정')));
    for (const [key, label] of [
      ['federal', L('Federal income tax', '연방 소득세')], ['california', L('California income tax', 'CA 소득세')],
      ['payroll', L('Employee Social Security / Medicare', '근로자 Social Security·Medicare')],
      ['seTax', L('Self-employment tax', '사업소득 사회보장세')], ['additionalMedicare', L('Additional Medicare', '추가 Medicare')],
      ['sdi', L('CA disability insurance', 'CA 장애보험 공제')], ['niit', L('Net investment income tax', '순투자소득세')],
      ['agi', L('Modeled adjusted gross income (not cash receipts)', '추정 AGI 과세기준 소득 (현금수입과 다름)')],
      ['deferrals', L('Pre-tax 401(k) principal (not tax)', '세전401(k) 납입 원금 (세금 아님)')],
      ['employer', L('Employer match (assumed, not bank income)', '회사 매칭 (가정·은행수입 아님)')],
      ['roth', L('Year-end eligible Roth IRA deposit', '연말 자격 내 Roth IRA 납입')],
    ]) amountLine(tax, label, row.usTax[key] || 0);
    text(tax, L('2026 reference rules with assumed future indexing. Year-to-date liability, not an exact paycheck-withholding or tax-return calculation. Spouse income, treaty/PFIC, itemization, credits, AMT and RMDs may be incomplete. Net cash income is before the separately shown personal saving transfers.',
      '2026년 참조세법과 미래 한도 인상 가정입니다. 연간 누계 세액 추정이며 실제 급여 원천징수·세무신고 계산이 아닙니다. 배우자 소득·국제과세·PFIC·항목별공제·세액공제·AMT·의무인출은 미확인 범위가 있습니다. 현금수입은 별도 표시한 본인 납입 차감 전 금액입니다.'));
    income.appendChild(tax);
  }
  const returns = section('yearReturns', L('2. Price changes, realized gains and withdrawals', '2. 평가손익·실현손익·계좌 인출'));
  amountLine(returns, L('Investment price change already in account values', '계좌 가치에 반영된 투자 평가손익'), display.marketChange, 'market-change');
  amountLine(returns, L('Gross account withdrawals', '계좌 총인출액'), display.grossWithdrawals, 'withdrawals-gross');
  amountLine(returns, L('Withdrawal tax withheld', '인출 시 추정 세금'), -display.withdrawalTax, 'withdrawals-tax');
  amountLine(returns, L('Net withdrawals used to fund obligations', '필요자금 충당에 사용한 세후 인출액'), display.netWithdrawals, 'withdrawals-net');
  amountLine(returns, L('Modeled basis of brokerage shares sold', '일반투자 매도분의 모델 취득원가'), display.basisSold, 'basis-sold');
  amountLine(returns, L('Realized brokerage gain/loss (tax basis, not extra wealth)', '일반투자 실현손익 (과세 근거·신규 자산 아님)'), display.realizedGain, 'realized-gain');
  text(returns, L('Selling changes an owned asset into spending funds. The full sale proceeds are not new income. Realized gain is the sale price minus modeled basis and is not added again on top of price changes. Basis/gain lines cover brokerage sales, not the whole of a retirement distribution. Unknown opening basis and tax treatment remain provisional.',
    '매도는 기존 자산을 필요한 자금으로 바꾸는 일이며 매도대금 전체가 신규 수입은 아닙니다. 실현손익은 매도액−모델 원가이며 이미 반영한 평가변동 위에 다시 더하지 않습니다. 원가·실현손익은 일반 투자계좌 매도분만이며 연금 인출 전체와 다릅니다. 초기 취득원가·과세 미확인 시 잠정값입니다.'));
  const expense = section('yearExpenses', L('3. What spending was included?', '3. 어떤 지출을 반영했나요?'));
  if (data.complete) {
    for (const group of data.expense) {
      const card = node('article', 'year-source-card'); card.appendChild(node('h4', '', annualEntryLabel(group.label)));
      amountLine(card, L('Spending needed', '필요한 지출'), group.amount);
      if (Math.abs(group.paid - group.amount) > 1e-6) amountLine(card, L('Actually funded in the model', '모델에서 실제 충당한 금액'), group.paid);
      if (group.source) text(card, `${group.source.frequency === 'monthly' ? L('Monthly input', '입력 월 금액') : L('Input amount', '입력 기준액')}: ` +
        native(NWCore.toUSD(group.source.amount, group.source.currency, state.fx), group.source.currency));
      text(card, L('Recurring monthly/annual budgets use their active period and saved inflation assumption. One-off expenses settle in full on their date.',
        '반복 월·연 예산은 적용 기간과 저장된 물가상승 가정을 따릅니다. 일회성 지출은 지정 날짜에 전액 반영합니다.'));
      if (group.source && group.source.frequency !== 'once' && group.source.growthPct == null) text(card,
        `${L('Uses the saved annual inflation assumption', '저장된 연 물가상승 가정 적용')}: ${state.inputs.inflation}%`);
      payments(card, group.entries); expense.appendChild(card);
    }
    if (Math.abs(data.expenseRemainder) > 1e-6) amountLine(expense, L('Other modeled spending needs', '기타 모델 필요 지출'), data.expenseRemainder);
  }
  amountLine(expense, L('Total spending needs', '필요 지출 합계'), row.expense, 'expense-total');
  text(expense, L('Payroll deductions and business costs already deducted from income are not added as spending again. Deposits and investment transfers are separate below.',
    '수입에서 이미 뺀 급여 공제·사업비를 지출로 다시 더하지 않습니다. 보증금과 투자 이체는 아래에 따로 표시합니다.'));
  const investments = section('yearInvestments', L('4. Investments and asset transfers', '4. 투자와 자산 이동'));
  amountLine(investments, L('Personal account deposits', '기존 본인 계좌 납입'), row.employeeContributions);
  amountLine(investments, L('Automatic brokerage investment', '자동 투자'), row.autoInvested, 'auto-total');
  amountLine(investments, L('Employer deposits (not taken from bank cash)', '회사 납입 (내 은행현금에서 빠지지 않음)'), row.employerContributions);
  text(investments, L('Automatic investment is checked each month after spending and existing deposits, only from new surplus above the selected cash targets. Start dates and withdrawals matter, so it is not simply annual income minus expenses times the percentage.',
    '자동 투자는 매달 지출·기존 납입 후, 보호 현금을 초과한 신규 잉여에서만 실행합니다. 시작일과 인출 여부도 반영하므로 단순히 연간 수입−지출에 투자 비율을 곱한 값과 다를 수 있습니다.'));
  for (const rule of state.finance.allocations.filter(x => x.enabled)) text(investments,
    `${rule.currency}: ${rule.percentPct == null ? L('percentage unknown', '비율 미확인') : rule.percentPct + '%'} · ` +
    `${L('from', '시작')} ${rule.start || state.projectionStartDate}${rule.end ? ' → ' + rule.end : ''}`);
  if (row.skippedContributions > 1e-7) amountLine(investments, L('Planned deposits not funded', '자금이 부족해 실행하지 못한 납입'), row.skippedContributions);
  if (data.complete) {
    const deposits = new Map();
    for (const entry of data.entries.filter(x => x.kind === 'employee-contribution' && x.amount > 0)) {
      const key = JSON.stringify([entry.accountId, entry.label]);
      if (!deposits.has(key)) deposits.set(key, []);
      deposits.get(key).push(entry);
    }
    for (const list of deposits.values()) {
      const account = state.accounts.find(x => x.id === list[0].accountId);
      const card = node('article', 'year-source-card');
      card.appendChild(node('h4', '', list[0].label));
      amountLine(card, L('Transferred principal', '이체한 원금'), list.reduce((sum, x) => sum + x.amount, 0));
      if (account) text(card, `${L('Receiving account', '수령 계좌')}: ${account.name} · ${account.currency}`);
      text(card, L('Not extra spending or income. Cash saving pots are earmarked assets, not completed car purchases or confirmed product subscriptions.',
        '추가 지출·소득이 아닙니다. 현금 목적자금은 별도 보유자산이며 차량 구매나 금융상품 가입 완료를 의미하지 않습니다.'));
      payments(card, list); investments.appendChild(card);
    }
    payments(investments, data.autoEntries);
    for (const entry of data.assetMoves) amountLine(investments, `${entry.date} · ${entry.label}`, entry.amount);
  }
  text(investments, L('A deposit payment moves cash into a refundable asset. Investing moves cash into an owned account. Neither creates income nor reduces net worth by the transferred principal.',
    '보증금 납부는 현금→반환받을 자산, 투자는 현금→내 계좌의 이동입니다. 이체 원금은 새 소득도 아니고 순자산에서 사라지는 소비도 아닙니다.'));
  function equation(id, title, lines, ending, note) {
    const el = section(id, title);
    for (const [key, label, value] of lines) if (Math.abs(value) > 1e-8 || key.startsWith('opening')) amountLine(el, label, value, key);
    amountLine(el, L('Ending balance', '연말 잔액'), ending, 'ending');
    text(el, note); return el;
  }
  equation('yearCashBridge', L('5. How did main bank cash change?', '5. 주 현금은 어떻게 변했나요?'), [
    ['opening-cash', L('Opening bank cash', '연초 은행 현금'), opening.cash],
    ['cash-income', L('+ main-bucket cash income', '+ 주 현금수입 (계좌 내 유지분 제외)'), row.income],
    ['cash-spending', L('− funded spending', '− 충당한 지출'), -row.paidExpense],
    ['cash-debt', L('− loan payments', '− 부채 상환'), -row.debtPayments],
    ['cash-personal', L('− personal deposits', '− 본인 계좌 납입'), -row.employeeContributions],
    ['cash-auto', L('− automatic investment', '− 자동 투자'), -row.autoInvested],
    ['cash-espp', L('− ESPP cash deductions', '− ESPP 현금 공제'), -row.esppDeductions],
    ['cash-assets', L('± asset funding / transfers and other adjustments', '± 보증금·계좌인출 등 자산 이동·기타 조정'), data.assetCash],
  ], row.invest, L('This is the main bank-cash buckets only. Named cash saving pots, brokerage and retirement accounts are shown separately in account balances.',
    '주 현금 통화 버킷의 연결식입니다. 이름 붙인 목적자금·적금 현금계좌와 일반 투자·은퇴계좌는 계좌별 잔액에 따로 표시합니다.'));
  const wealth = equation('yearWealthBridge', L('6. How did net worth change?', '6. 총순자산은 어떻게 변했나요?'), [
    ['opening-wealth', L('Opening net worth', '연초 총순자산'), opening.netWorth],
    ['wealth-income', L('+ cash income including retained interest/dividends', '+ 현금수입·계좌 내 이자·배당'), display.cashIncome],
    ['wealth-spending', L('− funded spending', '− 충당한 지출'), -row.paidExpense],
    ['wealth-compensation', L('+ employer deposits / equity benefits', '+ 회사 납입·주식보상 등'), row.nonCashCompensation],
    ['wealth-interest', L('− debt interest', '− 부채 이자'), -row.debtInterest],
    ['wealth-withdrawal-tax', L('− withdrawal taxes', '− 인출 공제'), -data.withdrawalTax],
    ['wealth-change', L('± investment price change', '± 투자 평가손익'), display.marketChange],
    ['wealth-other-values', L('± property / vehicle valuation', '± 주택·차량 평가변동'), row.otherAssetValuation || 0],
    ['wealth-adjustments', L('± other reconciliation / unfunded-model adjustments', '± 기타 연결·미지급 모델 조정'), data.valuationAdjustment],
  ], row.netWorth, L('Value change is reconciled from opening/ending balances and the modeled flows; it is not a separate income deposit. Investment transfers are not subtracted again. Unfunded years need review.',
    '평가변동은 연초·연말 잔액과 모델 자금흐름에서 구한 변동이며 별도 현금 입금이 아닙니다. 투자 이체를 순자산에서 다시 빼지 않습니다. 자금 부족 연도는 추가 검토가 필요합니다.'));
  const composition = node('details', 'year-payments');
  composition.appendChild(node('summary', '', L('Ending asset balances', '연말 자산별 잔액 보기')));
  amountLine(composition, L('Bank cash', '은행 현금'), row.invest);
  for (const account of row.accSnapshot) {
    const input = state.accounts.find(x => x.id === account.id);
    amountLine(composition, input?.name || String(account.id), account.balance);
    if (input && !state.finance.accounts[input.id].returnConfirmed) text(composition,
      L('Return unknown: principal-only placeholder, not a forecast of this product’s return or tax benefits.',
        '수익률 미확인: 원금만 임시 계산하며 상품 수익·세제 혜택 예측이 아닙니다.'), 'year-detail-warning');
    else if (input) text(composition, `${L('Input annual return', '입력 연 수익률')}: ${input.rate}% · ` +
      L('Scenario-adjusted return is applied over holding time, not to all year-end deposits for a full year.',
        '시나리오와 실제 보유 기간에 따라 계산하며 연말 납입금 전체에 1년 수익을 붙이지 않습니다.'));
  }
  for (const [label, value] of [[L('Rental deposit', '임대보증금'), row.rentalDepositAsset],
    [L('ESPP clearing', 'ESPP 대기자금'), row.esppClearing], [L('Real assets', '실물자산'), row.realAssets],
    [L('Less outstanding debt', '부채 차감'), -row.debtRemain]]) if (value) amountLine(composition, label, value);
  amountLine(composition, L('Net worth (gross asset balances minus debt)', '총순자산 (세전 자산잔액−부채)'), row.netWorth);
  wealth.appendChild(composition);
  const available = section('yearAvailable', L('7. What can I actually access?', '7. 그중 사용할 수 있는 자금은?'));
  amountLine(available, L('Main bank-cash buckets', '주 현금 버킷'), row.invest);
  amountLine(available, L('Other accessible named cash accounts', '접근 가능한 다른 현금계좌'), display.namedCashBalance);
  amountLine(available, L('Total accessible cash (locked term savings excluded)', '현금 잔액 합계 (만기 전 적금 제외)'), display.cashBalance);
  amountLine(available, L('Other accessible accounts after assumed withdrawal taxes', '추정 인출 공제 후 접근 가능한 다른 계좌'), row.totalLiquid - display.cashBalance);
  amountLine(available, L('Estimated available funds, before reserves', '비상금 목표 차감 전 예상 가용자금'), row.totalLiquid, 'available-total');
  amountLine(available, L('Restricted accounts (retirement / term savings, gross)', '접근 제한 계좌 (연금·만기적금, 세전)'), row.lockedRetirement);
  amountLine(available, L('Refundable rental deposit', '반환받을 임대보증금'), row.rentalDepositAsset);
  amountLine(available, L('Cash protection target', '현금 보호 목표'), row.reserveTarget);
  amountLine(available, L('Cash still needed to fill that target', '보호 목표에 부족한 현금'), row.reserveShortfall);
  amountLine(available, L('Available after full protection targets', '전체 보호 목표 차감 후 가용자금'), row.freeAvailable);
  text(available, L('Unknown account taxes or cost basis make these available amounts provisional. Protected cash is part of existing cash, not another asset.',
    '계좌 세율·취득원가 미확인 시 가용자금도 잠정값입니다. 보호 현금은 기존 현금의 일부이며 추가 자산이 아닙니다.'));
  if (state.fx) text(page, `1 USD = ${state.fx.rate.toLocaleString(LOCALE === 'ko' ? 'ko-KR' : 'en-US', { maximumFractionDigits: 6 })} KRW · ${L('Reference date', '환율 기준일')} ${state.fx.date}`, 'year-detail-period');
  document.body.appendChild(overlay); setupDialog(overlay, closeYearDetail);
  overlay.addEventListener('click', e => { if (e.target === overlay) closeYearDetail(); });
  back.focus({ preventScroll: true });
}
