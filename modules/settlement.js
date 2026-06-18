import { appState, saveState, addAuditLog, registerRenderer } from '../app.js';

const tableBody = document.getElementById('settlement-table-body');
const breakdownPanel = document.getElementById('settlement-breakdown-panel');
const closeBtn = document.getElementById('btn-close-settlement-breakdown');

const breakPrincipal = document.getElementById('break-principal');
const breakInterest = document.getElementById('break-interest');
const breakCharges = document.getElementById('break-charges');
const breakDelayInterestRow = document.getElementById('break-delay-interest-row');
const breakDelayInterest = document.getElementById('break-delay-interest');
const breakLiabilities = document.getElementById('break-liabilities');
const breakProceeds = document.getElementById('break-proceeds');
const breakOutcome = document.getElementById('break-outcome');

const actionSelect = document.getElementById('settlement-action-select');
const setoffGroup = document.getElementById('setoff-account-group');
const setoffLoanSelect = document.getElementById('setoff-loan-no');
const btnPostSettlement = document.getElementById('btn-execute-settlement-post');
const ledgerRowsBody = document.getElementById('settlement-ledger-rows');

let activeSettlementLoanNo = "";

export function renderSettlement() {
  if (!tableBody) return;
  
  tableBody.innerHTML = '';
  
  const settledLoans = appState.loans.filter(l => ['H1 Declared', 'Settled'].includes(l.status));
  
  if (settledLoans.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">No allocated lots awaiting payment settlement</td></tr>`;
    return;
  }
  
  settledLoans.forEach(loan => {
    const totalDues = loan.principalOutstanding + loan.accruedInterest + loan.charges;
    const balance = loan.winningBid - totalDues;
    
    let statusBadge = '';
    let actionBtn = '';
    
    if (loan.status === 'H1 Declared') {
      statusBadge = `<span class="badge badge-amber">Awaiting Proceeds</span>`;
      actionBtn = `<button class="btn btn-primary btn-sm" onclick="openSettlementPanel('${loan.loanNo}')">Reconcile Dues</button>`;
    } else {
      statusBadge = `
        <span class="badge badge-emerald">Settled & Closed</span><br>
        <span style="font-size:0.75rem; color:var(--text-muted);">${loan.settledDate}</span>
      `;
      actionBtn = `<button class="btn btn-secondary btn-sm" onclick="openSettlementPanel('${loan.loanNo}')">View Entries</button>`;
    }
    
    tableBody.innerHTML += `
      <tr>
        <td>
          <strong style="color: var(--color-gold-text);">${loan.loanNo}</strong><br>
          <span style="font-size:0.8rem; color:var(--text-secondary);">${loan.customerName}</span>
        </td>
        <td><strong>₹${loan.winningBid.toLocaleString('en-IN')}</strong></td>
        <td>₹${loan.charges.toLocaleString('en-IN')}</td>
        <td>₹${totalDues.toLocaleString('en-IN')}</td>
        <td>
          <strong style="color: ${balance >= 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)'};">
            ${balance >= 0 ? '+' : ''}₹${balance.toLocaleString('en-IN')}
          </strong>
          <div style="font-size:0.75rem; color: var(--text-muted);">${balance >= 0 ? 'Surplus' : 'Deficit / Shortfall'}</div>
        </td>
        <td>${statusBadge}</td>
        <td>${actionBtn}</td>
      </tr>
    `;
  });
}

