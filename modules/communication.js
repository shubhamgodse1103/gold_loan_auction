import { appState, saveState, addAuditLog, registerRenderer } from '../app.js';
import { getLTV } from './eligibility.js';

const tableBody = document.getElementById('notices-table-body');
const docView = document.getElementById('notice-document-view');
const printBtn = document.getElementById('btn-print-notice');

let activeNoticeLoanNo = "";

export function renderNotices() {
  if (!tableBody) return;
  
  tableBody.innerHTML = '';
  
  const noticeLoans = appState.loans.filter(l => ['Eligible', 'Noticed', 'Valued', 'Bidding', 'H1 Declared', 'Settled'].includes(l.status));
  
  if (noticeLoans.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">No accounts in communication queue</td></tr>`;
    docView.innerHTML = `<em>Select a notice to view template output</em>`;
    activeNoticeLoanNo = "";
    return;
  }
  
  noticeLoans.forEach(loan => {
    let methodHtml = `<span style="font-size: 0.8rem; color: var(--text-secondary);">Registered Post AD</span>`;
    let deemedDate = loan.noticeDate ? addDays(loan.noticeDate, appState.policy.noticePeriod) : '-';
    let adStatusHtml = '';
    let actionBtn = '';
    
    if (loan.status === 'Eligible') {
      adStatusHtml = `<span class="badge badge-amber">Draft Pending Dispatch</span>`;
      actionBtn = `<button class="btn btn-primary btn-sm" onclick="selectAndGenerateNotice('${loan.loanNo}')">Load Draft</button>`;
    } else {
      // Noticed or above
      if (loan.noticeReceiptStatus === 'Delivered') {
        adStatusHtml = `<span class="badge badge-emerald">Delivered (ACK Verified)</span><br><span style="font-size:0.75rem; color: var(--text-muted);">Track: ${loan.trackingNo}</span>`;
        actionBtn = `<button class="btn btn-secondary btn-sm" onclick="selectAndGenerateNotice('${loan.loanNo}')">View Copy</button>`;
      } else {
        adStatusHtml = `<span class="badge badge-blue">Dispatched (Transit)</span><br><span style="font-size:0.75rem; color: var(--text-muted);">Track: ${loan.trackingNo}</span>`;
        actionBtn = `
          <button class="btn btn-primary btn-sm btn-success" onclick="markNoticeDelivered('${loan.loanNo}')">Mark Delivered</button>
          <button class="btn btn-secondary btn-sm" onclick="selectAndGenerateNotice('${loan.loanNo}')">View Copy</button>
        `;
      }
    }
    
    // Highlight if selected
    const isSelected = activeNoticeLoanNo === loan.loanNo ? 'style="background-color: rgba(212,175,55,0.06);"' : '';
    
    tableBody.innerHTML += `
      <tr ${isSelected}>
        <td>
          <strong style="color: var(--color-gold-text);">${loan.loanNo}</strong>
        </td>
        <td>
          <strong>${loan.customerName}</strong><br>
          <span style="font-size:0.8rem; color: var(--text-secondary);">${loan.mobile}</span>
        </td>
        <td>${methodHtml}</td>
        <td><span style="font-weight:600;">${deemedDate}</span></td>
        <td>${adStatusHtml}</td>
        <td>${actionBtn}</td>
      </tr>
    `;
  });
  
  if (activeNoticeLoanNo) {
    updateNoticeDocumentView(activeNoticeLoanNo);
  }
}

