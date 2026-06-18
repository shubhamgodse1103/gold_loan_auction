import { appState, saveState, addAuditLog, registerRenderer } from '../app.js';

const auctioneerBody = document.getElementById('auctioneer-master-body');
const custodyBody = document.getElementById('custody-tracker-body');

export function renderCustodyAuctioneers() {
  renderAuctioneersTable();
  renderCustodyTable();
}

function renderAuctioneersTable() {
  if (!auctioneerBody) return;
  
  auctioneerBody.innerHTML = '';
  
  appState.auctioneers.forEach(auc => {
    const isExpired = new Date(auc.agreementValidity).getTime() < new Date('2026-06-18').getTime();
    
    let validityBadge = '';
    if (auc.status === 'Debarred') {
      validityBadge = `<span class="badge badge-rose">Debarred / Blacklisted</span>`;
    } else if (isExpired) {
      validityBadge = `<span class="badge badge-amber" title="Agreement expired on ${auc.agreementValidity}">Agreement Expired</span>`;
    } else {
      validityBadge = `<span class="badge badge-emerald">Valid until ${auc.agreementValidity}</span>`;
    }
    
    let actionBtn = '';
    if (auc.status === 'Active') {
      actionBtn = `<button class="btn btn-secondary btn-sm btn-danger" onclick="debarAuctioneer('${auc.id}')">Debar</button>`;
    } else {
      actionBtn = `<span style="font-size:0.75rem; color:var(--text-muted);">No Action</span>`;
    }
    
    auctioneerBody.innerHTML += `
      <tr>
        <td><strong style="color:var(--color-gold-text);">${auc.id}</strong></td>
        <td><strong>${auc.name}</strong><br><span style="font-size:0.75rem; color:var(--text-secondary);">Rep: ${auc.representative}</span></td>
        <td>${auc.boardApprovalRef}<br><span style="font-size:0.75rem; color:var(--text-secondary);">Approved on ${auc.empanelmentDate}</span></td>
        <td>${validityBadge}</td>
        <td><strong>${auc.commissionRate}%</strong></td>
        <td>${auc.activeRegion}</td>
        <td>
          <div style="display:flex; gap:8px; align-items:center;">
            ${actionBtn}
          </div>
        </td>
      </tr>
    `;
  });
}

function renderCustodyTable() {
  if (!custodyBody) return;
  
  custodyBody.innerHTML = '';
  
  appState.loans.forEach(loan => {
    let custodyLabel = '';
    switch (loan.custodyLocation) {
      case 'Branch Vault':
        custodyLabel = `<span class="badge badge-blue">Branch Vault</span>`;
        break;
      case 'Transit':
        custodyLabel = `<span class="badge badge-amber">Secured Transit</span>`;
        break;
      case 'Auction Centre Vault':
        custodyLabel = `<span class="badge badge-gold">Auction Centre Vault</span>`;
        break;
      case 'Delivered to Customer':
        custodyLabel = `<span class="badge badge-emerald">Delivered / Redeemed</span>`;
        break;
      default:
        custodyLabel = `<span class="badge badge-rose">Unknown Location</span>`;
    }

    let actionBtn = '';
    if (loan.movementStatus === 'Branch Vault') {
      actionBtn = `<button class="btn btn-primary btn-sm" onclick="dispatchPacket('${loan.loanNo}')">Approve Transit Dispatch</button>`;
    } else if (loan.movementStatus === 'In Transit') {
      actionBtn = `<button class="btn btn-secondary btn-sm btn-success" onclick="receivePacket('${loan.loanNo}')">Verify Centre Vault Receipt</button>`;
    } else if (loan.movementStatus === 'Received in Centre') {
      actionBtn = `<span style="font-size:0.8rem; color:var(--text-muted); font-weight:600;">Safe Vault Storage</span>`;
    } else {
      actionBtn = `<span style="font-size:0.8rem; color:var(--text-muted);">Released</span>`;
    }

    custodyBody.innerHTML += `
      <tr>
        <td><strong style="color:var(--color-gold-text);">${loan.packetId}</strong></td>
        <td><strong>${loan.loanNo}</strong><br><span style="font-size:0.75rem; color:var(--text-secondary);">${loan.customerName}</span></td>
        <td>Gross: ${loan.goldGrossWeight}g<br>Net: ${loan.goldNetWeight}g</td>
        <td>${custodyLabel}</td>
        <td><span style="font-size:0.85rem; font-weight:600; color:var(--text-secondary);">${loan.movementStatus}</span></td>
        <td>${actionBtn}</td>
      </tr>
    `;
  });
}

window.debarAuctioneer = function(id) {
  const auc = appState.auctioneers.find(a => a.id === id);
  if (auc) {
    auc.status = 'Debarred';
    addAuditLog(`Board-Approved Auctioneer Debarment: Empanelled auctioneer ${auc.name} (${auc.id}) blacklisted/debarred by Compliance.`, 'danger');
    saveState();
    renderCustodyAuctioneers();
    alert(`Auctioneer ${auc.name} has been debarred! They can no longer be assigned to new auction events.`);
  }
};

window.dispatchPacket = function(loanNo) {
  const loan = appState.loans.find(l => l.loanNo === loanNo);
  if (loan) {
    loan.custodyLocation = 'Transit';
    loan.movementStatus = 'In Transit';
    addAuditLog(`Gold Custody movement initiated: Packet ${loan.packetId} checked out of Branch Vault. Under secured security escort to Auction Centre.`, 'warning');
    saveState();
    renderCustodyAuctioneers();
    alert(`Gold packet ${loan.packetId} dispatched to Transit!`);
  }
};

window.receivePacket = function(loanNo) {
  const loan = appState.loans.find(l => l.loanNo === loanNo);
  if (loan) {
    loan.custodyLocation = 'Auction Centre Vault';
    loan.movementStatus = 'Received in Centre';
    addAuditLog(`Gold Custody receipt confirmed: Packet ${loan.packetId} received and verified by Auction Centre Vault Manager. Safe custody log updated.`, 'success');
    saveState();
    renderCustodyAuctioneers();
    alert(`Gold packet ${loan.packetId} safely logged into Auction Centre Vault!`);
  }
};

// Register
registerRenderer('custody-auctioneers', renderCustodyAuctioneers);
