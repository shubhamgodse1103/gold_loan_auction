import { appState, saveState, addAuditLog, registerRenderer } from '../app.js';
import { restrictedBidders, empanelledAuctioneers } from '../data/mock_data.js';

// DOM Elements - Bidder Registry
const bidderForm = document.getElementById('bidder-onboard-form');
const bidderNameInput = document.getElementById('bidder-name');
const bidderPanInput = document.getElementById('bidder-pan');
const bidderKycTypeSelect = document.getElementById('bidder-kyc-type');
const bidderKycNoInput = document.getElementById('bidder-kyc-no');
const bidderEmdInput = document.getElementById('bidder-emd-amount');
const bidderPayModeSelect = document.getElementById('bidder-pay-mode');
const bidderTableBody = document.getElementById('registered-bidders-table');
const bidderCountBadge = document.getElementById('bidder-reg-count');

// DOM Elements - Bidder Inspection
const inspectLotSelect = document.getElementById('inspect-lot-select');
const inspectBidderSelect = document.getElementById('inspect-bidder-select');
const btnSaveInspection = document.getElementById('btn-save-inspection');

// DOM Elements - Bidding Room
const lotSelector = document.getElementById('bidding-lot-selector');
const modeSelector = document.getElementById('bidding-mode-selector');
const bidRoomDesc = document.getElementById('bid-room-desc');
const bidRoomDues = document.getElementById('bid-room-dues');
const bidRoomReserve = document.getElementById('bid-room-reserve');
const bidRoomAuctioneer = document.getElementById('bid-room-auctioneer');
const bidSelectorBidder = document.getElementById('bid-selector-bidder');
const bidAmountInput = document.getElementById('bid-amount-input');
const btnSubmitBid = document.getElementById('btn-submit-bid');
const btnTriggerCompetitors = document.getElementById('btn-trigger-competitors');
const bidsLedgerBox = document.getElementById('bids-ledger-box');
const sealedPanel = document.getElementById('sealed-bid-reveal-panel');
const btnRevealSealed = document.getElementById('btn-reveal-sealed-bids');
const btnTriggerCartel = document.getElementById('btn-trigger-cartel-fail');
const resultsPanel = document.getElementById('bidding-results-panel');
const resH1Name = document.getElementById('res-h1-name');
const resH1Bid = document.getElementById('res-h1-bid');
const resH1Delta = document.getElementById('res-h1-delta');
const btnConfirmWinner = document.getElementById('btn-confirm-winner');
const btnH1Default = document.getElementById('btn-h1-default');

// State flags for the current bidding session
let isSealedBidsRevealed = false;

// 1. BIDDER REGISTRATION LOGIC
export function renderBidderRegistry() {
  if (!bidderTableBody) return;
  
  bidderTableBody.innerHTML = '';
  bidderCountBadge.textContent = `${appState.bidders.length} Bidders`;
  
  if (appState.bidders.length === 0) {
    bidderTableBody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted);">No authorized bidders registered today</td></tr>`;
  } else {
    appState.bidders.forEach(b => {
      bidderTableBody.innerHTML += `
        <tr>
          <td><span class="badge badge-gold">${b.token}</span></td>
          <td><strong>${b.name}</strong><br><span style="font-size:0.75rem; color:var(--text-secondary);">PAN: ${b.pan}</span></td>
          <td><span class="badge badge-emerald">${b.kycType} Verified</span></td>
          <td>₹${b.emdAmount.toLocaleString('en-IN')} via ${b.paymentMode}</td>
        </tr>
      `;
    });
  }

  // Populate pre-bid inspection drop-downs
  if (inspectLotSelect) {
    inspectLotSelect.innerHTML = '<option value="">-- Select Lot --</option>';
    const biddingLots = appState.loans.filter(l => ['Valued', 'Bidding'].includes(l.status));
    biddingLots.forEach(l => {
      inspectLotSelect.innerHTML += `<option value="${l.loanNo}">${l.loanNo} (${l.customerName})</option>`;
    });
  }

  if (inspectBidderSelect) {
    inspectBidderSelect.innerHTML = '<option value="">-- Select Bidder --</option>';
    appState.bidders.forEach(b => {
      inspectBidderSelect.innerHTML += `<option value="${b.token}">${b.name} (${b.token})</option>`;
    });
  }
}

