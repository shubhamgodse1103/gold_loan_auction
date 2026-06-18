import { appState, saveState, addAuditLog, registerRenderer } from '../app.js';

const eventSetupForm = document.getElementById('event-setup-form');
const evtNameInput = document.getElementById('evt-name');
const evtDateInput = document.getElementById('evt-date');
const evtVenueSelect = document.getElementById('evt-venue');
const evtAuctioneerSelect = document.getElementById('evt-auctioneer');
const eventLotSelectionBody = document.getElementById('event-lot-selection-body');

const complianceEventSelect = document.getElementById('compliance-event-select');
const complianceDetailsPanel = document.getElementById('event-compliance-details');

const adVernacularFile = document.getElementById('ad-vernacular-file');
const adNationalFile = document.getElementById('ad-national-file');
const adPubDateInput = document.getElementById('ad-pub-date');
const btnSaveCompliance = document.getElementById('btn-save-event-compliance');

const chkVernacular = document.getElementById('chk-ad-vernacular');
const chkNational = document.getElementById('chk-ad-national');
const chkDate = document.getElementById('chk-ad-date');
const chkCustody = document.getElementById('chk-ad-custody');
const chkNotice = document.getElementById('chk-ad-notice');

const eventOverviewBody = document.getElementById('event-overview-table-body');

export function renderEventsDesk() {
  populateAuctioneerDropdown();
  renderValuedLotsList();
  populateEventSelector();
  renderEventsTable();
  updateComplianceChecklist();
}

function populateAuctioneerDropdown() {
  if (!evtAuctioneerSelect) return;
  evtAuctioneerSelect.innerHTML = '<option value="">-- Choose Empanelled --</option>';
  
  const activeAuctioneers = appState.auctioneers.filter(a => a.status === 'Active');
  activeAuctioneers.forEach(a => {
    evtAuctioneerSelect.innerHTML += `<option value="${a.name}">${a.name} (Ref: ${a.boardApprovalRef})</option>`;
  });
}

function renderValuedLotsList() {
  if (!eventLotSelectionBody) return;
  eventLotSelectionBody.innerHTML = '';
  
  const valuedLoans = appState.loans.filter(l => l.status === 'Valued');
  
  if (valuedLoans.length === 0) {
    eventLotSelectionBody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted);">No appraised lots awaiting scheduling</td></tr>`;
    return;
  }
  
  valuedLoans.forEach(loan => {
    eventLotSelectionBody.innerHTML += `
      <tr>
        <td><input type="checkbox" name="event-lots" value="${loan.loanNo}"></td>
        <td><strong style="color:var(--color-gold-text);">${loan.loanNo}</strong></td>
        <td>₹${loan.reservePrice.toLocaleString('en-IN')}</td>
        <td><span class="badge badge-gold">${loan.custodyLocation}</span></td>
      </tr>
    `;
  });
}

function populateEventSelector() {
  if (!complianceEventSelect) return;
  const previousSelected = complianceEventSelect.value;
  complianceEventSelect.innerHTML = '<option value="">-- Choose Event --</option>';
  
  appState.events.forEach(evt => {
    complianceEventSelect.innerHTML += `<option value="${evt.id}">${evt.name} (${evt.id})</option>`;
  });
  
  if (previousSelected && appState.events.some(e => e.id === previousSelected)) {
    complianceEventSelect.value = previousSelected;
  }
}

function renderEventsTable() {
  if (!eventOverviewBody) return;
  eventOverviewBody.innerHTML = '';
  
  if (appState.events.length === 0) {
    eventOverviewBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">No scheduled auction events</td></tr>`;
    return;
  }
  
  appState.events.forEach(evt => {
    let statusBadge = evt.isCompliant ? 
      `<span class="badge badge-emerald">Bidding Unlocked (Compliant)</span>` : 
      `<span class="badge badge-amber">Draft (Compliance Locked)</span>`;
      
    eventOverviewBody.innerHTML += `
      <tr>
        <td><strong>${evt.name}</strong><br><span style="font-size:0.75rem; color:var(--text-secondary);">ID: ${evt.id}</span></td>
        <td>${evt.venue}</td>
        <td><strong>${evt.date}</strong></td>
        <td>${evt.auctioneerName}</td>
        <td>${evt.lotNos.length} Lots</td>
        <td>${statusBadge}</td>
      </tr>
    `;
  });
}

