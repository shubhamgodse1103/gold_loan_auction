import { appState, saveState, addAuditLog, registerRenderer } from '../app.js';
import { getLTV } from './eligibility.js';

// DOM elements
const loanSelect = document.getElementById('borrower-loan-selector');
const detailsPanel = document.getElementById('borrower-details-panel');
const accNoHeader = document.getElementById('borrower-acc-no');
const nameLbl = document.getElementById('borrower-name-lbl');
const principalLbl = document.getElementById('borrower-principal-lbl');
const interestLbl = document.getElementById('borrower-interest-lbl');
const chargesLbl = document.getElementById('borrower-charges-lbl');
const totalLbl = document.getElementById('borrower-total-lbl');
const ltvLbl = document.getElementById('borrower-ltv-lbl');
const custodyLbl = document.getElementById('borrower-custody-lbl');

const btnRedeem = document.getElementById('btn-resolve-redeem');
const btnTopup = document.getElementById('btn-resolve-topup');
const btnGrievance = document.getElementById('btn-resolve-dispute');
const grievanceText = document.getElementById('borrower-dispute-text');

export function renderBorrowerDesk() {
  if (!loanSelect) return;
  
  const previousSelected = loanSelect.value;
  loanSelect.innerHTML = '<option value="">-- Choose Account --</option>';
  
  // Display all loans except settled/redeemed
  const activeLoans = appState.loans.filter(l => l.status !== 'Settled' && l.custodyLocation !== 'Delivered to Customer');
  
  activeLoans.forEach(l => {
    loanSelect.innerHTML += `<option value="${l.loanNo}">${l.loanNo} (${l.customerName}) - Status: ${l.status}</option>`;
  });
  
  if (previousSelected && activeLoans.some(l => l.loanNo === previousSelected)) {
    loanSelect.value = previousSelected;
    showBorrowerDetails(previousSelected);
  } else {
    detailsPanel.style.display = 'none';
  }
}

function showBorrowerDetails(loanNo) {
  const loan = appState.loans.find(l => l.loanNo === loanNo);
  if (!loan) {
    detailsPanel.style.display = 'none';
    return;
  }
  
  accNoHeader.textContent = loan.loanNo;
  nameLbl.textContent = loan.customerName;
  principalLbl.textContent = `₹${loan.principalOutstanding.toLocaleString('en-IN')}`;
  interestLbl.textContent = `₹${loan.accruedInterest.toLocaleString('en-IN')}`;
  chargesLbl.textContent = `₹${loan.charges.toLocaleString('en-IN')}`;
  
  const total = loan.principalOutstanding + loan.accruedInterest + loan.charges;
  totalLbl.textContent = `₹${total.toLocaleString('en-IN')}`;
  
  const ltv = getLTV(loan);
  ltvLbl.textContent = `${ltv}%`;
  if (ltv >= appState.policy.ltvCritical) {
    ltvLbl.style.color = 'var(--accent-rose)';
  } else {
    ltvLbl.style.color = 'var(--accent-emerald)';
  }
  
  custodyLbl.textContent = loan.custodyLocation;
  
  detailsPanel.style.display = 'grid';
}

if (loanSelect) {
  loanSelect.addEventListener('change', () => {
    const loanNo = loanSelect.value;
    if (loanNo) {
      showBorrowerDetails(loanNo);
    } else {
      detailsPanel.style.display = 'none';
    }
  });
}

// Full redemption
if (btnRedeem) {
  btnRedeem.addEventListener('click', () => {
    const loanNo = loanSelect.value;
    const loan = appState.loans.find(l => l.loanNo === loanNo);
    if (!loan) return;
    
    const total = loan.principalOutstanding + loan.accruedInterest + loan.charges;
    if (confirm(`Repay total dues of ₹${total.toLocaleString('en-IN')} in full and release pledged gold packet?`)) {
      
      // Update state
      loan.status = 'Settled';
      loan.settledDate = new Date().toISOString().split('T')[0];
      loan.settlementAction = 'Borrower Redemption';
      loan.settlementOutcome = 0;
      loan.custodyLocation = 'Delivered to Customer';
      loan.movementStatus = 'Handed Over';
      
      addAuditLog(`Borrower Redemption: Dues of ₹${total.toLocaleString('en-IN')} paid in full. Gold packet ${loan.packetId} released to borrower ${loan.customerName}.`, 'success');
      
      // Seed accounting entries for full repayment
      appState.accountingLedger.unshift(
        { classification: "Borrower Payment", code: "CASH-101", title: "Cash/Bank Account", debit: total, credit: 0 },
        { classification: "Borrower Payment", code: "LN-PR-201", title: "Loan Principal Outstanding", debit: 0, credit: loan.principalOutstanding },
        { classification: "Borrower Payment", code: "LN-INT-301", title: "Accrued Interest Income", debit: 0, credit: loan.accruedInterest },
        { classification: "Borrower Payment", code: "LN-CHG-401", title: "Auction & Postage Charges Account", debit: 0, credit: loan.charges }
      );
      
      saveState();
      alert(`Loan closed and gold packet ${loan.packetId} marked as released!`);
      renderBorrowerDesk();
    }
  });
}