if (bidderForm) {
  bidderForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const name = bidderNameInput.value.trim();
    const pan = bidderPanInput.value.trim().toUpperCase();
    const kycType = bidderKycTypeSelect.value;
    const kycNo = bidderKycNoInput.value.trim();
    const emdAmount = parseInt(bidderEmdInput.value, 10);
    const paymentMode = bidderPayModeSelect.value;
    
    // Cross-screen against restricted lists (employees, vendors, etc.) (BR-18)
    const matchesRestricted = restrictedBidders.some(r => 
      r.name.toLowerCase() === name.toLowerCase() || 
      (r.pan && r.pan.toUpperCase() === pan)
    );
    
    if (matchesRestricted) {
      alert(`Access Blocked: ${name} is registered as a lender employee, service provider, or related party. Policy blocks related bidder entry.`);
      addAuditLog(`Bidder registration BLOCKED for ${name} (PAN: ${pan}) due to conflict of interest (Employee/Vendor match).`, 'danger');
      return;
    }
    
    // Generate Token
    const token = `TOK-${Math.floor(1000 + Math.random() * 9000)}`;
    const newBidder = { token, name, pan, kycType, kycNo, emdAmount, paymentMode };
    
    appState.bidders.push(newBidder);
    addAuditLog(`Bidder ${name} successfully registered. Token issued: ${token}. EMD collected: ₹${emdAmount.toLocaleString('en-IN')}.`, 'success');
    saveState();
    
    bidderForm.reset();
    renderBidderRegistry();
    alert(`Bidder onboarded successfully! Token Issued: ${token}`);
  });
}

// Pre-bid Inspection Acknowledgement (Federal Bank terms)
if (btnSaveInspection) {
  btnSaveInspection.addEventListener('click', () => {
    const loanNo = inspectLotSelect.value;
    const bidderToken = inspectBidderSelect.value;
    
    if (!loanNo || !bidderToken) {
      alert("Please select both a lot and a bidder.");
      return;
    }
    
    // Check if already exists
    const exists = appState.inspections.some(ins => ins.loanNo === loanNo && ins.bidderToken === bidderToken);
    if (exists) {
      alert("Inspection acknowledgement already logged for this bidder/lot combination.");
      return;
    }
    
    const bidder = appState.bidders.find(b => b.token === bidderToken);
    
    appState.inspections.push({
      loanNo,
      bidderToken,
      timestamp: new Date().toISOString()
    });
    
    // Set lot inspected flag
    const loan = appState.loans.find(l => l.loanNo === loanNo);
    if (loan) loan.isInspected = true;
    
    addAuditLog(`Bidder pre-inspection logged: Bidder ${bidder.name} (${bidder.token}) physically verified weights/purity for lot ${loanNo}. "As-Is-Where-Is" terms signed.`, 'success');
    saveState();
    
    alert(`Pre-bid Inspection logged successfully for ${bidder.name}!`);
  });
}

// 2. ACTIVE BIDDING ROOM LOGIC
export function renderBiddingRoom() {
  if (!lotSelector) return;
  
  // Load lots
  const previousSelected = lotSelector.value;
  lotSelector.innerHTML = '<option value="">-- Select Active Lot --</option>';
  
  const activeLots = appState.loans.filter(l => ['Valued', 'Bidding', 'H1 Declared'].includes(l.status));
  
  activeLots.forEach(l => {
    lotSelector.innerHTML += `<option value="${l.loanNo}">${l.loanNo} (${l.customerName})</option>`;
  });
  
  if (previousSelected && activeLots.some(l => l.loanNo === previousSelected)) {
    lotSelector.value = previousSelected;
  }
  
  // Load bidders dropdown
  bidSelectorBidder.innerHTML = '<option value="">-- Choose Onboarded --</option>';
  appState.bidders.forEach(b => {
    bidSelectorBidder.innerHTML += `<option value="${b.token}">${b.name} (${b.token})</option>`;
  });
  
  updateActiveLotDisplay();
}