if (eventSetupForm) {
  eventSetupForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const checkboxes = document.querySelectorAll('input[name="event-lots"]:checked');
    const selectedLots = Array.from(checkboxes).map(cb => cb.value);
    
    if (selectedLots.length === 0) {
      alert("Please select at least one lot to schedule in this event.");
      return;
    }
    
    const eventId = `EVT-${Math.floor(100 + Math.random() * 900)}`;
    const newEvent = {
      id: eventId,
      name: evtNameInput.value,
      date: evtDateInput.value,
      venue: evtVenueSelect.value,
      auctioneerName: evtAuctioneerSelect.value,
      lotNos: selectedLots,
      isCompliant: false,
      ads: {
        vernacularUploaded: false,
        nationalUploaded: false,
        pubDate: null,
        compliant: false
      }
    };
    
    appState.events.push(newEvent);
    addAuditLog(`Scheduled auction event ${newEvent.name} (${eventId}) for date ${newEvent.date} at ${newEvent.venue}. Lots included: ${selectedLots.join(', ')}`, 'success');
    saveState();
    
    eventSetupForm.reset();
    renderEventsDesk();
    alert(`Auction Event ${newEvent.name} created! Complete compliance check to unlock bidding.`);
  });
}

if (complianceEventSelect) {
  complianceEventSelect.addEventListener('change', () => {
    const eventId = complianceEventSelect.value;
    if (eventId) {
      complianceDetailsPanel.style.display = 'flex';
      const evt = appState.events.find(e => e.id === eventId);
      // Bind details
      adPubDateInput.value = evt.ads.pubDate || '';
      updateComplianceChecklist();
    } else {
      complianceDetailsPanel.style.display = 'none';
    }
  });
}