window.openSettlementPanel = function(loanNo) {
  activeSettlementLoanNo = loanNo;
  const loan = appState.loans.find(l => l.loanNo === loanNo);
  if (!loan) return;
  
  let principal = loan.principalOutstanding;
  let interest = loan.accruedInterest;
  let charges = loan.charges;
  let proceeds = loan.winningBid;
  
  let totalDues = principal + interest + charges;
  let rawBalance = proceeds - totalDues;
  
  // Calculate 7% delay interest penalty (Rule 12)
  let delayInterestPenalty = 0;
  if (rawBalance > 0 && loan.noticeDate) {
    const noticeTime = new Date(loan.noticeDate).getTime();
    const settleTime = loan.settledDate ? new Date(loan.settledDate).getTime() : new Date('2026-06-18').getTime();
    const diffDays = Math.floor((settleTime - noticeTime) / (1000 * 60 * 60 * 24));
    
    if (diffDays > 15) {
      // 7% p.a. interest on surplus for the delayed duration exceeding 15 days
      const activePenaltyDays = diffDays - 15;
      delayInterestPenalty = Math.round(rawBalance * 0.07 * (activePenaltyDays / 365));
    }
  }

  // Update breakdown
  breakPrincipal.textContent = `₹${principal.toLocaleString('en-IN')}`;
  breakInterest.textContent = `₹${interest.toLocaleString('en-IN')}`;
  breakCharges.textContent = `₹${charges.toLocaleString('en-IN')}`;
  breakProceeds.textContent = `₹${proceeds.toLocaleString('en-IN')}`;
  
  if (delayInterestPenalty > 0) {
    breakDelayInterestRow.style.display = 'table-row';
    breakDelayInterest.textContent = `₹${delayInterestPenalty.toLocaleString('en-IN')}`;
    totalDues += delayInterestPenalty; // Add penalty as liability for company
  } else {
    breakDelayInterestRow.style.display = 'none';
  }
  
  breakLiabilities.textContent = `₹${totalDues.toLocaleString('en-IN')}`;
  
  const finalOutcome = proceeds - totalDues;
  breakOutcome.textContent = `${finalOutcome >= 0 ? '+' : ''}₹${finalOutcome.toLocaleString('en-IN')}`;
  breakOutcome.style.color = finalOutcome >= 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)';
  
  // Dynamic double entry ledger simulation rows
  renderDoubleEntryLedgerRows(loan, totalDues, finalOutcome, delayInterestPenalty);
  
  // Configure action selectors
  actionSelect.innerHTML = '';
  if (loan.status === 'Settled') {
    actionSelect.innerHTML = `<option value="">Completed: ${loan.settlementAction}</option>`;
    actionSelect.disabled = true;
    setoffGroup.style.display = 'none';
    btnPostSettlement.disabled = true;
  } else {
    actionSelect.disabled = false;
    btnPostSettlement.disabled = false;
    
    if (finalOutcome >= 0) {
      actionSelect.innerHTML = `
        <option value="NEFT Refund">NEFT Direct Payout (Borrower Account)</option>
        <option value="Cheque Refund">DD / Cheque Dispatch</option>
        <option value="Escrow Hold">Transfer to Escrow Vault Account</option>
        <option value="Set-off">Set-off against other outstanding Gold Loans</option>
      `;
    } else {
      actionSelect.innerHTML = `
        <option value="Recovery Action">Refer to Recovery Cell (Civil Demand)</option>
        <option value="Loss Write-off">Lender Principal Loss Write-off</option>
      `;
    }
  }
  
  evaluateSetoffTargets(loan.customerId, loan.loanNo);
  breakdownPanel.style.display = 'block';
  breakdownPanel.scrollIntoView({ behavior: 'smooth' });
};