function updateActiveLotDisplay() {
  const loanNo = lotSelector.value;
  if (!loanNo) {
    bidRoomDesc.textContent = "Select a lot...";
    bidRoomDues.textContent = "₹0";
    bidRoomReserve.textContent = "₹0";
    bidRoomAuctioneer.textContent = "Pending";
    bidsLedgerBox.innerHTML = `<div style="color: var(--text-muted); font-size: 0.8rem; text-align: center; margin-top: 80px;">No lot selected</div>`;
    resultsPanel.style.display = 'none';
    sealedPanel.style.display = 'none';
    updateStepper('Valued');
    return;
  }
  
  const loan = appState.loans.find(l => l.loanNo === loanNo);
  if (!loan) return;
  
  const totalDues = loan.principalOutstanding + loan.accruedInterest + loan.charges;
  bidRoomDesc.textContent = `${loan.goldNetWeight}g Net (${loan.goldPurity}K Gold Ornament)`;
  bidRoomDues.textContent = `₹${totalDues.toLocaleString('en-IN')}`;
  bidRoomReserve.textContent = `₹${loan.reservePrice.toLocaleString('en-IN')}`;
  
  // Assign auctioneer from events
  const evt = appState.events.find(e => e.lotNos.includes(loanNo));
  if (evt) {
    loan.auctioneer = evt.auctioneerName;
  } else if (!loan.auctioneer) {
    loan.auctioneer = empanelledAuctioneers[0].name;
  }
  bidRoomAuctioneer.textContent = loan.auctioneer;
  
  updateStepper(loan.status);
  renderBidsLedger(loanNo);
  
  // Mode checks
  const mode = modeSelector.value;
  if (mode === 'Sealed') {
    if (isSealedBidsRevealed || loan.status === 'H1 Declared') {
      sealedPanel.style.display = 'none';
      checkAndShowResults(loanNo);
    } else {
      sealedPanel.style.display = 'block';
      resultsPanel.style.display = 'none';
    }
  } else {
    sealedPanel.style.display = 'none';
    checkAndShowResults(loanNo);
  }
}

function renderBidsLedger(loanNo) {
  const bids = appState.bids[loanNo] || [];
  bidsLedgerBox.innerHTML = '';
  
  if (bids.length === 0) {
    bidsLedgerBox.innerHTML = `<div style="color: var(--text-muted); font-size: 0.8rem; text-align: center; margin-top: 80px;">No bids submitted yet for this lot</div>`;
    return;
  }
  
  const mode = modeSelector.value;
  const sortedBids = [...bids].sort((a, b) => b.amount - a.amount);
  
  bids.forEach(b => {
    b.isH1 = (b.amount === sortedBids[0].amount);
  });
  
  bids.forEach(b => {
    const displayAmount = (mode === 'Sealed' && !isSealedBidsRevealed && !b.isH1Confirmed) ? '₹ [COVER SEALED]' : `₹${b.amount.toLocaleString('en-IN')}`;
    const h1Class = (b.isH1 && (mode !== 'Sealed' || isSealedBidsRevealed || b.isH1Confirmed)) ? 'is-h1' : '';
    const h1Badge = (b.isH1 && (mode !== 'Sealed' || isSealedBidsRevealed || b.isH1Confirmed)) ? '<span class="badge badge-gold" style="font-size:0.65rem;">H1 Lead</span>' : '';
    
    bidsLedgerBox.innerHTML += `
      <div class="bid-item ${h1Class}">
        <div>
          <strong style="color: var(--text-primary);">${b.bidderName}</strong><br>
          <span style="font-size: 0.75rem; color: var(--text-secondary);">${b.bidderToken} ${b.isAuto ? '(Auto Competitor)' : '(Manual Bid)'}</span>
        </div>
        <div style="text-align: right;">
          <strong style="color: var(--color-gold-text);">${displayAmount}</strong><br>
          ${h1Badge}
        </div>
      </div>
    `;
  });
}

