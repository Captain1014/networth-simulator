/* Shared schemas drive validation and the finance editor. No personal defaults. */
(() => {
  'use strict';
  const N = (label, value = null, max = 1e15) => ({ label, type: 'number', value, max });
  const P = (label, value = null, min = 0, max = 99.99) => ({ label, type: 'number', value, min, max });
  const S = (label, value = '') => ({ label, type: 'text', value });
  const D = label => ({ label, type: 'date', value: '' });
  const B = (label, value = false) => ({ label, type: 'boolean', value });
  const E = (label, choices, value) => ({ label, type: 'select', choices, value: value ?? choices[0] });
  const incomeClass = E('Income assumption / 소득 가정',
    ['needs_review', 'confirmed_pay', 'baseline', 'career', 'channel_goal'], 'needs_review');
  const common = {
    name: S('Name / 이름'), enabled: B('Enabled / 사용', true),
    status: E('Confidence / 확정 상태', ['confirmed', 'estimated', 'unknown'], 'estimated'),
    scenarioId: S('Scenario ID (blank = baseline) / 시나리오 ID'),
  };
  const usPolicySchema = {
    enabled: B('Enable US/California tax and retirement estimates / 미국·CA 세금·은퇴저축 추정 사용'),
    scenarioId: S('Linked US move scenario / 미국 이동 연결 시나리오'),
    start: D('US tax residency assumption start / 미국 세법상 거주 시작 가정'),
    end: D('US policy end (exclusive) / 미국 정책 종료일'),
    filingStatus: E('Filing status assumption / 신고형태 가정', ['joint', 'single'], 'joint'),
    spouseIncomeAnnual: N('Other spouse annual ordinary income USD (blank = unknown) / 배우자 연 소득 USD (빈칸 미확인)'),
    indexPct: P('Future indexed threshold growth assumption % / 미래 한도·과세구간 인상 가정', 2.5, 0, 10),
    kAccountId: N('Future pre-tax 401(k) account / 미래 세전 401(k) 계좌'),
    kEmployeeAnnual: N('Planned employee annual deferral USD / 본인 연 납입 USD'),
    matchPct: P('Employer match per employee dollar % / 본인 납입 대비 회사 매칭', 100, 0, 1000),
    matchCapAnnual: N('Employer annual match cap USD / 회사 매칭 연 상한 USD'),
    matchSalaryPct: P('Optional matchable salary % / 매칭 대상 급여 비율 (선택)', null, 0, 100),
    matchConfirmed: B('Employer plan terms verified / 실제 회사 조건 확인'),
    rothAccountId: N('Roth IRA destination / Roth IRA 수령계좌'),
    rothMaximize: B('Contribute to Roth IRA at year end if eligible / 자격 내 연말 Roth IRA 납입'),
    otherIraAnnual: N('Other annual IRA contributions USD / 다른 IRA 연 납입 USD', 0),
    california: B('Include California income tax and SDI / CA 소득세·SDI 포함', true),
    sdiPct: P('CA SDI assumption % / CA SDI 가정', 1.3),
    gainsTreatment: E('Brokerage realized-gain assumption / 실현차익 보유기간 가정', ['ordinary', 'long_term'], 'ordinary'),
  };
  const schemas = {
    savingsPlans: {
      ...common, enabled: B('Enable conditional savings scenario / 가입 가정 사용'),
      accountId: N('Dedicated cash account / 전용 현금계좌'),
      start: D('Assumed opening date / 가입 가정일'),
      months: N('Term in months / 가입 개월', 36, 120),
      amount: N('Monthly principal / 월 납입 원금'),
      interestPct: P('Annual simple interest assumption % / 연 단리 이율 가정', null, 0, 100),
      matchPct: P('Grant per paid principal % (not annual yield) / 납입 원금별 기여금 비율', null, 0, 100),
      eligibilityAssumed: B('Assume grant/tax eligibility (not verified approval) / 기여금·비과세 자격 충족 가정'),
      interestTaxPct: P('Interest tax without qualifying exemption % / 비과세 미충족 시 이자세율', 15.4),
      matchInterest: B('Interest also accrues on conditional grant / 조건부 기여금에도 이자 적용', true),
    },
    vehicles: {
      ...common, enabled: B('Enable vehicle transaction / 차량 거래 사용'),
      currency: E('Currency / 통화', ['KRW', 'USD']),
      date: D('Purchase date assumption / 구매 가정일'),
      price: N('Vehicle price / 차량 가격'),
      fees: N('Acquisition costs (blank = unknown) / 취득 부대비용'),
      sourceAccountId: N('Use this cash pot first / 우선 사용할 현금계좌'),
      releaseRemainder: B('Return unused source cash after successful purchase / 구매 성공 후 남은 준비금을 일반 현금으로 반환'),
      depreciationPct: P('Annual depreciation assumption % / 연 감가상각 가정', null, 0, 100),
      saleDate: D('Sale date (blank = not assumed sold) / 처분일 (빈칸 = 처분 미가정)'),
    },
    contributions: {
      ...common,
      accountId: N('Receiving savings account / 수령 저축·투자계좌'),
      amount: N('Fixed monthly deposit (account currency) / 월 고정 납입액 (계좌 통화)'),
      start: D('First eligible settlement date / 첫 적용 월말의 시작일'),
      end: D('End date (exclusive) / 종료일'),
      continueAfterRetirement: B('Continue after retirement / 은퇴 후에도 납입'),
    },
    allocations: {
      ...common, enabled: B('Enable automatic investing / 자동 투자 사용'),
      currency: E('Source cash currency / 출금 현금 통화', ['USD', 'KRW']),
      accountId: N('Receiving brokerage account / 수령 일반 투자계좌'),
      percentPct: P('Invest % of new surplus / 신규 잉여자금 투자 비율', null, 0, 100),
      start: D('First eligible settlement date / 정산 적용 시작일'),
      end: D('End date (exclusive) / 종료일'),
    },
    planningItems: {
      name: S('Plan / 계획'), enabled: B('Show in review list / 검토 목록 표시', true),
      referenceGroup: E('Linked input group / 연결 입력 종류',
        ['none', 'flows', 'accounts', 'scenarios', 'rsu', 'espp', 'homes', 'dbBenefits', 'allocations', 'contributions', 'comparisons', 'savingsPlans', 'vehicles', 'usPolicy', 'cash', 'retirement', 'benefits']),
      referenceId: S('Linked input / 연결 입력'),
      targetDate: D('Target date (if known) / 목표 날짜'),
      targetYear: N('Target year (if only year known) / 목표 연도', null, 9900),
      targetAge: N('Target age (if known) / 목표 나이', null, 100),
      amount: N('Planned amount (not an extra cash flow) / 계획 금액 (별도 현금흐름 아님)'),
      currency: E('Currency / 통화', ['USD', 'KRW']),
      frequency: E('Amount unit / 금액 단위', ['once', 'monthly', 'annual_rate']),
      reviewConfirmed: B('Required assumptions reviewed / 필수 가정 검토 완료'),
      notes: S('Missing inputs / assumptions / 미확인 입력·가정'),
    },
    comparisons: {
      name: common.name, status: common.status,
      enabled: B('Enable manual comparison only / 수동 비교 사용 (기준 예측에는 추가 안 됨)'),
      sourceFlowId: S('Business revenue to replace / 대체할 사업 매출'),
      amount: N('Replacement revenue per source period / 원래 단위의 대체 매출'),
      start: D('Replacement start date / 대체 시작일'),
      businessCost: N('Replacement business cost per period / 같은 단위 사업비'),
      taxPct: P('Replacement effective profit tax % / 대체 사업이익 유효세율'),
    },
    scenarios: {
      ...common, start: D('Start date / 시작일'), end: D('End date (exclusive) / 종료일'),
      incomeClass,
      description: S('Assumptions / 가정'),
    },
    flows: {
      ...common, kind: E('Flow type / 흐름 종류', ['salary', 'business', 'expense', 'other', 'gross_tc']),
      incomeClass,
      replacesIncomeId: S('Salary this replaces (not extra pay) / 대체할 급여 (추가 소득 아님)'),
      currency: E('Currency / 통화', ['USD', 'KRW']), amount: N('Amount (blank = unknown) / 금액'),
      frequency: E('Frequency / 단위', ['monthly', 'annual_rate', 'once']),
      start: D('Start date / 시작일'), end: D('End date (exclusive) / 종료일'),
      endOnScenario: S('End when scenario starts / 종료 연결 시나리오 ID'),
      category: E('Category / 분류', ['other', 'housing', 'salary', 'business', 'parents', 'pet', 'travel', 'children', 'partner']),
      taxTreatment: E('Amount basis / 세전·세후', ['net', 'gross']),
      taxPct: P('Effective income tax % (blank = unknown) / 유효세율'),
      businessCost: N('Business cost per same period / 같은 단위 사업비용'),
      growthPct: P('Annual growth % (blank = wage/inflation default) / 증가율', null, -99.99, 1000),
      payDay: N('Monthly payment day (blank = accrual) / 지급일', null, 31),
      payMonth: N('Annual payment month (optional) / 연간 지급 월', null, 12),
      includedInFlowId: S('Already included in other expense ID / 포함된 상위 지출 ID'),
      cashSharePct: P('Gross TC cash portion % (blank = unallocated) / TC 현금 비율', null, 0, 100),
      continueAfterRetirement: B('Continue earned income after retirement / 은퇴 후에도 유지'),
      retirementRole: E('Retirement expense role / 은퇴 지출 처리', ['base', 'additional', 'override_target'], 'base'),
      tcParentId: S('Included in gross TC flow ID / 포함된 TC ID'),
    },
    dbBenefits: {
      ...common, enabled: B('Include this benefit / 이 급여 사용'),
      benefitType: E('Benefit type / 급여 종류', ['db', 'severance_lump_sum']),
      currency: E('Currency / 통화', ['KRW', 'USD']),
      paymentDate: D('Expected payment date / 지급 예정일'),
      expectedAmount: N('Expected total (blank = unknown) / 총 예상 지급액'),
      amountBasis: E('Amount basis / 금액 기준', ['gross', 'net']),
      effectiveTaxPct: P('Effective payment tax % / 지급 유효세율'),
      settlement: E('Settlement destination / 지급 형태', ['cash', 'retirement_account']),
      treatment: E('Accounting treatment / 회계 처리', ['new_benefit', 'existing_account_transfer']),
      separateEntitlementConfirmed: B('Confirmed not already in DC/assets/other income / DC·기존 자산·다른 소득과 중복 아님 확인'),
      sourceAccountId: N('Existing retirement source account / 기존 퇴직자산 출처 계좌'),
      destinationAccountId: N('Receiving retirement account / 수령 연금계좌'),
      replacesFlowId: S('Replaces one-time income record / 교체할 일회성 소득'),
      replacesEventId: N('Replaces existing lump-sum event / 교체할 목돈 유입 이벤트'),
    },
    rsu: {
      ...common, currency: E('Currency / 통화', ['USD', 'KRW']),
      incomeClass,
      tcParentId: S('Included in gross TC flow ID / 포함된 TC ID'),
      grantTotal: N('Fixed-value grant cap / 고정 금액 grant 한도', 0),
      totalShares: N('Award share count (if known) / 총 부여 주식 수'),
      accountId: N('Destination account ID / 주식 수령 계좌 ID'),
      taxPct: P('Effective vesting tax % / 베스팅 유효세율'),
      saleMode: E('Settlement / 정산', ['hold', 'sell']),
    },
    espp: {
      ...common, currency: E('Payroll currency / 급여 통화', ['USD', 'KRW']),
      incomeClass,
      stockCurrency: E('Share quote currency / 주가 통화', ['USD', 'KRW']),
      start: D('Payroll deduction start / 공제 시작일'), end: D('Deduction end / 공제 종료일'),
      contribPct: P('Deduction % / 급여 공제율', 0, 0, 100),
      eligibleAnnualPay: N('Eligible annual pay (not TC or net pay) / 공제 기준 연 급여'),
      payrollSourceId: S('Salary flow ID / 급여 흐름 ID'),
      netPayAlreadyDeducted: B('Net salary already excludes ESPP / 입력 실수령액에 공제 반영됨'),
      discountPct: P('Discount % / 할인율', 0),
      lookback: B('Lookback (explicit min-start/purchase assumption) / 룩백'),
      taxPct: P('Effective ordinary benefit tax % / 할인 이익 유효세율'),
      taxTiming: E('Benefit recognition assumption / 과세 시점 가정', ['purchase', 'sale']),
      saleMode: E('Settlement / 정산', ['hold', 'sell']),
      accountId: N('Destination stock account ID / 주식 수령 계좌 ID'),
      annualLimit: N('Annual contribution limit / 연간 납입 한도'),
      ruleConfirmed: B('Plan-price/tax assumptions reviewed / 플랜 가정 확인'),
    },
    homes: {
      ...common, currency: E('Currency / 통화', ['USD', 'KRW']),
      country: E('Country / 국가', ['US', 'KR', 'other']),
      date: D('Purchase date / 매수일'), price: N('Purchase price / 매수가'),
      downPaymentPct: P('Down payment % / 자기자금 비율', 20, 0, 100),
      loanRatePct: P('Loan rate % / 대출 이율', null, 0, 1000),
      loanYears: N('Loan term years / 대출 기간', 30, 100),
      closingCost: N('Closing costs / 취득 부대비용'),
      annualPropertyTax: N('Annual property tax / 연 재산세'),
      annualInsurance: N('Annual insurance / 연 보험료'),
      annualMaintenance: N('Annual maintenance / 연 유지비'),
      appreciationPct: P('Annual appreciation % / 연 가격 상승률', 0, -99.99, 1000),
      replaceRentFlowId: S('Rent expense ID to replace / 종료할 월세 흐름 ID'),
    },
  };
  const accountSchema = {
    model: E('Tax model / 과세 모델', ['cash', 'brokerage', 'deferred', 'roth'], 'brokerage'),
    owner: E('Owner / 소유자', ['self', 'partner']),
    taxConfirmed: B('Effective tax assumptions reviewed / 세금 가정 확인'),
    qualification: E('Roth assumption / Roth 인출 가정', ['custom', 'qualified_assumed'], 'custom'),
    costBasis: N('Cost basis in account currency (blank = unknown) / 취득원가'),
    dividendYieldPct: P('Dividend yield included in total return % / 총수익률 중 배당', 0, 0, 100),
    dividendSettlement: E('Dividend settlement (ordinary brokerage only) / 배당 처리 (일반 증권계좌만)',
      ['reinvest', 'reinvest_until_retirement'], 'reinvest'),
    dividendTaxPct: P('Dividend effective tax % / 배당 유효세율'),
    capitalGainsTaxPct: P('Realized gain effective tax % / 실현차익 유효세율'),
    interestTaxPct: P('Interest effective tax % / 이자 유효세율'),
    effectiveTaxPct: P('Combined effective withdrawal tax % / 합산 인출 유효세율'),
    volatilityPct: P('Market volatility % (cash excluded) / 변동성', null, 0, 300),
    marketGroup: S('Shared market-shock group / 공통 시장 그룹', 'market'),
    contributionBase: E('Contribution percentage basis / 비율 납입 기준', ['net_income', 'gross_salary']),
    grossBaseAnnual: N('Gross eligible annual salary / 연 납입 기준 세전급여'),
    employerFixedAnnual: N('Employer annual contribution override / 회사 연 고정 납입'),
    employerPayMonth: N('Employer deposit month (blank = monthly) / 회사 납입 월', null, 12),
    employerPayDay: N('Employer deposit day / 회사 납입 일', 28, 31),
    employerScheduleConfirmed: B('Employer posting schedule reviewed / 회사 입금 일정 확인'),
    employmentStart: D('Employment start / 재직 시작일'),
    employmentEnd: D('Employment end / 재직 종료일'),
    endOnScenario: S('Employment ends on scenario ID / 재직 종료 시나리오 ID'),
    balanceConfirmed: B('Current balance confirmed / 현재 잔액 확인', true),
    returnConfirmed: B('Return assumption reviewed (off = principal-only placeholder) / 수익률 가정 확인 (꺼짐 = 원금만 임시 계산)', true),
    protectBalance: B('Earmark this cash account (required spending may use it) / 현금계좌 목적자금 보호 (필수 지출에는 사용 가능)'),
    wrapper: E('Account wrapper / 절세 계좌 구분', ['none', 'isa_kr'], 'none'),
    isaStart: D('ISA opening assumption / ISA 개설 가정일'),
    isaExemption: N('ISA eligible-profit exemption / ISA 과세대상 수익 비과세 한도', 2000000),
    isaTaxPct: P('ISA eligible-profit settlement tax % / ISA 과세대상 수익 정산 세율', 9.9),
    isaEarlyTaxPct: P('Before minimum holding period effective tax % / 의무기간 전 유효세율', 15.4),
    qualifiedDividends: B('Assume dividends qualify for US preferential rates / 미국 적격배당 과세 가정'),
  };
  const reserveSchema = {
    emergencyAmount: N('Emergency cash target / 비상금 목표'),
    earmarkAmount: N('Additional planned lump-sum cash target / 별도 목돈 적립 목표'),
  };
  function defaults() {
    return {
      version: 7, useDetailedFlows: false, migrationReviewed: false, legacyEventsArchived: false,
      incomePlan: { enabled: false, view: 'baseline' },
      cashReserves: { USD: record({}, reserveSchema), KRW: record({}, reserveSchema) },
      allocations: [], contributions: [], savingsPlans: [], vehicles: [], planningItems: [], comparisons: [],
      usPolicy: record({}, usPolicySchema),
      cash: { USD: { ratePct: 0, interestTaxPct: null, confirmed: false },
        KRW: { ratePct: 0, interestTaxPct: null, confirmed: false } },
      accounts: {}, flows: [], scenarios: [], rsu: [], espp: [], homes: [], dbBenefits: [],
      retirement: { spendingMode: 'target', targetBasis: 'today', pensionStartAge: null,
        pensionConfirmed: false, partialFiFrom: null, partialFiTo: null, coveragePct: null },
      household: { includePartner: false, partnerStatus: 'not_entered', childrenStatus: 'not_entered',
        parentsStatus: 'not_entered', petStatus: 'not_entered', travelStatus: 'not_entered' },
      benefits: { nationalPensionStatus: 'not_entered', severanceStatus: 'not_entered' },
      model: { includeTentative: true, seed: '1', runs: 1000 },
    };
  }
  function object(v) { return v != null && typeof v === 'object' && !Array.isArray(v); }
  function string(v, max = 500) {
    if (typeof v !== 'string' || v.length > max) throw new Error('finance-text');
    return v;
  }
  function field(value, spec) {
    const v = value === undefined ? spec.value : value;
    if (spec.type === 'number') {
      if (v === '' || v == null) return null;
      const n = NWCore.number(v, spec.min ?? 0, spec.max ?? 1e15);
      return n;
    }
    if (spec.type === 'boolean') {
      if (typeof v !== 'boolean') throw new Error('finance-boolean');
      return v;
    }
    if (spec.type === 'date') return v === '' || v == null ? '' : NWCore.date(v);
    if (spec.type === 'select') {
      if (!spec.choices.includes(v)) throw new Error('finance-choice');
      return v;
    }
    return string(v ?? '');
  }
  function record(raw, schema) {
    if (!object(raw)) throw new Error('finance-record');
    return Object.fromEntries(Object.entries(schema).map(([k, spec]) => [k, field(raw[k], spec)]));
  }
  function records(raw, schema, name) {
    if (!Array.isArray(raw) || raw.length > 300) throw new Error(name);
    const ids = new Set();
    return raw.map(item => {
      if (!object(item)) throw new Error(name);
      const id = string(item.id, 100);
      if (!id || !/^[\w-]+$/.test(id) || ids.has(id)) throw new Error('finance-id');
      ids.add(id);
      const result = { id, ...record(item, schema) };
      if (result.start && result.end && result.end <= result.start) throw new Error('finance-dates');
      return result;
    });
  }
  function schedule(raw, name) {
    if (!Array.isArray(raw) || raw.length > 400) throw new Error(name);
    return raw.map(item => {
      if (!object(item)) throw new Error(name);
      return {
        date: NWCore.date(item.date),
        amount: field(item.amount, N('amount')), shares: field(item.shares, N('shares')),
        price: field(item.price, N('price')),
        offeringPrice: field(item.offeringPrice, N('offering price')),
        marketPrice: field(item.marketPrice, N('purchase price')),
      };
    }).sort((a, b) => a.date.localeCompare(b.date));
  }
  function normalize(raw, state) {
    const d = defaults();
    if (raw == null) raw = {};
    if (!object(raw) || (raw.version != null && ![1, 2, 3, 4, 5, 6, 7].includes(raw.version))) throw new Error('finance-schema');
    const out = { ...d };
    out.incomePlan = record(raw.incomePlan ?? {}, {
      enabled: B(''), view: E('', ['baseline', 'career', 'goal'], 'baseline'),
    });
    out.useDetailedFlows = field(raw.useDetailedFlows, B('', false));
    if (out.incomePlan.enabled && !out.useDetailedFlows) throw new Error('income-plan-needs-detailed-flows');
    out.migrationReviewed = field(raw.migrationReviewed, B('', false));
    out.legacyEventsArchived = field(raw.legacyEventsArchived, B('', false));
    for (const c of ['USD', 'KRW']) {
      out.cashReserves[c] = record(raw.cashReserves?.[c] ?? {}, reserveSchema);
      out.cash[c] = record(raw.cash?.[c] ?? {}, {
        ratePct: P('rate', 0, -99.99, 1000), interestTaxPct: P('tax'), confirmed: B('confirmed'),
      });
    }
    if (raw.accounts != null && !object(raw.accounts)) throw new Error('account-settings');
    for (const a of state.accounts) {
      const model = a.type === 'taxable' ? 'brokerage' : a.type === 'cash' ? 'cash'
        : a.type === 'roth' ? 'roth' : 'deferred';
      out.accounts[a.id] = record({ ...raw.accounts?.[a.id], model }, accountSchema);
      const cfg = out.accounts[a.id];
      if (cfg.protectBalance && model !== 'cash') throw new Error('protected-cash-account');
      if (cfg.wrapper === 'isa_kr' && a.type !== 'taxable') throw new Error('isa-account-type');
      if (cfg.model !== model) throw new Error('account-tax-model');
      if (cfg.costBasis != null && cfg.model === 'brokerage' && cfg.costBasis > 1e15) throw new Error('basis');
      if (cfg.dividendYieldPct > Math.max(0, Number(a.rate) + 100)) throw new Error('dividend-yield');
      if (cfg.employmentStart && cfg.employmentEnd && cfg.employmentEnd <= cfg.employmentStart) throw new Error('employment-dates');
      for (const k of ['employerPayMonth', 'employerPayDay']) {
        if (cfg[k] != null && (!Number.isInteger(cfg[k]) || cfg[k] < 1)) throw new Error('deposit-date');
      }
    }
    for (const k of Object.keys(schemas)) out[k] = records(raw[k] ?? [], schemas[k], k);
    for (let i = 0; i < out.rsu.length; i++) {
      const grant = out.rsu[i];
      grant.schedule = schedule(raw.rsu[i].schedule ?? [], 'vesting');
      if (grant.totalShares != null) {
        const total = grant.schedule.reduce((sum, x) => sum + (x.shares ?? 0), 0);
        if (total > grant.totalShares + 1e-8) throw new Error('vesting-shares-cap');
      } else if (grant.grantTotal > 0 &&
          grant.schedule.reduce((sum, x) => sum + (x.amount ?? 0), 0) > grant.grantTotal + 1e-8) throw new Error('vesting-grant-cap');
    }
    for (let i = 0; i < out.espp.length; i++) {
      out.espp[i].purchases = schedule(raw.espp[i].purchases ?? [], 'espp-purchases');
      if (out.espp[i].netPayAlreadyDeducted && !out.espp[i].payrollSourceId) throw new Error('espp-salary-source');
    }
    const scenarioIds = new Set(out.scenarios.map(x => x.id));
    const flowIds = new Set(out.flows.map(x => x.id));
    const allIds = Object.keys(schemas).flatMap(key => out[key].map(x => x.id));
    if (new Set(allIds).size !== allIds.length) throw new Error('finance-global-id');
    const accountIds = new Set(state.accounts.map(x => x.id));
    for (const group of ['flows', 'rsu', 'espp', 'homes', 'dbBenefits', 'allocations', 'contributions', 'comparisons', 'savingsPlans', 'vehicles']) {
      for (const item of out[group]) {
        if (item.scenarioId && !scenarioIds.has(item.scenarioId)) throw new Error('scenario-reference');
        if (item.endOnScenario && !scenarioIds.has(item.endOnScenario)) throw new Error('scenario-reference');
        if (item.accountId != null && !accountIds.has(item.accountId)) throw new Error('account-reference');
        if (item.payrollSourceId && !flowIds.has(item.payrollSourceId)) throw new Error('salary-reference');
        if (item.tcParentId && !out.flows.some(x => x.id === item.tcParentId && x.kind === 'gross_tc')) throw new Error('tc-reference');
        if (item.includedInFlowId && (item.includedInFlowId === item.id || !flowIds.has(item.includedInFlowId))) throw new Error('expense-reference');
        if (item.replaceRentFlowId && !flowIds.has(item.replaceRentFlowId)) throw new Error('rent-reference');
        for (const k of ['payDay', 'payMonth', 'loanYears']) {
          if (item[k] != null && (!Number.isInteger(item[k]) || item[k] < 1)) throw new Error('finance-period');
        }
      }
    }
    for (const rule of out.contributions) {
      if (!rule.enabled || rule.status === 'unknown' || rule.accountId == null) continue;
      const account = state.accounts.find(a => a.id === rule.accountId);
      if (Number(account.contribSelf) > 0 || Number(account.contribSelfRate) > 0) throw new Error('contribution-legacy-overlap');
      for (const other of out.contributions) {
        if (other.id >= rule.id || !other.enabled || other.status === 'unknown' || other.accountId !== rule.accountId) continue;
        if ((rule.start || '1900-01-01') < (other.end || '9999-12-31') &&
            (other.start || '1900-01-01') < (rule.end || '9999-12-31')) throw new Error('contribution-overlap');
      }
    }
    out.usPolicy = record(raw.usPolicy ?? {}, usPolicySchema);
    const policy = out.usPolicy;
    if (policy.scenarioId && !scenarioIds.has(policy.scenarioId)) throw new Error('scenario-reference');
    if (policy.start && policy.end && policy.end <= policy.start) throw new Error('us-policy-dates');
    for (const [key, type] of [['kAccountId', 'traditional'], ['rothAccountId', 'roth']]) {
      if (policy[key] == null) continue;
      const a = state.accounts.find(x => x.id === policy[key]);
      if (!a || a.currency !== 'USD' || a.type !== type || out.accounts[a.id].owner !== 'self') throw new Error('us-retirement-account');
      if (Number(a.contribSelf) > 0 || Number(a.contribSelfRate) > 0 ||
          out.contributions.some(r => r.enabled && r.status !== 'unknown' && r.accountId === a.id)) {
        if (policy.enabled) throw new Error('us-retirement-overlap');
      }
      if (key === 'kAccountId' && policy.enabled && (Number(a.contribEmployer) > 0 ||
          Number(a.contribEmployerRate) > 0 || a.employerMatchMode === 'match' ||
          (out.accounts[a.id].employerFixedAnnual ?? 0) > 0)) throw new Error('us-employer-overlap');
    }
    const savingAccounts = new Set();
    for (const plan of out.savingsPlans) {
      if (!Number.isInteger(plan.months) || plan.months < 1) throw new Error('savings-term');
      if (plan.accountId == null) continue;
      const a = state.accounts.find(x => x.id === plan.accountId);
      if (!a || a.type !== 'cash') throw new Error('savings-cash-account');
      if (!plan.enabled || plan.status === 'unknown') continue;
      if (savingAccounts.has(a.id)) throw new Error('savings-account-overlap');
      savingAccounts.add(a.id);
      if (Number(a.contribSelf) > 0 || Number(a.contribSelfRate) > 0 ||
          out.contributions.some(r => r.enabled && r.status !== 'unknown' && r.accountId === a.id) ||
          out.allocations.some(r => r.enabled && r.status !== 'unknown' && r.accountId === a.id)) throw new Error('savings-contribution-overlap');
    }
    for (const vehicle of out.vehicles) {
      if (vehicle.saleDate && vehicle.date && vehicle.saleDate <= vehicle.date) throw new Error('vehicle-sale-date');
      if (vehicle.sourceAccountId != null && !state.accounts.some(a => a.id === vehicle.sourceAccountId && a.type === 'cash')) throw new Error('vehicle-cash-source');
    }
    for (const rule of out.allocations) {
      if (rule.accountId != null && state.accounts.find(a => a.id === rule.accountId)?.type !== 'taxable') throw new Error('allocation-brokerage');
      for (const other of out.allocations) {
        if (other.id >= rule.id || !other.enabled || !rule.enabled || other.status === 'unknown' ||
            rule.status === 'unknown' || other.currency !== rule.currency) continue;
        if ((rule.start || '1900-01-01') < (other.end || '9999-12-31') &&
            (other.start || '1900-01-01') < (rule.end || '9999-12-31')) throw new Error('allocation-overlap');
      }
    }
    for (const comparison of out.comparisons) {
      if (comparison.sourceFlowId && !out.flows.some(x => x.id === comparison.sourceFlowId && x.kind === 'business')) throw new Error('comparison-source');
    }
    for (const item of out.planningItems) {
      if (item.targetYear != null && (!Number.isInteger(item.targetYear) || item.targetYear < 1900)) throw new Error('plan-year');
      if (item.targetAge != null && (!Number.isInteger(item.targetAge) || item.targetAge < 1)) throw new Error('plan-age');
      // Some settings are normalized later; validate those singleton links below.
      if (item.referenceId && !['retirement', 'benefits', 'usPolicy'].includes(item.referenceGroup) &&
          !linkedRecord({ ...state, finance: out }, item)) throw new Error('plan-reference');
      if (['retirement', 'benefits', 'usPolicy'].includes(item.referenceGroup) && item.referenceId &&
          item.referenceId !== item.referenceGroup) throw new Error('plan-reference');
    }
    for (const cfg of Object.values(out.accounts)) {
      if (cfg.endOnScenario && !scenarioIds.has(cfg.endOnScenario)) throw new Error('scenario-reference');
    }
    for (const flow of out.flows) {
      if (flow.includedInFlowId && (flow.kind !== 'expense' || out.flows.find(x => x.id === flow.includedInFlowId)?.kind !== 'expense')) throw new Error('expense-parent');
      if (flow.incomeClass === 'channel_goal' && ['salary', 'gross_tc'].includes(flow.kind)) throw new Error('channel-goal-not-salary');
      if (flow.replacesIncomeId) {
        const parent = out.flows.find(x => x.id === flow.replacesIncomeId);
        if (!parent || parent.id === flow.id || parent.kind !== 'salary' || flow.kind !== 'salary' ||
            parent.category === 'partner' || flow.category === 'partner' ||
            parent.frequency === 'once' || flow.frequency === 'once') throw new Error('income-replacement-reference');
        if (!flow.start) throw new Error('income-replacement-start');
      }
      for (const key of ['includedInFlowId', 'tcParentId', 'replacesIncomeId']) {
        const seen = new Set([flow.id]);
        let parent = flow[key];
        while (parent) {
          if (seen.has(parent)) throw new Error('finance-reference-cycle');
          seen.add(parent);
          parent = out.flows.find(x => x.id === parent)?.[key];
        }
      }
    }
    const replacementKeys = new Set();
    for (const benefit of out.dbBenefits) {
      for (const key of ['sourceAccountId', 'destinationAccountId']) {
        if (benefit[key] != null && (!Number.isSafeInteger(benefit[key]) || !accountIds.has(benefit[key]))) throw new Error('db-account-reference');
      }
      const deferredTypes = ['traditional', 'pension_kr', 'dc_kr', 'irp_kr'];
      if (benefit.sourceAccountId != null && !deferredTypes.includes(state.accounts.find(a => a.id === benefit.sourceAccountId)?.type)) throw new Error('db-source-type');
      if (benefit.destinationAccountId != null && !deferredTypes.includes(state.accounts.find(a => a.id === benefit.destinationAccountId)?.type)) throw new Error('db-destination-type');
      if (benefit.settlement === 'retirement_account' && benefit.sourceAccountId != null &&
          benefit.sourceAccountId === benefit.destinationAccountId) throw new Error('db-same-account');
      if (benefit.replacesFlowId && !out.flows.some(x => x.id === benefit.replacesFlowId && x.frequency === 'once' && !['expense', 'gross_tc'].includes(x.kind))) throw new Error('db-income-reference');
      if (benefit.replacesEventId != null && (!Number.isSafeInteger(benefit.replacesEventId) ||
          !state.events.some(x => x.id === benefit.replacesEventId && x.type === 'lumpsum-in'))) throw new Error('db-event-reference');
      if (benefit.enabled && benefit.status !== 'unknown') {
        for (const key of ['replacesFlowId', 'replacesEventId']) if (benefit[key] != null && benefit[key] !== '') {
          const value = `${key}:${benefit[key]}`;
          if (replacementKeys.has(value)) throw new Error('db-duplicate-replacement');
          replacementKeys.add(value);
        }
      }
    }
    out.retirement = record(raw.retirement ?? {}, {
      spendingMode: E('', ['target', 'path'], 'target'), targetBasis: E('', ['today', 'retirement'], 'today'),
      pensionStartAge: N('', null, 100), pensionConfirmed: B(''),
      partialFiFrom: N('', null, 100), partialFiTo: N('', null, 100), coveragePct: P('', null, 0, 100),
      maintainedIncomeUSD: N(''),
    });
    const rt = out.retirement;
    for (const k of ['pensionStartAge', 'partialFiFrom', 'partialFiTo']) {
      if (rt[k] != null && (!Number.isInteger(rt[k]) || rt[k] < 1)) throw new Error('retirement-age');
    }
    if (rt.partialFiFrom != null && rt.partialFiTo != null && rt.partialFiTo < rt.partialFiFrom) throw new Error('fi-range');
    out.household = record(raw.household ?? {}, {
      includePartner: B(''), partnerStatus: E('', ['not_entered', 'entered']),
      childrenStatus: E('', ['not_entered', 'excluded', 'scenario']),
      parentsStatus: E('', ['not_entered', 'entered', 'included_in_other']),
      petStatus: E('', ['not_entered', 'entered', 'included_in_other']),
      travelStatus: E('', ['not_entered', 'entered', 'included_in_other']),
    });
    out.benefits = record(raw.benefits ?? {}, {
      nationalPensionStatus: E('', ['not_entered', 'enrolled', 'not_enrolled']),
      severanceStatus: E('', ['not_entered', 'dc', 'db', 'other']),
    });
    out.model = record(raw.model ?? {}, {
      includeTentative: B('', true), seed: S('', '1'), runs: N('', 1000, 2000),
    });
    if (!Number.isInteger(out.model.runs) || out.model.runs < 1) throw new Error('simulation-runs');
    return out;
  }
  function newRecord(group) {
    return { id: crypto.randomUUID(), ...Object.fromEntries(Object.entries(schemas[group]).map(([k, spec]) => [k, spec.value])),
      ...(['rsu', 'espp'].includes(group) ? { [group === 'rsu' ? 'schedule' : 'purchases']: [] } : {}) };
  }
  function convertLegacy(input) {
    const state = NWCore.validate(input);
    if (state.finance.useDetailedFlows || state.finance.flows.length) return state;
    const start = state.projectionStartDate;
    if (state.events.some(e => e.scenarioId && ['income', 'expense', 'income-add', 'expense-add'].includes(e.type))) throw new Error('conditional-legacy-flows-require-review');
    const currentAge = Number(state.inputs.currentAge);
    const dateFor = event => event.date || (Number(event.age) === currentAge ? start :
      `${Number(start.slice(0, 4)) + Number(event.age) - currentAge}-01-01`);
    const result = [];
    for (const currency of ['USD', 'KRW']) for (const kind of ['income', 'expense']) {
      let begin = start, value = state.money[kind === 'income' ? 'annualIncome' : 'annualExpense'][currency];
      let name = `Imported ${kind} ${currency}`, index = 0;
      const changes = state.events.filter(e => e.type === kind && e.currency === currency && dateFor(e) >= start)
        .sort((a, b) => dateFor(a).localeCompare(dateFor(b)) || a.id - b.id);
      function append(end) {
        if (end && end <= begin) return;
        result.push({ ...newRecord('flows'), id: `import-${kind}-${currency}-${index++}`,
          name, kind: kind === 'income' ? 'salary' : 'expense', currency, amount: NWCore.number(value),
          frequency: 'annual_rate', start: begin, end, status: 'confirmed', taxTreatment: 'net',
          businessCost: 0, taxPct: 0 });
      }
      for (const e of changes) {
        append(dateFor(e)); begin = dateFor(e); value = e.value; name = e.name || name;
      }
      append('');
    }
    for (const e of state.events.filter(x => ['income-add', 'expense-add'].includes(x.type) && dateFor(x) >= start)) {
      result.push({ ...newRecord('flows'), id: `import-add-${e.id}`, name: e.name,
        kind: e.type === 'income-add' ? 'other' : 'expense', currency: e.currency,
        amount: NWCore.number(e.value), frequency: 'annual_rate', start: dateFor(e),
        end: e.endDate || (e.endAge ? `${Number(start.slice(0, 4)) + Number(e.endAge) - currentAge}-01-01` : ''),
        taxTreatment: 'net', taxPct: 0, businessCost: 0, status: 'confirmed',
        retirementRole: 'additional', continueAfterRetirement: true });
    }
    state.finance.flows = result;
    state.finance.useDetailedFlows = true;
    state.finance.legacyEventsArchived = true;
    return NWCore.validate(state);
  }
  function accountDefaults(a) {
    return record({ model: a.type === 'taxable' ? 'brokerage' : a.type === 'cash' ? 'cash'
      : a.type === 'roth' ? 'roth' : 'deferred' }, accountSchema);
  }
  function linkedRecord(state, item) {
    const f = state.finance, group = item.referenceGroup, id = item.referenceId;
    if (group === 'accounts') return state.accounts.find(x => String(x.id) === id);
    if (group === 'cash') return ['USD', 'KRW'].includes(id) ? f.cash[id] : null;
    if (['retirement', 'benefits', 'usPolicy'].includes(group)) return id === group ? f[group] : null;
    return Array.isArray(f[group]) ? f[group].find(x => x.id === id) : null;
  }
  function allocationIssues(state, rule) {
    const reserve = state.finance.cashReserves[rule.currency], missing = [];
    if (rule.percentPct == null) missing.push('percentPct');
    if (!state.accounts.some(x => x.id === rule.accountId && x.type === 'taxable' &&
        (state.finance.accounts[x.id].owner !== 'partner' || state.finance.household.includePartner))) missing.push('accountId');
    if (reserve.emergencyAmount == null) missing.push('emergencyAmount');
    if (reserve.earmarkAmount == null) missing.push('earmarkAmount');
    return missing;
  }
  function incomePlanIncludes(finance, classification) {
    if (!finance.incomePlan.enabled) return true;
    const level = { confirmed_pay: 0, baseline: 0, career: 1, channel_goal: 2 };
    return level[classification] != null && level[classification] <=
      { baseline: 0, career: 1, goal: 2 }[finance.incomePlan.view];
  }
  function incomePlanIssues(state) {
    const f = state.finance, issues = [];
    for (const group of ['flows', 'rsu', 'espp']) for (const item of f[group]) {
      if (group === 'flows' && (item.kind === 'expense' || item.category === 'partner')) continue;
      if (item.incomeClass === 'needs_review') issues.push({ group, id: item.id, reason: 'needs_review' });
      if (group === 'flows' && item.kind === 'salary' && item.incomeClass === 'career' && !item.replacesIncomeId) {
        issues.push({ group, id: item.id, reason: 'replacement_required' });
      }
    }
    return issues;
  }
  function comparisonIssues(state, comparison) {
    const source = state.finance.flows.find(x => x.id === comparison.sourceFlowId && x.kind === 'business'), missing = [];
    if (!source) missing.push('sourceFlowId');
    if (source && (source.enabled === false || source.status === 'unknown')) missing.push('source-enabled');
    if (comparison.status === 'estimated' && !state.finance.model.includeTentative) missing.push('includeTentative');
    if (!comparison.start) missing.push('start');
    for (const key of ['amount', 'businessCost', 'taxPct']) if (comparison[key] == null) missing.push(key);
    if (!state.finance.useDetailedFlows) missing.push('useDetailedFlows');
    if (source && comparison.start && ((source.end && comparison.start >= source.end) ||
        (source.start && comparison.start < source.start))) missing.push('source-period');
    return missing;
  }
  function planningStatus(state, item, model = null) {
    const f = state.finance, group = item.referenceGroup, target = linkedRecord(state, item), missing = [];
    if (!target) missing.push('reference');
    if (!item.reviewConfirmed) missing.push('reviewConfirmed');
    let included = false;
    if (target) {
      const active = target.enabled !== false && target.status !== 'unknown' &&
        (target.status !== 'estimated' || f.model.includeTentative) &&
        (!target.scenarioId || (model ? model.scenarios.has(target.scenarioId) : f.scenarios.some(x => x.id === target.scenarioId &&
          x.enabled && x.status !== 'unknown' && (x.status !== 'estimated' || f.model.includeTentative))));
      let required = [];
      if (group === 'flows') {
        required = ['amount', ...(target.taxTreatment === 'gross' ? ['taxPct'] : []),
          ...(target.kind === 'business' ? ['businessCost'] : []), ...(target.kind === 'gross_tc' ? ['cashSharePct'] : [])];
        if (!target.start) missing.push('start');
        included = !!(active && f.useDetailedFlows && (!model || model.flows.some(x => x.id === target.id)));
      } else if (group === 'contributions') {
        required = ['accountId', 'amount'];
        if (!target.start) missing.push('start');
        const account = state.accounts.find(a => a.id === target.accountId);
        included = active && !!target.start && target.amount != null && !!account &&
          (f.accounts[account.id].owner !== 'partner' || f.household.includePartner) &&
          (!model || target.start < model.end && (!target.end || target.end > model.start) &&
            (target.continueAfterRetirement || target.start < model.retireDate));
      } else if (group === 'allocations') {
        missing.push(...allocationIssues(state, target));
        included = active && !allocationIssues(state, target).length &&
          (!model || (target.start || state.projectionStartDate) < model.end && (!target.end || target.end > model.start));
      } else if (group === 'savingsPlans') {
        required = ['accountId', 'amount', 'interestPct', 'matchPct'];
        if (!target.start) missing.push('start');
        if (!target.eligibilityAssumed) missing.push('eligibilityAssumed');
        included = active && !!target.start && target.amount != null && target.interestPct != null && target.accountId != null;
      } else if (group === 'vehicles') {
        required = ['price', 'fees', 'depreciationPct'];
        if (!target.date) missing.push('date');
        included = active && !!target.date && target.price != null;
      } else if (group === 'usPolicy') {
        required = ['spouseIncomeAnnual'];
        if (!target.start) missing.push('start');
        if (!target.matchConfirmed) missing.push('matchConfirmed');
        included = target.enabled && !!target.start;
      } else if (group === 'comparisons') {
        missing.push(...comparisonIssues(state, target));
        // Ready comparisons remain separate from the baseline projection.
      } else if (group === 'rsu' || group === 'espp') {
        const entries = group === 'rsu' ? target.schedule : target.purchases;
        if (!entries.length) missing.push('schedule');
        required = ['taxPct', ...(target.saleMode === 'hold' ? ['accountId'] : [])];
        if (group === 'espp') {
          if (!target.start) missing.push('start');
          required.push('eligibleAnnualPay');
          if (!target.ruleConfirmed) missing.push('ruleConfirmed');
          if (entries.some(x => !x.offeringPrice || !x.marketPrice)) missing.push('prices');
        } else if (entries.some(x => x.amount == null && (x.shares == null || x.price == null))) missing.push('vest-value');
        const scenario = target.scenarioId ? f.scenarios.find(x => x.id === target.scenarioId) : null;
        const selected = model ? (group === 'rsu' ? model.grants : model.espp).some(x => x.id === target.id) :
          incomePlanIncludes(f, target.incomeClass);
        included = active && selected && entries.some(x => (!model || x.date >= model.start && x.date < model.end) &&
          (!scenario?.start || x.date >= scenario.start) && (!scenario?.end || x.date < scenario.end));
      } else if (group === 'homes') {
        if (!target.date) missing.push('date');
        required = ['price', ...(target.downPaymentPct === 100 ? [] : ['loanRatePct']),
          'closingCost', 'annualPropertyTax', 'annualInsurance', 'annualMaintenance'];
        const scenario = target.scenarioId ? f.scenarios.find(x => x.id === target.scenarioId) : null;
        included = active && !!target.date && target.price != null && (target.downPaymentPct === 100 || target.loanRatePct != null) &&
          (!model || target.date >= model.start && target.date < model.end) &&
          (!scenario?.start || target.date >= scenario.start) && (!scenario?.end || target.date < scenario.end);
      } else if (group === 'accounts') {
        const cfg = f.accounts[target.id];
        if (!cfg.balanceConfirmed) missing.push('balanceConfirmed');
        if (!cfg.returnConfirmed) missing.push('returnConfirmed');
        if (!cfg.taxConfirmed) missing.push('taxConfirmed');
        for (const key of cfg.model === 'brokerage' ? ['costBasis', 'capitalGainsTaxPct', 'dividendTaxPct'] :
          cfg.model === 'cash' ? ['interestTaxPct'] : ['effectiveTaxPct']) if (cfg[key] == null) missing.push(key);
        included = cfg.owner !== 'partner' || f.household.includePartner;
      } else if (group === 'cash') {
        if (!target.confirmed) missing.push('confirmed');
        required = ['ratePct', 'interestTaxPct']; included = true;
      } else if (group === 'scenarios') {
        if (!target.start) missing.push('start');
        included = active && (!model || (target.start || model.start) < model.end && (!target.end || target.end > model.start));
      } else if (group === 'retirement') {
        required = ['partialFiFrom', 'partialFiTo', 'coveragePct', 'maintainedIncomeUSD'];
      } else if (group === 'benefits') {
        if (target.nationalPensionStatus === 'not_entered') missing.push('eligibility');
      } else if (group === 'dbBenefits') {
        if (!target.paymentDate) missing.push('paymentDate');
        required = ['expectedAmount'];
        included = !!model?.dbBenefits.some(x => x.id === target.id);
      }
      for (const key of required) if (target[key] == null) missing.push(key);
      if (target.status === 'unknown') missing.push('status');
    }
    return { id: item.id, name: item.name, recordPresent: !!target, included,
      ready: missing.length === 0, missing: [...new Set(missing)], notes: item.notes };
  }
  window.NWFinanceState = { defaults, normalize, schemas, accountSchema, reserveSchema, usPolicySchema, newRecord, convertLegacy,
    accountDefaults, linkedRecord, allocationIssues, comparisonIssues, planningStatus, incomePlanIncludes, incomePlanIssues };
})();
