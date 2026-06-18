import { renderFuncs, registerRenderer } from './modules/registry.js';
export { registerRenderer };
import { initialLoans, initialMarketRates, initialAuctioneers } from './data/mock_data.js';
import './modules/config.js';
import './modules/eligibility.js';
import './modules/borrower.js';
import './modules/custody.js';
import './modules/communication.js';
import './modules/valuation.js';
import './modules/events.js';
import './modules/bidding.js';
import './modules/approvals.js';
import './modules/settlement.js';
import './modules/dashboard.js';

// Central State Manager for Gold Loan Auction Management Software (GLAMS)
export const STATE_KEY = 'GLAMS_STATE_V1';

export let appState = {
  loans: [],
  policy: {
    overdueDays: 365,
    emiDefaultCount: 3,
    ltvCritical: 85,
    noticePeriod: 14,
    reservePriceFormula: '85avg30',
    minBidders: 3,
    refundMode: 'neft',
    delayInterestRate: 6.0
  },
  bidders: [],
  bids: {}, // loanNo -> Array of bids
  auditLogs: [],
  marketRates: initialMarketRates,
  currentAuctionLot: "",
  currentUser: "Auction_Officer_Central",
  
  // New State Collections
  auctioneers: [],
  events: [],
  approvalCases: [],
  accountingLedger: [],
  inspections: [] // tracks inspections checklist: { loanNo, bidderToken, timestamp }
};

// Initialize State
export function initStore() {
  const stored = localStorage.getItem(STATE_KEY);
  if (stored) {
    try {
      appState = JSON.parse(stored);
      // Dynamic upgrade: check if the new seeded loan and event are present
      if (!appState.loans || !appState.loans.some(l => l.loanNo === "GL-2026-017") || !appState.events || !appState.events.some(e => e.id === "EVT-101")) {
        console.log("Upgraded state structure detected. Re-initializing to seed all states.");
        resetToDefault();
      }
    } catch (e) {
      console.error("Failed to parse stored state. Resetting to mock data.", e);
      resetToDefault();
    }
  } else {
    resetToDefault();
  }
}

export function saveState() {
  localStorage.setItem(STATE_KEY, JSON.stringify(appState));
}