// Generate the specific notice content
function updateNoticeDocumentView(loanNo) {
  const loan = appState.loans.find(l => l.loanNo === loanNo);
  if (!loan) return;
  
  const totalDues = loan.principalOutstanding + loan.accruedInterest + loan.charges;
  const reserveBaseText = appState.policy.reservePriceFormula === '85avg30' ? '85% of 30-day average price' : '90% of spot commodity price';
  const noticeDays = appState.policy.noticePeriod;
  
  let noticeTypeHeader = "FINAL NOTICE BEFORE AUCTION OF COLLATERAL";
  let specificNoticeText = "";
  
  // Custom templates based on trigger category
  if (loan.purityStatus === 'Spurious') {
    noticeTypeHeader = "DEMAND NOTICE - INFERIOR PURITY / COLLATERAL DEFECT";
    specificNoticeText = `
Upon dynamic audit re-appraisal of packet ID pledged under this loan, it has been certified by our empanelled appraiser that the purity of the pledged gold is ${loan.verificationPurity} Karats, which is materially lower than the declared purity of ${loan.goldPurity} Karats.
    
As a result of this collateral depletion, we request you to:
1. Deposit a margin/top-up sum to cover the risk difference, OR
2. Settle the loan in full and redeem the pledged collateral.
    
Failure to resolve this within ${noticeDays} days from date of notice will lead to re-assay/melting and public auction of your gold ornaments.`;
  } else if (getLTV(loan) >= appState.policy.ltvCritical) {
    noticeTypeHeader = "CRITICAL LTV BREACH - IMMEDIATE TOP-UP DEMAND";
    specificNoticeText = `
We write to inform you that due to subsequent decline in spot gold rates, the Loan-to-Value (LTV) ratio on your pledge has breached the critical threshold of ${appState.policy.ltvCritical}%, currently standing at ${getLTV(loan)}%.
    
You are hereby requested to deposit an immediate top-up/replenishment payment to lower the LTV below the required margin, or risk early auction to prevent security depletion.`;
  } else {
    specificNoticeText = `
This is to notify you that the gold loan facility sanctioned to you has remained unpaid beyond its maturity date of ${loan.maturityDate}. Despite repeated reminders, you have failed to clear the overdue interest and principal.
    
Consequently, notice is hereby given that the pledged gold ornaments (Net weight: ${loan.goldNetWeight}g) will be sold via public auction to recover the outstanding dues.`;
  }

  docView.innerHTML = `
    <div style="padding: 10px; border-bottom: 2px solid var(--border-color); text-align: center; margin-bottom: 20px;">
      <h3 style="color: var(--color-gold-text); font-family: 'Playfair Display', serif; font-size: 1.15rem;">${noticeTypeHeader}</h3>
      <span style="font-size:0.75rem; color: var(--text-muted);">Ref: GLAMS/COMM/2026/${loan.loanNo}</span>
    </div>
    <div style="display: flex; justify-content: space-between; font-size: 0.8rem; margin-bottom: 20px;">
      <div>
        <strong>TO:</strong><br>
        ${loan.customerName}<br>
        ${loan.address}<br>
        Contact: ${loan.mobile}
      </div>
      <div style="text-align: right;">
        <strong>DATE OF DISPATCH:</strong><br>
        ${loan.noticeDate || 'DRAFT PENDING'}<br>
        <strong>TRACKING NO:</strong><br>
        ${loan.trackingNo || 'NOT ASSIGNED'}
      </div>
    </div>
    
    <p style="margin-bottom: 16px;">Dear Client,</p>
    
    <p style="margin-bottom: 16px; text-align: justify;">
      ${specificNoticeText}
    </p>
    
    <table style="width: 100%; border: 1px solid var(--border-color); margin-bottom: 20px; font-size: 0.8rem;">
      <tr style="background: rgba(255,255,255,0.02);">
        <th style="padding: 8px; border-bottom: 1px solid var(--border-color);">Liability Breakup</th>
        <th style="padding: 8px; border-bottom: 1px solid var(--border-color); text-align: right;">Amount (INR)</th>
      </tr>
      <tr>
        <td style="padding: 8px;">Principal Outstanding</td>
        <td style="padding: 8px; text-align: right;">₹${loan.principalOutstanding.toLocaleString('en-IN')}</td>
      </tr>
      <tr>
        <td style="padding: 8px;">Accrued Interest</td>
        <td style="padding: 8px; text-align: right;">₹${loan.accruedInterest.toLocaleString('en-IN')}</td>
      </tr>
      <tr>
        <td style="padding: 8px;">Auction & Postage charges</td>
        <td style="padding: 8px; text-align: right;">₹${loan.charges.toLocaleString('en-IN')}</td>
      </tr>
      <tr style="font-weight: 700; border-top: 1px solid var(--border-color);">
        <td style="padding: 8px;">Total Outstanding Dues</td>
        <td style="padding: 8px; text-align: right; color: var(--accent-rose);">₹${totalDues.toLocaleString('en-IN')}</td>
      </tr>
    </table>
    
    <p style="margin-bottom: 16px; text-align: justify;">
      You are hereby given a final opportunity of <strong>${noticeDays} Days</strong> from the date of dispatch to clear the total dues. The auction is provisionally scheduled for <strong>${loan.noticeDate ? addDays(loan.noticeDate, noticeDays) : '[Deemed Auction Date]'}</strong> at our branch/designated auction center.
    </p>
    
    <p style="margin-bottom: 16px; text-align: justify;">
      The reserve price of the gold will be calculated based on <strong>${reserveBaseText}</strong> as approved under the policy configuration. You have the right to redeem the gold anytime prior to the final hammer fall by clearing all dues in full.
    </p>
    
    <div style="margin-top: 40px; display: flex; justify-content: space-between; font-size: 0.8rem;">
      <div>
        <span>Authorized Signature</span><br>
        <strong>Compliance & Recovery Officer</strong>
      </div>
      <div>
        <span>Lender Institution</span><br>
        <strong>Gold Finance Division</strong>
      </div>
    </div>
  `;
}

// Helpers
function addDays(dateStr, days) {
  const date = new Date(dateStr);
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

window.selectAndGenerateNotice = function(loanNo) {
  activeNoticeLoanNo = loanNo;
  renderNotices();
};

window.markNoticeDelivered = function(loanNo) {
  const loan = appState.loans.find(l => l.loanNo === loanNo);
  if (loan) {
    loan.noticeReceiptStatus = 'Delivered';
    addAuditLog(`Postal AD Card returned for loan ${loanNo}. Delivery status confirmed: ACK RECEIVED.`, 'success');
    saveState();
    renderNotices();
  }
};

// Dispatch Draft Notice Action
if (printBtn) {
  printBtn.addEventListener('click', () => {
    if (!activeNoticeLoanNo) {
      alert("Please select a draft notice from the queue first.");
      return;
    }
    
    const loan = appState.loans.find(l => l.loanNo === activeNoticeLoanNo);
    if (loan && loan.status === 'Eligible') {
      loan.status = 'Noticed';
      loan.noticeDate = new Date().toISOString().split('T')[0];
      loan.trackingNo = `RP-${Math.floor(10000000 + Math.random() * 90000000)}-IN`;
      loan.noticeReceiptStatus = 'Dispatched';
      
      addAuditLog(`Registered Post AD dispatched for loan ${loan.loanNo} (Tracking: ${loan.trackingNo}). Deemed period starts.`, 'success');
      saveState();
      renderNotices();
      alert(`Notice successfully dispatched to ${loan.customerName}! Tracking Number: ${loan.trackingNo}`);
    } else {
      alert("This notice has already been dispatched.");
    }
  });
}

// Register
registerRenderer('notices', renderNotices);