// LTV Shortfall Top-up
if (btnTopup) {
  btnTopup.addEventListener('click', () => {
    const loanNo = loanSelect.value;
    const loan = appState.loans.find(l => l.loanNo === loanNo);
    if (!loan) return;
    
    // Calculate LTV target gap
    const ltv = getLTV(loan);
    const critical = appState.policy.ltvCritical;
    
    if (ltv < critical) {
      alert("This account has a healthy LTV. No top-up shortfall required.");
      return;
    }
    
    // Suggest top-up of ₹50,000
    const topupAmount = 50000;
    if (confirm(`Process payment of ₹${topupAmount.toLocaleString('en-IN')} to pay LTV shortfall and regularize account?`)) {
      
      // Deduct from principal
      loan.principalOutstanding -= topupAmount;
      
      // Re-evaluate
      const newLtv = getLTV(loan);
      
      addAuditLog(`Borrower paid LTV top-up of ₹${topupAmount.toLocaleString('en-IN')}. Principal outstanding reduced to ₹${loan.principalOutstanding.toLocaleString('en-IN')}. LTV reduced from ${ltv}% to ${newLtv}%.`, 'success');
      
      if (newLtv < critical) {
        loan.status = 'Active'; // Healthy again
        loan.exclusionReason = '';
        loan.triggerText = '';
        addAuditLog(`Account ${loanNo} returned to healthy Active status. Removed from auction candidate list.`, 'success');
      }
      
      // Ledger entry
      appState.accountingLedger.unshift(
        { classification: "LTV Top-up", code: "CASH-101", title: "Cash/Bank Account", debit: topupAmount, credit: 0 },
        { classification: "LTV Top-up", code: "LN-PR-201", title: "Loan Principal Outstanding", debit: 0, credit: topupAmount }
      );
      
      saveState();
      alert(`Top-up of ₹${topupAmount.toLocaleString('en-IN')} processed. Recalculated LTV: ${newLtv}%`);
      renderBorrowerDesk();
    }
  });
}

// Dispute/Grievance Deferral Submission
if (btnGrievance) {
  btnGrievance.addEventListener('click', () => {
    const loanNo = loanSelect.value;
    const loan = appState.loans.find(l => l.loanNo === loanNo);
    if (!loan) return;
    
    const text = grievanceText.value.trim();
    if (!text) {
      alert("Please enter details of the dispute grievance.");
      return;
    }
    
    // Add to approvalcases
    const caseId = `APP-DISP-${Math.floor(1000 + Math.random() * 9000)}`;
    appState.approvalCases.push({
      id: caseId,
      type: "Grievance Hold Request",
      targetRef: loan.loanNo,
      details: `Borrower filed dispute: "${text}"`,
      requestedBy: "Grievance Redressal Officer",
      status: "Pending",
      timestamp: new Date().toISOString()
    });
    
    loan.status = 'Excluded';
    loan.exclusionReason = `Dispute Hold: Pending Grievance review (${caseId})`;
    
    addAuditLog(`Formal dispute filed for loan ${loanNo}: "${text}". Hold applied, routed to Approval Desk (Ref: ${caseId}).`, 'warning');
    saveState();
    
    grievanceText.value = '';
    alert(`Dispute grievance successfully registered! Reference: ${caseId}. Account is placed on Excluded hold.`);
    renderBorrowerDesk();
  });
}

// Register
registerRenderer('borrower-desk', renderBorrowerDesk);