function updateStepper(status) {
  const steps = ['noticed', 'valued', 'bidding', 'awarded', 'settled'];
  steps.forEach(s => {
    document.getElementById(`step-${s}`).className = 'step-indicator';
  });
  
  document.getElementById('step-noticed').classList.add('completed');
  document.getElementById('step-valued').classList.add('completed');
  
  if (status === 'Bidding') {
    document.getElementById('step-bidding').classList.add('active');
  } else if (status === 'H1 Declared') {
    document.getElementById('step-bidding').classList.add('completed');
    document.getElementById('step-awarded').classList.add('active');
  } else if (status === 'Settled') {
    document.getElementById('step-bidding').classList.add('completed');
    document.getElementById('step-awarded').classList.add('completed');
    document.getElementById('step-settled').classList.add('completed');
  } else {
    document.getElementById('step-valued').classList.add('active');
  }
}

function checkAndShowResults(loanNo) {
  const loan = appState.loans.find(l => l.loanNo === loanNo);
  const bids = appState.bids[loanNo] || [];
  
  if (bids.length > 0 && (modeSelector.value !== 'Sealed' || isSealedBidsRevealed || loan.status === 'H1 Declared')) {
    const sorted = [...bids].sort((a, b) => b.amount - a.amount);
    const h1 = sorted[0];
    
    resH1Name.textContent = `${h1.bidderName} (${h1.bidderToken})`;
    resH1Bid.textContent = `₹${h1.amount.toLocaleString('en-IN')}`;
    
    const delta = h1.amount - loan.reservePrice;
    resH1Delta.textContent = `${delta >= 0 ? '+' : ''}₹${delta.toLocaleString('en-IN')}`;
    resH1Delta.className = delta >= 0 ? 'badge badge-emerald' : 'badge badge-rose';
    
    resultsPanel.style.display = 'block';
  } else {
    resultsPanel.style.display = 'none';
  }
}

// Compliance checking gates (BR-02, BR-17, BR-19, Inspection)
function validateComplianceGates(loan, bidderToken) {
  // 1. Newspaper ad compliant event gate (BR-17)
  const evt = appState.events.find(e => e.lotNos.includes(loan.loanNo));
  if (!evt || !evt.isCompliant) {
    alert(`Compliance Gate Blocked: Lot ${loan.loanNo} is not linked to a compliant scheduled event with uploaded newspaper ad proofs.`);
    return false;
  }
  
  // 2. Vault location check (BR-19)
  if (loan.custodyLocation !== 'Auction Centre Vault') {
    alert(`Custody Security Block: Gold packet ${loan.packetId} is currently at: ${loan.custodyLocation}. Must be safely received in the Auction Centre Vault before bidding.`);
    return false;
  }
  
  // 3. Bidder inspection check (Federal Bank terms)
  if (bidderToken) {
    const hasInspected = appState.inspections.some(ins => ins.loanNo === loan.loanNo && ins.bidderToken === bidderToken);
    if (!hasInspected) {
      alert(`Inspection Gate Blocked: Selected bidder has not signed the pre-bid quality inspection acknowledgement (As-Is-Where-Is clause).`);
      return false;
    }
  }
  
  return true;
}

if (btnSubmitBid) {
  btnSubmitBid.addEventListener('click', () => {
    const loanNo = lotSelector.value;
    const bidderToken = bidSelectorBidder.value;
    const bidAmount = parseInt(bidAmountInput.value, 10);
    
    if (!loanNo || !bidderToken || !bidAmount || bidAmount <= 0) {
      alert("Please enter complete bid details.");
      return;
    }
    
    const loan = appState.loans.find(l => l.loanNo === loanNo);
    const bidder = appState.bidders.find(b => b.token === bidderToken);
    
    // Run compliance checks
    if (!validateComplianceGates(loan, bidderToken)) return;
    
    // BR-07
    if (bidAmount < loan.reservePrice) {
      alert(`Invalid Bid: Bid amount ₹${bidAmount.toLocaleString('en-IN')} is below the locked reserve price of ₹${loan.reservePrice.toLocaleString('en-IN')}.`);
      return;
    }
    
    const currentBids = appState.bids[loanNo] || [];
    const h1Bid = currentBids.reduce((max, b) => b.amount > max ? b.amount : max, 0);
    
    if (bidAmount <= h1Bid) {
      alert(`Invalid Bid: Must exceed the current H1 lead bid of ₹${h1Bid.toLocaleString('en-IN')}.`);
      return;
    }
    
    const newBid = {
      bidderToken: bidder.token,
      bidderName: bidder.name,
      amount: bidAmount,
      timestamp: new Date().toISOString(),
      isH1: true,
      isAuto: false
    };
    
    if (!appState.bids[loanNo]) appState.bids[loanNo] = [];
    appState.bids[loanNo].push(newBid);
    
    if (loan.status === 'Valued') {
      loan.status = 'Bidding';
    }
    
    addAuditLog(`Bid logged: Bid of ₹${bidAmount.toLocaleString('en-IN')} placed for lot ${loanNo} by bidder ${bidder.name} (${bidder.token}).`, 'success');
    saveState();
    
    bidAmountInput.value = '';
    updateActiveLotDisplay();
  });
}

