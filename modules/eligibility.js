import { appState, saveState, addAuditLog, registerRenderer } from '../app.js';

// Elements
const tableBody = document.getElementById('eligibility-table-body');
const refreshBtn = document.getElementById('btn-refresh-candidates');
const deferPanel = document.getElementById('deferral-panel');
const deferLoanNo = document.getElementById('defer-loan-no');
const deferReasonSelect = document.getElementById('defer-reason');
const deferComments = document.getElementById('defer-comments');
const submitDeferralBtn = document.getElementById('btn-submit-deferral');
const closeDeferralBtn = document.getElementById('btn-close-deferral');

export function getLTV(loan) {
  const spotRate = appState.marketRates.goldPrice22K; // Spot rate for 22K base
  const purityFactor = appState.marketRates.purityFactors[loan.goldPurity] || 1.0;
  
  // Calculate gold value based on net weight and spot adjusted for purity relative to 22K
  const baseValue = loan.goldNetWeight * spotRate * (purityFactor / 0.9167); 
  const totalDues = loan.principalOutstanding + loan.accruedInterest + loan.charges;
  return Math.round((totalDues / baseValue) * 100);
}

// Evaluate eligibility rules
export function evaluateEligibility() {
  const overdueThreshold = appState.policy.overdueDays;
  const emiThreshold = appState.policy.emiDefaultCount;
  const ltvThreshold = appState.policy.ltvCritical;

  appState.loans.forEach(loan => {
    // If loan is already in notice or further, skip re-evaluation
    if (!['Active', 'Excluded'].includes(loan.status)) return;

    // Hard exclusions
    if (loan.isFrozen) {
      loan.status = 'Excluded';
      loan.exclusionReason = 'Account Frozen / Burglary Hold';
      return;
    }
    if (loan.hasDispute) {
      loan.status = 'Excluded';
      loan.exclusionReason = 'Legal Hold / Court Dispute';
      return;
    }

    // Determine triggers
    const ltv = getLTV(loan);
    const maturityTime = new Date(loan.maturityDate).getTime();
    const currentTime = new Date('2026-06-18').getTime(); // Simulated date
    const overdueDays = Math.max(0, Math.floor((currentTime - maturityTime) / (1000 * 60 * 60 * 24)));
    
    let isCandidate = false;
    let trigger = '';

    if (overdueDays > 0) {
      isCandidate = true;
      trigger = `Overdue Maturity (${overdueDays} Days)`;
    } else if (loan.missedEMIs && loan.missedEMIs >= emiThreshold) {
      isCandidate = true;
      trigger = `EMI Default (${loan.missedEMIs} missed)`;
    } else if (ltv >= ltvThreshold) {
      isCandidate = true;
      trigger = `LTV Breach (${ltv}%)`;
    } else if (loan.purityStatus === 'Spurious') {
      isCandidate = true;
      trigger = `Inferior Purity (Spurious Check)`;
    }

    if (isCandidate) {
      if (loan.status !== 'Excluded') {
        loan.status = 'Active'; // candidate
        loan.triggerText = trigger;
      }
    } else {
      loan.status = 'Active';
      loan.triggerText = '';
      loan.exclusionReason = '';
    }
  });

  saveState();
}

