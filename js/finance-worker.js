/* Private profile data stays in this browser worker; no network submission. */
self.window = self;
importScripts('core.js?v=20261209-1', 'finance-state.js?v=20261209-1', 'finance-tax.js?v=20261209-1',
  'finance-policy.js?v=20261209-1', 'finance-timeline.js?v=20261209-1', 'finance-engine.js?v=20261209-1');
self.onmessage = event => {
  try { self.postMessage({ result: NWFinanceEngine.monteCarlo(event.data.state) }); }
  catch (error) { self.postMessage({ error: error.message || 'simulation-error' }); }
};
