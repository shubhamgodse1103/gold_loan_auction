import { appState, saveState, addAuditLog, registerRenderer } from '../app.js';

const tableBody = document.getElementById('valuation-table-body');

export function calculateReserve(loan) {
  const isAvg30 = appState.policy.reservePriceFormula === '85avg30';
  const basePrice = isAvg30 ? appState.marketRates.goldPrice30Avg24K : appState.marketRates.goldPrice24K;
  
  // Calculate purity factor relative to 24K
  const purityFactor = appState.marketRates.purityFactors[loan.verificationPurity || loan.goldPurity] || 1.0;
  
  // Reserve ratio: 85% for average, 90% for spot
  const ratio = isAvg30 ? 0.85 : 0.90;
  
  return Math.round(loan.goldNetWeight * basePrice * purityFactor * ratio);
}

export function renderValuation() {
  if (!tableBody) return;
  
  tableBody.innerHTML = '';
  
  // Accounts that are noticed (notice period counting/delivered) or already valued
  const valuationLoans = appState.loans.filter(l => ['Noticed', 'Valued', 'Bidding', 'H1 Declared', 'Settled'].includes(l.status));
  
  if (valuationLoans.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">No noticed accounts awaiting lot appraisal</td></tr>`;
    return;
  }
  
  valuationLoans.forEach(loan => {
    const isAvg30 = appState.policy.reservePriceFormula === '85avg30';
    const reserveVal = calculateReserve(loan);
    const purityFactor = appState.marketRates.purityFactors[loan.verificationPurity] || 1.0;
    const isDelivered = loan.noticeReceiptStatus === 'Delivered';
    
    let approvalColumn = '';
    
    if (loan.status === 'Noticed') {
      if (!isDelivered) {
        approvalColumn = `
          <div style="color: var(--accent-rose); font-size: 0.8rem; font-weight: 600;">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: middle;"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
            Notice Undelivered
          </div>
        `;
      } else {
        approvalColumn = `
          <div style="display:flex; flex-direction:column; gap:6px;">
            ${loan.purityStatus === 'Spurious' ? `
              <div class="form-group" style="margin-bottom: 4px;">
                <label style="font-size:0.65rem;">Appraiser Cert (PDF)</label>
                <input type="file" id="cert-upload-${loan.loanNo}" style="font-size:0.75rem; padding: 4px;" accept=".pdf">
              </div>
            ` : ''}
            <button class="btn btn-primary btn-sm btn-success" onclick="approveValuationLot('${loan.loanNo}')">Approve & Lock Lot</button>
          </div>
        `;
      }
    } else {
      // Valued or above
      approvalColumn = `
        <div>
          <span class="badge badge-emerald">Locked & Approved</span><br>
          <span style="font-size:0.75rem; color:var(--text-muted);">By: central_checker</span>
        </div>
      `;
    }
    
    // Spurious flag styling
    const purityStyle = loan.purityStatus === 'Spurious' ? 'color: var(--accent-rose); font-weight: 700;' : 'color: var(--text-secondary);';
    
    tableBody.innerHTML += `
      <tr>
        <td>
          <strong style="color: var(--color-gold-text);">${loan.loanNo}</strong><br>
          <span style="font-size: 0.8rem; color: var(--text-secondary);">${loan.customerName}</span>
        </td>
        <td>
          Gross: ${loan.goldGrossWeight}g<br>
          Net: <strong>${loan.goldNetWeight}g</strong>
        </td>
        <td>${loan.goldPurity} Karats</td>
        <td>
          <span style="${purityStyle}">${loan.verificationPurity} Karats</span>
          ${loan.purityStatus === 'Spurious' ? '<br><span class="badge badge-rose" style="font-size:0.65rem; margin-top:2px;">Inferior Purity</span>' : ''}
        </td>
        <td>
          ${isAvg30 ? '30-Day Avg 24K' : 'Spot 24K'}<br>
          Factor: ${purityFactor.toFixed(4)}
        </td>
        <td>
          <strong style="color: var(--color-gold-text); font-size: 1rem;">₹${reserveVal.toLocaleString('en-IN')}</strong><br>
          <span style="font-size:0.75rem; color: var(--text-muted);">${isAvg30 ? '85% Policy basis' : '90% Spot basis'}</span>
        </td>
        <td>
          ${approvalColumn}
        </td>
      </tr>
    `;
  });
}

window.approveValuationLot = function(loanNo) {
  const loan = appState.loans.find(l => l.loanNo === loanNo);
  if (!loan) return;
  
  // Double-check Notice receipt (pre-auction gate check)
  if (loan.noticeReceiptStatus !== 'Delivered') {
    alert(`Compliance Warning: Cannot schedule auction for ${loanNo}. Notice delivery is not verified!`);
    return;
  }
  
  // Spurious check verification certificate upload validation
  if (loan.purityStatus === 'Spurious') {
    const certInput = document.getElementById(`cert-upload-${loanNo}`);
    if (!certInput || certInput.files.length === 0) {
      alert(`Process Lapse: External Appraiser Purity Certificate (PDF) is mandatory for spurious lot ${loanNo}!`);
      return;
    }
  }
  
  const finalReserve = calculateReserve(loan);
  loan.reservePrice = finalReserve;
  loan.status = 'Valued';
  
  // Initialize bids record for this loan
  appState.bids[loanNo] = [];
  
  addAuditLog(`Appraisal lot finalized for loan ${loanNo}. Locked Reserve Price: ₹${finalReserve.toLocaleString('en-IN')} (verified by Central Checker).`, 'success');
  saveState();
  renderValuation();
  alert(`Lot ${loanNo} reserve price approved and locked successfully!`);
};

// Register
registerRenderer('valuation', renderValuation);