export function renderEligibility() {
  if (!tableBody) return;
  
  evaluateEligibility();
  
  tableBody.innerHTML = '';
  
  const eligibleLoans = appState.loans.filter(l => ['Active', 'Excluded', 'Eligible'].includes(l.status));
  
  if (eligibleLoans.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">No candidate loans found in pipeline</td></tr>`;
    return;
  }
  
  eligibleLoans.forEach(loan => {
    const ltv = getLTV(loan);
    const totalDues = loan.principalOutstanding + loan.accruedInterest + loan.charges;
    
    let rowStatusHtml = '';
    let actionButtons = '';
    
    if (loan.status === 'Excluded') {
      rowStatusHtml = `<span class="badge badge-rose" title="${loan.exclusionReason}">Hold: Excluded</span><div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 4px;">${loan.exclusionReason}</div>`;
      actionButtons = `<button class="btn btn-secondary btn-sm" onclick="releaseHold('${loan.loanNo}')">Release Hold</button>`;
    } else if (loan.status === 'Eligible') {
      rowStatusHtml = `<span class="badge badge-blue">Queued for Notice</span>`;
      actionButtons = `<span style="font-size: 0.8rem; color: var(--text-muted);">Awaiting communication dispatch</span>`;
    } else if (loan.triggerText) {
      rowStatusHtml = `<span class="badge badge-amber">Triggered Candidate</span>`;
      actionButtons = `
        <button class="btn btn-primary btn-sm" onclick="queueForNotice('${loan.loanNo}')">Queue Notice</button>
        <button class="btn btn-secondary btn-sm" onclick="openDeferPanel('${loan.loanNo}')">Defer</button>
      `;
    } else {
      rowStatusHtml = `<span class="badge badge-emerald">Healthy Account</span>`;
      actionButtons = `<span style="font-size: 0.8rem; color: var(--text-muted);">No action required</span>`;
    }

    tableBody.innerHTML += `
      <tr>
        <td>
          <strong style="color: var(--color-gold-text);">${loan.loanNo}</strong><br>
          <span style="font-size: 0.8rem; color: var(--text-secondary);">${loan.customerName}</span>
        </td>
        <td>
          Principal: ₹${loan.principalOutstanding.toLocaleString('en-IN')}<br>
          Dues: ₹${totalDues.toLocaleString('en-IN')}
        </td>
        <td>
          LTV: <strong style="${ltv >= appState.policy.ltvCritical ? 'color: var(--accent-rose);' : ''}">${ltv}%</strong><br>
          Weight: ${loan.goldNetWeight}g (${loan.goldPurity}K)
        </td>
        <td>
          <span style="color: var(--accent-amber); font-weight: 500;">${loan.triggerText || 'None'}</span>
        </td>
        <td>
          ${rowStatusHtml}
        </td>
        <td>
          <div style="display: flex; gap: 8px;">
            ${actionButtons}
          </div>
        </td>
      </tr>
    `;
  });
}

// Global actions exposed on window for quick button click binding
window.queueForNotice = function(loanNo) {
  const loan = appState.loans.find(l => l.loanNo === loanNo);
  if (loan) {
    loan.status = 'Eligible';
    addAuditLog(`Loan ${loanNo} placed in notice dispatch queue.`, 'success');
    saveState();
    renderEligibility();
  }
};

window.releaseHold = function(loanNo) {
  const loan = appState.loans.find(l => l.loanNo === loanNo);
  if (loan) {
    loan.status = 'Active';
    loan.isFrozen = false;
    loan.hasDispute = false;
    loan.exclusionReason = '';
    addAuditLog(`Manager released hold for loan ${loanNo}. Re-evaluating candidate.`, 'warning');
    saveState();
    renderEligibility();
  }
};

window.openDeferPanel = function(loanNo) {
  if (deferPanel) {
    deferPanel.style.display = 'block';
    deferLoanNo.value = loanNo;
    deferComments.value = '';
    deferPanel.scrollIntoView({ behavior: 'smooth' });
  }
};

if (closeDeferralBtn) {
  closeDeferralBtn.addEventListener('click', () => {
    if (deferPanel) deferPanel.style.display = 'none';
  });
}

if (submitDeferralBtn) {
  submitDeferralBtn.addEventListener('click', () => {
    const loanNo = deferLoanNo.value;
    const reason = deferReasonSelect.value;
    const comments = deferComments.value || 'No comments';
    
    const loan = appState.loans.find(l => l.loanNo === loanNo);
    if (loan) {
      loan.status = 'Excluded';
      loan.exclusionReason = `Hold: ${reason} (${comments})`;
      addAuditLog(`Approved deferral exception for loan ${loanNo}. Hold reason: ${reason}. Checker comment: ${comments}`, 'warning');
      saveState();
      if (deferPanel) deferPanel.style.display = 'none';
      renderEligibility();
    }
  });
}

if (refreshBtn) {
  refreshBtn.addEventListener('click', () => {
    evaluateEligibility();
    renderEligibility();
    addAuditLog('Re-ran eligibility rules algorithm against active loan portfolio.', 'success');
  });
}

// Register
registerRenderer('eligibility', renderEligibility);