function updateComplianceChecklist() {
  const eventId = complianceEventSelect.value;
  if (!eventId) return;
  
  const evt = appState.events.find(e => e.id === eventId);
  if (!evt) return;
  
  // 1 & 2. Files check
  const hasVernacular = evt.ads.vernacularUploaded || (adVernacularFile && adVernacularFile.files.length > 0);
  const hasNational = evt.ads.nationalUploaded || (adNationalFile && adNationalFile.files.length > 0);
  
  if (hasVernacular) {
    chkVernacular.textContent = "✅ One Vernacular Newspaper Proof Uploaded";
    chkVernacular.className = "compliance-ok";
  } else {
    chkVernacular.textContent = "❌ One Vernacular Newspaper Proof Uploaded";
    chkVernacular.className = "compliance-fail";
  }
  
  if (hasNational) {
    chkNational.textContent = "✅ One National Daily English Proof Uploaded";
    chkNational.className = "compliance-ok";
  } else {
    chkNational.textContent = "❌ One National Daily English Proof Uploaded";
    chkNational.className = "compliance-fail";
  }
  
  // 3. Date check (at least 3 days prior)
  const adPubDateStr = adPubDateInput.value;
  let isDateCompliant = false;
  
  if (adPubDateStr) {
    const pubTime = new Date(adPubDateStr).getTime();
    const eventTime = new Date(evt.date).getTime();
    const diffDays = Math.floor((eventTime - pubTime) / (1000 * 60 * 60 * 24));
    
    if (diffDays >= 3) {
      isDateCompliant = true;
      chkDate.textContent = `✅ Ad published ${diffDays} days prior to event (Min 3 required)`;
      chkDate.className = "compliance-ok";
    } else {
      chkDate.textContent = `❌ Ad published only ${diffDays} days prior to event (Must be >= 3)`;
      chkDate.className = "compliance-fail";
    }
  } else {
    chkDate.textContent = "❌ Advertisement Publication Date Not Set";
    chkDate.className = "compliance-fail";
  }
  
  // 4. Custody check: all lots in center vault
  let isCustodyCompliant = true;
  let failedCustodyLots = [];
  
  evt.lotNos.forEach(lNo => {
    const loan = appState.loans.find(l => l.loanNo === lNo);
    if (loan && loan.custodyLocation !== 'Auction Centre Vault') {
      isCustodyCompliant = false;
      failedCustodyLots.push(lNo);
    }
  });
  
  if (isCustodyCompliant) {
    chkCustody.textContent = "✅ All gold packets verified in Auction Centre Vault";
    chkCustody.className = "compliance-ok";
  } else {
    chkCustody.textContent = `❌ Packets not in Centre Vault: ${failedCustodyLots.join(', ')}`;
    chkCustody.className = "compliance-fail";
  }
  
  // 5. Notice Delivery and 180-Day Rule checks
  let isNoticeCompliant = true;
  let noticeFailureDetails = "";
  
  evt.lotNos.forEach(lNo => {
    const loan = appState.loans.find(l => l.loanNo === lNo);
    if (!loan) return;
    
    if (loan.noticeReceiptStatus !== 'Delivered') {
      isNoticeCompliant = false;
      noticeFailureDetails = `${lNo} notice receipt unverified.`;
    } else if (loan.noticeDate) {
      // 180-day rule validation: event date - noticeDate must be <= 180 days
      const noticeTime = new Date(loan.noticeDate).getTime();
      const eventTime = new Date(evt.date).getTime();
      const diffNoticeDays = Math.floor((eventTime - noticeTime) / (1000 * 60 * 60 * 24));
      
      if (diffNoticeDays > 180) {
        isNoticeCompliant = false;
        noticeFailureDetails = `${lNo} notice expired (${diffNoticeDays} days old). RE-NOTICE REQUIRED.`;
      }
    }
  });
  
  if (isNoticeCompliant) {
    chkNotice.textContent = "✅ Notices delivered & 180-Day rule validated";
    chkNotice.className = "compliance-ok";
  } else {
    chkNotice.textContent = `❌ NOTICE FAILURE: ${noticeFailureDetails}`;
    chkNotice.className = "compliance-fail";
  }
  
  return hasVernacular && hasNational && isDateCompliant && isCustodyCompliant && isNoticeCompliant;
}

// Attach listeners to update checkbox visual real-time
if (adVernacularFile) adVernacularFile.addEventListener('change', updateComplianceChecklist);
if (adNationalFile) adNationalFile.addEventListener('change', updateComplianceChecklist);
if (adPubDateInput) adPubDateInput.addEventListener('change', updateComplianceChecklist);

if (btnSaveCompliance) {
  btnSaveCompliance.addEventListener('click', () => {
    const eventId = complianceEventSelect.value;
    if (!eventId) return;
    
    const isOk = updateComplianceChecklist();
    const evt = appState.events.find(e => e.id === eventId);
    
    if (!isOk) {
      alert("Compliance Gate Blocked: Please satisfy all checklist requirements (newspaper ad uploads, 3-day window, vault custody check, and notice 180-day limits) before unlocking bidding.");
      return;
    }
    
    // Set compliant
    evt.isCompliant = true;
    evt.ads.vernacularUploaded = true;
    evt.ads.nationalUploaded = true;
    evt.ads.pubDate = adPubDateInput.value;
    
    // Unlock all lots included
    evt.lotNos.forEach(lNo => {
      const loan = appState.loans.find(l => l.loanNo === lNo);
      if (loan) {
        loan.status = 'Bidding';
        loan.auctionDate = evt.date;
      }
    });
    
    addAuditLog(`Newspaper Ad Compliance verified for Event ${evt.name} (${eventId}). Vernacular & National daily English ads validated. Bidding unlocked for lots: ${evt.lotNos.join(', ')}`, 'success');
    saveState();
    
    renderEventsDesk();
    alert(`Compliance audit passed! Bidding room successfully unlocked for event lots.`);
  });
}

// Register
registerRenderer('event-ads', renderEventsDesk);