if (btnTriggerCompetitors) {
  btnTriggerCompetitors.addEventListener('click', () => {
    const loanNo = lotSelector.value;
    if (!loanNo) return;
    
    const loan = appState.loans.find(l => l.loanNo === loanNo);
    
    // Run compliance checks (without bidder token, will bypass specific inspection check for simulation)
    if (!validateComplianceGates(loan, null)) return;
    
    // Enforce 3 bidders count
    if (appState.bidders.length < appState.policy.minBidders) {
      alert(`Compliance Error: Minimum of ${appState.policy.minBidders} registered bidders required. Registered: ${appState.bidders.length}`);
      return;
    }
    
    // Register auto mock inspections for all bidders to allow simulation
    appState.bidders.forEach(b => {
      const exists = appState.inspections.some(ins => ins.loanNo === loanNo && ins.bidderToken === b.token);
      if (!exists) {
        appState.inspections.push({ loanNo, bidderToken: b.token, timestamp: new Date().toISOString() });
      }
    });
    
    const reserve = loan.reservePrice;
    const currentBids = appState.bids[loanNo] || [];
    let currentHigh = currentBids.reduce((max, b) => b.amount > max ? b.amount : max, reserve);
    
    const totalRounds = 3;
    const biddersPool = [...appState.bidders].sort(() => 0.5 - Math.random());
    
    for (let i = 0; i < totalRounds; i++) {
      const bidder = biddersPool[i % biddersPool.length];
      currentHigh += 2000 + Math.floor(Math.random() * 3000);
      
      const simBid = {
        bidderToken: bidder.token,
        bidderName: bidder.name,
        amount: currentHigh,
        timestamp: new Date().toISOString(),
        isH1: false,
        isAuto: true
      };
      
      if (!appState.bids[loanNo]) appState.bids[loanNo] = [];
      appState.bids[loanNo].push(simBid);
    }
    
    if (loan.status === 'Valued') {
      loan.status = 'Bidding';
    }
    
    addAuditLog(`Simulated competitive bidding for lot ${loanNo}. Locked high bid: ₹${currentHigh.toLocaleString('en-IN')}`, 'success');
    saveState();
    updateActiveLotDisplay();
  });
}

// Sealed bids opening
if (btnRevealSealed) {
  btnRevealSealed.addEventListener('click', () => {
    isSealedBidsRevealed = true;
    addAuditLog(`Sealed bids unsealed by Authorized Officer for lot ${lotSelector.value}.`, 'warning');
    updateActiveLotDisplay();
  });
}

// Cartel / collusion suspicion trigger
if (btnTriggerCartel) {
  btnTriggerCartel.addEventListener('click', () => {
    const loanNo = lotSelector.value;
    if (!loanNo) return;
    
    const loan = appState.loans.find(l => l.loanNo === loanNo);
    
    if (confirm("Cartel / Ganging suspicion detected? This will cancel all bids for this lot and reschedule the auction.")) {
      loan.status = 'Valued';
      appState.bids[loanNo] = []; // clear bids
      
      addAuditLog(`COLLUSION DETECTED: Auctioneer adjourned lot ${loanNo} due to cartel ganging suspicion. All bids cancelled. Gold returned to vault storage.`, 'danger');
      saveState();
      
      isSealedBidsRevealed = false;
      updateActiveLotDisplay();
      alert("Lot bidding adjourned due to cartel suspicion. Routed to re-auction planning.");
    }
  });
}

