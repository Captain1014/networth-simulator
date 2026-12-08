/* Display preferences only: never included in financial state or simulation inputs. */
const UI = { tableDetails: false, rows: [], financeTab: 'cashflow' };
function isPresented(element) {
  if (!element?.isConnected || element.closest('[hidden]')) return false;
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent.tagName === 'DETAILS' && !parent.open &&
        !parent.querySelector(':scope > summary')?.contains(element)) return false;
  }
  return element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
}
function revealDisclosure(element) {
  for (let parent = element; parent; parent = parent.parentElement) {
    if (parent.tagName === 'DETAILS') parent.open = true;
  }
}
function financeTabFor(group) {
  if (group === 'flows') return 'cashflow';
  if (['allocations', 'contributions', 'savingsPlans', 'cashReserves'].includes(group)) return 'saving';
  if (['planningItems', 'scenarios', 'homes', 'dbBenefits', 'vehicles'].includes(group)) return 'plans';
  return 'advanced';
}
function financeShowTab(tab, focus = false) {
  UI.financeTab = tab;
  document.querySelectorAll('[data-finance-tab]').forEach(button => {
    const selected = button.dataset.financeTab === tab;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected && focus) button.focus();
  });
  document.querySelectorAll('[data-finance-panel]').forEach(panel => {
    panel.hidden = panel.dataset.financePanel !== tab;
  });
}
function focusFinanceRecord(id) {
  const f = financeEnsure();
  const group = Object.keys(NWFinanceState.schemas).find(key => f[key].some(x => x.id === id));
  if (!group) return;
  openFinanceSettings();
  financeShowTab(financeTabFor(group));
  const section = document.getElementById('finance-record-' + id);
  if (section) {
    revealDisclosure(section);
    section.scrollIntoView({ block: 'nearest' });
    section.querySelector('input, select')?.focus({ preventScroll: true });
  }
}
function setupSimplePresentation() {
  const left = document.querySelector('.left-panel');
  const navigation = document.createElement('nav');
  navigation.className = 'input-navigation';
  navigation.setAttribute('aria-label', L('Edit your inputs', '입력 항목 선택'));
  for (const [key, title] of [
    ['basic', L('Overview', '기본 정보')], ['accounts', L('Accounts', '계좌')],
    ['events', L('Life plans', '인생 계획')],
  ]) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = title; button.dataset.inputPanel = key;
    button.setAttribute('aria-controls', 'panel-' + key);
    button.setAttribute('aria-pressed', String(key === 'basic'));
    button.addEventListener('click', () => mTab(key));
    navigation.appendChild(button);
  }
  left.prepend(navigation);
  const depositField = document.getElementById('rentalDepositAsset').closest('.field');
  depositField.querySelector('label').textContent = L('Refundable rental deposit', '반환받을 임대보증금');
  const cashSection = document.getElementById('investAsset').closest('.section');
  cashSection.insertBefore(depositField, cashSection.querySelector('.row2'));

  // Keep the original fields and IDs in the DOM for old profiles and recovery.
  for (const key of ['section.real', 'section.debt', 'section.income', 'section.fire']) {
    const title = document.querySelector(`#panel-basic [data-i18n="${key}"]`);
    const section = title?.closest('.section');
    if (!section) continue;
    const details = document.createElement('details');
    details.className = 'section input-disclosure';
    const summary = document.createElement('summary');
    summary.textContent = title.textContent;
    summary.dataset.i18n = key;
    title.remove();
    const body = document.createElement('div'); body.className = 'input-disclosure-body';
    while (section.firstChild) body.appendChild(section.firstChild);
    details.append(summary, body); section.replaceWith(details);
  }
  const reference = document.getElementById('returnRate').closest('.field');
  const assumptions = document.createElement('details'); assumptions.className = 'input-assumptions';
  const assumptionsTitle = document.createElement('summary');
  assumptionsTitle.textContent = L('Legacy return reference', '이전 수익률 참고값');
  reference.before(assumptions); assumptions.append(assumptionsTitle, reference);

  const headerBody = document.querySelector('.header h1').parentElement;
  const backup = document.createElement('details'); backup.className = 'header-tools';
  const backupTitle = document.createElement('summary');
  backupTitle.textContent = L('Backup, restore & export', '백업·복원·내보내기');
  backup.appendChild(backupTitle);
  const backupBody = document.createElement('div'); backupBody.className = 'header-tools-body';
  headerBody.querySelectorAll('button, #exportToast').forEach(el => backupBody.appendChild(el));
  headerBody.querySelectorAll('br').forEach(el => el.remove());
  backup.appendChild(backupBody); headerBody.appendChild(backup);

  const bar = document.getElementById('workspaceBar');
  const tools = document.createElement('details'); tools.id = 'workspaceTools';
  const toolsTitle = document.createElement('summary');
  toolsTitle.textContent = L('Exchange rate & storage details', '환율·저장·복구 상세');
  tools.appendChild(toolsTitle);
  [...bar.children].filter(el => el.matches('.fx-row, details, #lastBackupStatus') ||
    el.tagName === 'P' && !el.id).forEach(el => tools.appendChild(el));
  bar.appendChild(tools);
  const explanation = document.querySelector('.finance-model-description');
  if (explanation) tools.appendChild(explanation);
  bar.querySelector('.workspace-top').appendChild(document.querySelector('.finance-actions'));
  const profileButton = document.getElementById('privateFinanceFile').previousElementSibling;
  profileButton.id = 'loadPrivateFinanceProfile';
  profileButton.classList.add('primary-action');
  document.querySelector('.finance-actions')?.classList.add('primary-actions');

  const availableCard = document.getElementById('sumDebt').closest('.sum-card');
  const availableLabel = availableCard.querySelector('.lbl');
  availableLabel.removeAttribute('data-i18n');
  availableLabel.textContent = L('Available now (estimated)', '현재 가용자금 (추정)');
  availableCard.dataset.summaryMetric = 'available';
  document.getElementById('sumSave').closest('.sum-card').hidden = true;

  const toolbar = document.querySelector('.tbl-top');
  const toggleLabel = document.createElement('label'); toggleLabel.className = 'rt-toggle table-detail-toggle';
  const toggle = document.createElement('input');
  toggle.type = 'checkbox'; toggle.id = 'showCalculationDetails';
  toggle.setAttribute('aria-controls', 'tblHead tblBody');
  toggle.addEventListener('change', () => {
    UI.tableDetails = toggle.checked;
    renderFinanceTable(UI.rows);
  });
  toggleLabel.append(toggle, document.createTextNode(L('Detailed breakdown', '계산 상세 보기')));
  toolbar.appendChild(toggleLabel);
  const help = document.createElement('p'); help.id = 'yearlyTableHelp'; help.className = 'table-help';
  toolbar.after(help);
  const mcMeaning = document.createElement('p'); mcMeaning.id = 'mcMeaning'; mcMeaning.className = 'mc-explanation';
  mcMeaning.hidden = true; mcMeaning.setAttribute('role', 'status');
  document.getElementById('mc-controls').after(mcMeaning);
  let mobile = window.innerWidth <= 768;
  window.addEventListener('resize', () => {
    const next = window.innerWidth <= 768;
    if (next === mobile) return;
    const active = left.querySelector('.tab-panel.active')?.id.replace('panel-', '') || 'basic';
    mTab(active); mobile = next;
  });
}