export function resetToDefault() {
  appState.loans = JSON.parse(JSON.stringify(initialLoans));
  appState.bidders = [
    { token: "TOK-1001", name: "Rajiv Sen", pan: "DDDDD1111D", kycType: "Aadhaar", kycNo: "9988-7766-5544", emdAmount: 50000, paymentMode: "IMPS" },
    { token: "TOK-1002", name: "Sunita Rao", pan: "EEEEE2222E", kycType: "Passport", kycNo: "Z1234567", emdAmount: 50000, paymentMode: "UPI" },
    { token: "TOK-1003", name: "Amit Shah", pan: "FFFFF3333F", kycType: "Aadhaar", kycNo: "1122-3344-5566", emdAmount: 50000, paymentMode: "Demand Draft" }
  ];
  appState.bids = {
    "GL-2026-015": [
      { bidderToken: "TOK-1001", bidderName: "Rajiv Sen", amount: 230000, timestamp: "2026-06-17T10:00:00Z", isH1: false, isAuto: true },
      { bidderToken: "TOK-1002", bidderName: "Sunita Rao", amount: 235000, timestamp: "2026-06-17T10:05:00Z", isH1: true, isAuto: true }
    ],
    "GL-2026-016": [
      { bidderToken: "TOK-1002", bidderName: "Sunita Rao", amount: 355000, timestamp: "2026-06-17T11:00:00Z", isH1: true, isAuto: false }
    ]
  };
  appState.auditLogs = [
    { timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString(), user: "System_Core", desc: "Dynamic LTV breach scan complete. Candidate lists updated.", type: "success" },
    { timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(), user: "Finance_Lead", desc: "Settlement posted for lot GL-2026-017. NEFT payout of ₹12,000 processed.", type: "success" },
    { timestamp: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(), user: "Auctioneer_Emp", desc: "Allocated lot GL-2026-016 to H1 winner Sunita Rao (TOK-1002) at ₹355,000.", type: "success" },
    { timestamp: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(), user: "Central_Checker", desc: "Maker-Checker approved reserve price lock of ₹118,000 for lot GL-2026-014.", type: "success" },
    { timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), user: "Vault_Manager_Centre", desc: "Gold packet PKT-2026-115 securely checked in to Auction Centre Vault.", type: "success" },
    { timestamp: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(), user: "Compliance_Officer", desc: "Empannelled auctioneer Govindan Kutty approved by Board (Ref: BD-RES-2024-44).", type: "success" }
  ];
  appState.marketRates = JSON.parse(JSON.stringify(initialMarketRates));
  appState.currentAuctionLot = "";
  
  appState.auctioneers = JSON.parse(JSON.stringify(initialAuctioneers));
  appState.events = [
    {
      id: "EVT-101",
      name: "Bangalore Gold General Auction",
      date: "2026-06-25",
      venue: "Bangalore Main Branch",
      auctioneerName: "Govindan Kutty (Govt. Approved)",
      lotNos: ["GL-2026-014", "GL-2026-015", "GL-2026-016"],
      isCompliant: false,
      ads: {
        vernacularUploaded: false,
        nationalUploaded: false,
        pubDate: null,
        compliant: false
      }
    }
  ];
  appState.approvalCases = [
    {
      id: "APP-LTV-4401",
      type: "Early Auction Deviation",
      targetRef: "GL-2026-003",
      details: "Request early auction due to critical LTV breach (92%) bypassing normal grace tenure.",
      requestedBy: "Risk Control Officer",
      status: "Pending",
      timestamp: "2026-06-18T10:15:00Z"
    }
  ];
  appState.accountingLedger = [
    { classification: "Pre-seed Ledger", code: "CASH-101", title: "Cash/Bank Account", debit: 50000, credit: 0 },
    { classification: "Pre-seed Ledger", code: "EMD-REC-501", title: "EMD Payables Liability", debit: 0, credit: 50000 }
  ];
  appState.inspections = [
    { loanNo: "GL-2026-015", bidderToken: "TOK-1001", timestamp: "2026-06-17T09:30:00Z" },
    { loanNo: "GL-2026-015", bidderToken: "TOK-1002", timestamp: "2026-06-17T09:35:00Z" },
    { loanNo: "GL-2026-016", bidderToken: "TOK-1002", timestamp: "2026-06-17T09:40:00Z" }
  ];

  appState.policy = {
    overdueDays: 365,
    emiDefaultCount: 3,
    ltvCritical: 85,
    noticePeriod: 14,
    reservePriceFormula: '85avg30',
    minBidders: 3,
    refundMode: 'neft',
    delayInterestRate: 6.0
  };

  addAuditLog('System initialized with default NBFC mock data & policy parameters.', 'success');
  saveState();
}

// Immutable Audit Logging
export function addAuditLog(desc, type = 'success') {
  const logEntry = {
    timestamp: new Date().toISOString(),
    user: appState.currentUser,
    desc,
    type
  };
  appState.auditLogs.unshift(logEntry);
  saveState();
}

// Views Switcher Routing
const viewSections = document.querySelectorAll('.view-section');
const menuItems = document.querySelectorAll('.menu-item');

export function switchView(viewName) {
  viewSections.forEach(section => {
    section.classList.remove('active');
  });
  menuItems.forEach(item => {
    item.classList.remove('active');
  });

  const activeSection = document.getElementById(`view-${viewName}`);
  const activeMenuItem = document.querySelector(`.menu-item[data-view="${viewName}"]`);

  if (activeSection && activeMenuItem) {
    activeSection.classList.add('active');
    activeMenuItem.classList.add('active');
    
    // Update headers
    const titleText = document.getElementById('header-title-text');
    const subtitleText = document.getElementById('header-subtitle-text');
    
    switch (viewName) {
      case 'dashboard':
        titleText.textContent = "Executive Dashboard";
        subtitleText.textContent = "Operational summaries and audit statuses";
        break;
      case 'policy-config':
        titleText.textContent = "Policy Config Engine";
        subtitleText.textContent = "Lender-specific rules and approval thresholds";
        break;
      case 'eligibility':
        titleText.textContent = "Auction Eligibility";
        subtitleText.textContent = "Automated pipeline, exclusion rules, and deferral matrix";
        break;
      case 'notices':
        titleText.textContent = "Borrower Notices";
        subtitleText.textContent = "Pre-auction intimation generation, registered post & SMS loggers";
        break;
      case 'valuation':
        titleText.textContent = "Valuation & Lots";
        subtitleText.textContent = "Gold purity appraisal and lot-level reserve calculation";
        break;
      case 'bidders':
        titleText.textContent = "Bidder Registry";
        subtitleText.textContent = "KYC approvals, EMD processing, and debarment crosschecks";
        break;
      case 'bidding-room':
        titleText.textContent = "Active Bidding Room";
        subtitleText.textContent = "Simulate open bidding, sealed covers, and digital e-auction events";
        break;
      case 'settlement':
        titleText.textContent = "Settlement & Surplus";
        subtitleText.textContent = "Loan adjustment accounting, surplus set-offs, and deficit recoveries";
        break;
    }
    
    renderView(viewName);
  }
}