// Winner confirmation
if (btnConfirmWinner) {
  btnConfirmWinner.addEventListener('click', () => {
    const loanNo = lotSelector.value;
    const loan = appState.loans.find(l => l.loanNo === loanNo);
    const bids = appState.bids[loanNo] || [];
    
    const sorted = [...bids].sort((a, b) => b.amount - a.amount);
    const h1 = sorted[0];
    const h2 = sorted[1];
    
    loan.status = 'H1 Declared';
    loan.h1BidderName = h1.bidderName;
    loan.h1BidderToken = h1.bidderToken;
    loan.winningBid = h1.amount;
    
    if (h2) {
      loan.h2BidderName = h2.bidderName;
      loan.h2BidderToken = h2.bidderToken;
      loan.h2BidAmount = h2.amount;
    }
    
    addAuditLog(`Confirmed allocation for lot ${loanNo}. Declared H1 Winner: ${h1.bidderName} at ₹${h1.amount.toLocaleString('en-IN')}`, 'success');
    saveState();
    
    isSealedBidsRevealed = false;
    updateActiveLotDisplay();
    alert(`Lot allocation confirmed! Invoice ready.`);
  });
}

// H1 default / fallback debarments
if (btnH1Default) {
  btnH1Default.addEventListener('click', () => {
    const loanNo = lotSelector.value;
    const loan = appState.loans.find(l => l.loanNo === loanNo);
    const bids = appState.bids[loanNo] || [];
    
    const sorted = [...bids].sort((a, b) => b.amount - a.amount);
    const defaultH1 = sorted[0];
    
    if (confirm(`Mark H1 Winner (${defaultH1.bidderName}) as DEFAULTED? This forfeits their EMD and blacklists them.`)) {
      
      // debars H1
      appState.bidders = appState.bidders.filter(b => b.token !== defaultH1.bidderToken);
      
      // EMD Forfeiture ledger book creation
      appState.accountingLedger.unshift(
        { classification: "EMD Forfeiture", code: "EMD-REC-501", title: "EMD Payables Liability", debit: defaultH1.amount || 50000, credit: 0 },
        { classification: "EMD Forfeiture", code: "EMD-FORF-601", title: "EMD Forfeiture Miscellaneous Income", debit: 0, credit: defaultH1.amount || 50000 }
      );
      
      addAuditLog(`H1 DEFAULT RECORDED: Bidder ${defaultH1.bidderName} defaulted. EMD Forfeited. Bidder debarred.`, 'danger');
      
      // Filter out H1's bids
      appState.bids[loanNo] = bids.filter(b => b.bidderToken !== defaultH1.bidderToken);
      
      const remainingBids = appState.bids[loanNo] || [];
      if (remainingBids.length > 0) {
        const newH1 = [...remainingBids].sort((a, b) => b.amount - a.amount)[0];
        if (newH1.amount >= loan.reservePrice) {
          alert(`H2 Fallback Activated: Setting H2 ${newH1.bidderName} (₹${newH1.amount.toLocaleString('en-IN')}) as new pending H1.`);
          loan.status = 'Bidding';
          newH1.isH1Confirmed = true;
        } else {
          loan.status = 'Valued';
        }
      } else {
        loan.status = 'Valued';
      }
      
      saveState();
      isSealedBidsRevealed = false;
      updateActiveLotDisplay();
    }
  });
}

if (lotSelector) {
  lotSelector.addEventListener('change', () => {
    isSealedBidsRevealed = false;
    updateActiveLotDisplay();
  });
}
if (modeSelector) {
  modeSelector.addEventListener('change', () => {
    isSealedBidsRevealed = false;
    updateActiveLotDisplay();
  });
}

// Register
registerRenderer('bidders', renderBidderRegistry);
registerRenderer('bidding-room', renderBiddingRoom);