function renderDoubleEntryLedgerRows(loan, totalDues, finalOutcome, delayInterest) {
  if (!ledgerRowsBody) return;
  ledgerRowsBody.innerHTML = '';
  
  const proceeds = loan.winningBid;
  const principal = loan.principalOutstanding;
  const interest = loan.accruedInterest;
  const charges = loan.charges;
  
  // Event: Receipt of auction proceeds
  ledgerRowsBody.innerHTML += `
    <tr>
      <td><code>1010-CASH</code> - Cash/Bank Clearing Account</td>
      <td class="credit-val">₹${proceeds.toLocaleString('en-IN')}</td>
      <td>-</td>
      <td>Auction Proceeds Realization</td>
    </tr>
    <tr>
      <td><code>2020-PRNC</code> - Gold Loan Principal Asset</td>
      <td>-</td>
      <td class="debit-val">₹${principal.toLocaleString('en-IN')}</td>
      <td>Principal Outstanding Clear</td>
    </tr>
    <tr>
      <td><code>3030-INTR</code> - Accrued Interest Income Account</td>
      <td>-</td>
      <td class="debit-val">₹${interest.toLocaleString('en-IN')}</td>
      <td>Accrued Interest Clear</td>
    </tr>
    <tr>
      <td><code>4040-CHRG</code> - Postage & Auction Charges Account</td>
      <td>-</td>
      <td class="debit-val">₹${charges.toLocaleString('en-IN')}</td>
      <td>Auction Charges Recovered</td>
    </tr>
  `;
  
  if (delayInterest > 0) {
    ledgerRowsBody.innerHTML += `
      <tr>
        <td><code>5050-PENL</code> - Delay Surplus Penalty Expense</td>
        <td class="credit-val">₹${delayInterest.toLocaleString('en-IN')}</td>
        <td>-</td>
        <td>7% delay penalty interest charge</td>
      </tr>
    `;
  }
  
  if (finalOutcome >= 0) {
    ledgerRowsBody.innerHTML += `
      <tr>
        <td><code>6060-SURP</code> - Surplus Refund Payable to Customer</td>
        <td>-</td>
        <td class="debit-val">₹${finalOutcome.toLocaleString('en-IN')}</td>
        <td>Net Surplus Payout creation</td>
      </tr>
    `;
  } else {
    ledgerRowsBody.innerHTML += `
      <tr>
        <td><code>7070-SHRT</code> - Shortfall Receivable Asset</td>
        <td class="credit-val">₹${Math.abs(finalOutcome).toLocaleString('en-IN')}</td>
        <td>-</td>
        <td>Write-off / Recovery demand booking</td>
      </tr>
    `;
  }
}

function evaluateSetoffTargets(customerId, activeLoanNo) {
  setoffLoanSelect.innerHTML = '';
  const otherLoans = appState.loans.filter(l => l.customerId === customerId && l.loanNo !== activeLoanNo && l.status === 'Active');
  
  if (otherLoans.length > 0) {
    otherLoans.forEach(l => {
      setoffLoanSelect.innerHTML += `<option value="${l.loanNo}">${l.loanNo} (Outstanding: ₹${l.principalOutstanding.toLocaleString('en-IN')})</option>`;
    });
    
    if (actionSelect.value === 'Set-off' && activeSettlementLoanNo && appState.loans.find(l => l.loanNo === activeSettlementLoanNo).status !== 'Settled') {
      setoffGroup.style.display = 'block';
    } else {
      setoffGroup.style.display = 'none';
    }
  } else {
    setoffLoanSelect.innerHTML = `<option value="">No other active accounts found</option>`;
    setoffGroup.style.display = 'none';
  }
}

if (actionSelect) {
  actionSelect.addEventListener('change', () => {
    const loan = appState.loans.find(l => l.loanNo === activeSettlementLoanNo);
    if (!loan) return;
    
    if (actionSelect.value === 'Set-off' && loan.status !== 'Settled') {
      setoffGroup.style.display = 'block';
    } else {
      setoffGroup.style.display = 'none';
    }
  });
}

if (closeBtn) {
  closeBtn.addEventListener('click', () => {
    breakdownPanel.style.display = 'none';
  });
}

