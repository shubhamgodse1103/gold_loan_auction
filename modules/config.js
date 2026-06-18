import { appState, saveState, addAuditLog, registerRenderer } from '../app.js';

// Configuration Form elements
const overdueDaysInput = document.getElementById('cfg-overdue-days');
const emiDefaultInput = document.getElementById('cfg-emi-default');
const ltvCriticalInput = document.getElementById('cfg-ltv-critical');
const noticePeriodInput = document.getElementById('cfg-notice-period');
const reserveFormulaSelect = document.getElementById('cfg-reserve-formula');
const minBiddersInput = document.getElementById('cfg-min-bidders');
const refundModeSelect = document.getElementById('cfg-refund-mode');
const surplusInterestInput = document.getElementById('cfg-surplus-interest');
const configForm = document.getElementById('policy-config-form');

// Render Policy Panel
export function renderPolicyConfig() {
  if (!overdueDaysInput) return;
  
  overdueDaysInput.value = appState.policy.overdueDays;
  emiDefaultInput.value = appState.policy.emiDefaultCount;
  ltvCriticalInput.value = appState.policy.ltvCritical;
  noticePeriodInput.value = appState.policy.noticePeriod;
  reserveFormulaSelect.value = appState.policy.reservePriceFormula;
  minBiddersInput.value = appState.policy.minBidders;
  refundModeSelect.value = appState.policy.refundMode;
  surplusInterestInput.value = appState.policy.delayInterestRate;
}

// Form Submission Event
if (configForm) {
  configForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    // Capture previous values to show diff in audit logs
    const prev = { ...appState.policy };
    
    appState.policy.overdueDays = parseInt(overdueDaysInput.value, 10);
    appState.policy.emiDefaultCount = parseInt(emiDefaultInput.value, 10);
    appState.policy.ltvCritical = parseInt(ltvCriticalInput.value, 10);
    appState.policy.noticePeriod = parseInt(noticePeriodInput.value, 10);
    appState.policy.reservePriceFormula = reserveFormulaSelect.value;
    appState.policy.minBidders = parseInt(minBiddersInput.value, 10);
    appState.policy.refundMode = refundModeSelect.value;
    appState.policy.delayInterestRate = parseFloat(surplusInterestInput.value);

    // Save and Log
    saveState();
    
    let changeSummary = [];
    if (prev.overdueDays !== appState.policy.overdueDays) changeSummary.push(`Overdue: ${prev.overdueDays}d -> ${appState.policy.overdueDays}d`);
    if (prev.ltvCritical !== appState.policy.ltvCritical) changeSummary.push(`LTV: ${prev.ltvCritical}% -> ${appState.policy.ltvCritical}%`);
    if (prev.noticePeriod !== appState.policy.noticePeriod) changeSummary.push(`Notice Window: ${prev.noticePeriod}d -> ${appState.policy.noticePeriod}d`);
    if (prev.reservePriceFormula !== appState.policy.reservePriceFormula) changeSummary.push(`Reserve Basis: ${prev.reservePriceFormula} -> ${appState.policy.reservePriceFormula}`);

    addAuditLog(`Policy parameters updated. Changes: ${changeSummary.join(', ') || 'no numeric values changed'}`, 'warning');
    
    alert("Lender policy settings updated successfully!");
  });
}

// Register with App core
registerRenderer('policy-config', renderPolicyConfig);
