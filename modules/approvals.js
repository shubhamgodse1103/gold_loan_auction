import { appState, saveState, addAuditLog, registerRenderer } from '../app.js';

const approvalsBody = document.getElementById('approvals-table-body');

export function renderApprovalsDesk() {
  if (!approvalsBody) return;
  
  approvalsBody.innerHTML = '';
  
  const pendingCases = appState.approvalCases.filter(c => c.status === 'Pending');
  
  if (pendingCases.length === 0) {
    approvalsBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">No pending maker-checker cases to authorize</td></tr>`;
    return;
  }
  
  pendingCases.forEach(c => {
    approvalsBody.innerHTML += `
      <tr>
        <td><strong style="color:var(--color-gold-text);">${c.id}</strong></td>
        <td><span class="badge badge-gold">${c.type}</span></td>
        <td><strong>${c.targetRef}</strong></td>
        <td>${c.details}</td>
        <td>${c.requestedBy}<br><span style="font-size:0.75rem; color:var(--text-secondary);">${new Date(c.timestamp).toLocaleDateString()}</span></td>
        <td>
          <div style="display:flex; gap:8px;">
            <button class="btn btn-primary btn-sm btn-success" onclick="processCheckerDecision('${c.id}', 'Approved')">Approve</button>
            <button class="btn btn-secondary btn-sm btn-danger" onclick="processCheckerDecision('${c.id}', 'Rejected')">Reject</button>
          </div>
        </td>
      </tr>
    `;
  });
}

window.processCheckerDecision = function(caseId, decision) {
  const c = appState.approvalCases.find(item => item.id === caseId);
  if (!c) return;
  
  c.status = decision;
  const loan = appState.loans.find(l => l.loanNo === c.targetRef);
  
  if (decision === 'Approved') {
    addAuditLog(`Maker-Checker Approved: Case ${caseId} (${c.type}) authorized by Central Checker. Target: ${c.targetRef}`, 'success');
    
    // Resolve specific cases
    if (c.type === 'Grievance Hold Request' && loan) {
      loan.status = 'Excluded';
      loan.exclusionReason = `Checker Approved Deferral: Grievance ongoing.`;
    } else if (c.type === 'Early Auction Deviation' && loan) {
      loan.status = 'Eligible'; // Moves directly to notice queue overriding tenure
      addAuditLog(`Deviation Override: Early auction allowed for LTV breach lot ${loan.loanNo} bypassing tenure limits.`, 'warning');
    } else if (c.type === 'Reserve price override' && loan) {
      loan.reservePrice = c.proposedValue;
      loan.status = 'Valued';
    }
    
    alert(`Case ${caseId} successfully APPROVED!`);
  } else {
    addAuditLog(`Maker-Checker Rejected: Case ${caseId} (${c.type}) declined by Checker. Target: ${c.targetRef}`, 'danger');
    
    // Rollback changes
    if (c.type === 'Grievance Hold Request' && loan) {
      loan.status = 'Active';
      loan.exclusionReason = '';
    }
    
    alert(`Case ${caseId} has been REJECTED.`);
  }
  
  saveState();
  renderApprovalsDesk();
};

// Register
registerRenderer('approvals', renderApprovalsDesk);