if (btnPostSettlement) {
  btnPostSettlement.addEventListener('click', () => {
    const loanNo = activeSettlementLoanNo;
    const loan = appState.loans.find(l => l.loanNo === loanNo);
    if (!loan) return;
    
    const action = actionSelect.value;
    const principal = loan.principalOutstanding;
    const interest = loan.accruedInterest;
    const charges = loan.charges;
    const proceeds = loan.winningBid;
    
    let totalDues = principal + interest + charges;
    let rawBalance = proceeds - totalDues;
    
    let delayInterestPenalty = 0;
    if (rawBalance > 0 && loan.noticeDate) {
      const noticeTime = new Date(loan.noticeDate).getTime();
      const settleTime = new Date().getTime(); // current time
      const diffDays = Math.floor((settleTime - noticeTime) / (1000 * 60 * 60 * 24));
      
      if (diffDays > 15) {
        const activePenaltyDays = diffDays - 15;
        delayInterestPenalty = Math.round(rawBalance * 0.07 * (activePenaltyDays / 365));
        totalDues += delayInterestPenalty;
      }
    }
    
    const finalOutcome = proceeds - totalDues;
    
    // Save to loan
    loan.status = 'Settled';
    loan.settledDate = new Date().toISOString().split('T')[0];
    loan.settlementAction = action;
    loan.settlementOutcome = finalOutcome;
    loan.custodyLocation = 'Delivered to Customer';
    loan.movementStatus = 'Handed Over';
    
    let auditDesc = "";
    
    if (finalOutcome >= 0) {
      if (action === 'Set-off') {
        const targetLoanNo = setoffLoanSelect.value;
        if (!targetLoanNo) {
          alert("Please select a target active account to post set-off adjustment.");
          return;
        }
        
        const targetLoan = appState.loans.find(l => l.loanNo === targetLoanNo);
        const adjustAmount = Math.min(finalOutcome, targetLoan.principalOutstanding);
        targetLoan.principalOutstanding -= adjustAmount;
        
        auditDesc = `Surplus Set-off: Realized ₹${proceeds.toLocaleString('en-IN')} for lot ${loanNo}. Surplus of ₹${finalOutcome.toLocaleString('en-IN')} (less delay penalty interest of ₹${delayInterestPenalty}) applied: ₹${adjustAmount.toLocaleString('en-IN')} transferred to close dues on active loan ${targetLoanNo}.`;
      } else {
        auditDesc = `Surplus Payout: Realized ₹${proceeds.toLocaleString('en-IN')} for lot ${loanNo}. Surplus of ₹${finalOutcome.toLocaleString('en-IN')} (including delay penalty of ₹${delayInterestPenalty}) processed via: ${action}.`;
      }
    } else {
      auditDesc = `Deficit Shortfall: Realized ₹${proceeds.toLocaleString('en-IN')} for lot ${loanNo}. Shortfall of ₹${Math.abs(finalOutcome).toLocaleString('en-IN')} processed via: ${action}.`;
    }
    
    // Write double entry ledger transactions to state store for auditing
    appState.accountingLedger.unshift(
      { classification: `Auction Settlement - ${loanNo}`, code: "1010-CASH", title: "Cash/Bank Clearing Account", debit: proceeds, credit: 0 },
      { classification: `Auction Settlement - ${loanNo}`, code: "2020-PRNC", title: "Gold Loan Principal Asset", debit: 0, credit: principal },
      { classification: `Auction Settlement - ${loanNo}`, code: "3030-INTR", title: "Accrued Interest Income", debit: 0, credit: interest },
      { classification: `Auction Settlement - ${loanNo}`, code: "4040-CHRG", title: "Postage & Auction Charges", debit: 0, credit: charges }
    );
    
    if (delayInterestPenalty > 0) {
      appState.accountingLedger.unshift(
        { classification: `Auction Settlement - ${loanNo}`, code: "5050-PENL", title: "Delay Surplus Penalty Expense", debit: delayInterestPenalty, credit: 0 }
      );
    }
    
    if (finalOutcome >= 0) {
      appState.accountingLedger.unshift(
        { classification: `Auction Settlement - ${loanNo}`, code: "6060-SURP", title: "Surplus Refund Payable", debit: 0, credit: finalOutcome }
      );
    } else {
      appState.accountingLedger.unshift(
        { classification: `Auction Settlement - ${loanNo}`, code: "7070-SHRT", title: "Shortfall Receivable Asset", debit: Math.abs(finalOutcome), credit: 0 }
      );
    }
    
    addAuditLog(auditDesc, 'success');
    saveState();
    
    breakdownPanel.style.display = 'none';
    renderSettlement();
    alert(`Settlement adjusted and ledger entries successfully posted for ${loanNo}!`);
  });
}

// Register
registerRenderer('settlement', renderSettlement);