export function renderView(viewName) {
  if (renderFuncs[viewName]) {
    renderFuncs[viewName]();
  }
  updateGlobalMetrics();
}

export function renderAll() {
  updateGlobalMetrics();
  const activeViewItem = document.querySelector('.menu-item.active');
  if (activeViewItem) {
    const viewName = activeViewItem.getAttribute('data-view');
    renderView(viewName);
  }
}

// Global Metrics Header Bar
function updateGlobalMetrics() {
  const metricsGrid = document.getElementById('metrics-summary-bar');
  if (!metricsGrid) return;
  
  // Calculate metric values
  const activeCount = appState.loans.length;
  const eligibleCount = appState.loans.filter(l => ['Eligible', 'Noticed', 'Valued', 'Bidding', 'H1 Declared'].includes(l.status)).length;
  const inAuctionCount = appState.loans.filter(l => l.status === 'Bidding').length;
  const settledCount = appState.loans.filter(l => l.status === 'Settled').length;
  const totalOutstanding = appState.loans.reduce((sum, l) => sum + (l.status !== 'Settled' ? l.principalOutstanding : 0), 0);

  // Generate cards HTML
  metricsGrid.innerHTML = `
    <div class="metric-card">
      <div class="metric-title">Portfolio Outstanding</div>
      <div class="metric-value">₹${(totalOutstanding / 100000).toFixed(2)}L</div>
      <div class="metric-change neutral">Active Pool: ${activeCount} Pledges</div>
    </div>
    <div class="metric-card">
      <div class="metric-title">Eligible Candidates</div>
      <div class="metric-value">${eligibleCount}</div>
      <div class="metric-change negative">Exclusions: ${appState.loans.filter(l => l.status === 'Excluded').length} Active</div>
    </div>
    <div class="metric-card">
      <div class="metric-title">Bidding Room Lots</div>
      <div class="metric-value">${inAuctionCount}</div>
      <div class="metric-change positive">EMD Bidders: ${appState.bidders.length}</div>
    </div>
    <div class="metric-card">
      <div class="metric-title">Settled Auctions</div>
      <div class="metric-value">${settledCount}</div>
      <div class="metric-change positive">Recovered: ₹${appState.loans.filter(l => l.status === 'Settled').reduce((sum, l) => sum + l.principalOutstanding, 0).toLocaleString('en-IN')}</div>
    </div>
  `;

  // Update spot rate
  const rateEl = document.getElementById('top-bar-gold-rate');
  if (rateEl) {
    rateEl.textContent = `₹${appState.marketRates.goldPrice22K.toLocaleString('en-IN')} / gram`;
  }
}

// Core App Bootstrapping
window.addEventListener('DOMContentLoaded', () => {
  initStore();
  
  // Sidebar tab clicking
  menuItems.forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const view = item.getAttribute('data-view');
      switchView(view);
    });
  });

  // Reset simulator action
  const resetBtn = document.getElementById('btn-reset-simulator');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      if (confirm("Are you sure you want to reset the simulator? This deletes all bids, custom parameters, and audit trails.")) {
        resetToDefault();
        renderAll();
        switchView('dashboard');
      }
    });
  }

  // Auto trigger dashboard tab
  switchView('dashboard');
});
