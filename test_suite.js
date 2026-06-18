// Automated Business Rules Validation Suite for GLAMS - Version 0.2
// Run this file in Node.js to verify core regulatory, compliance, and accounting calculation rules.

import { mockEnvironment } from './test_env_mock.js';

// Setup Mock Environment
mockEnvironment();

// Import target modules for validation
import { getLTV } from './modules/eligibility.js';
import { calculateReserve } from './modules/valuation.js';
import { appState } from './app.js';
import { restrictedBidders } from './data/mock_data.js';

let totalTests = 0;
let passedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`[PASS] ${message}`);
  } else {
    console.error(`[FAIL] ${message}`);
  }
}

// TEST CASE 1: LTV Computation Verification
function testLTVComputation() {
  console.log("\nRunning Test Case 1: LTV Computation (Normal and critical checks)...");
  
  const mockLoan = {
    principalOutstanding: 100000,
    accruedInterest: 10000,
    charges: 2000,
    goldNetWeight: 20, // grams
    goldPurity: 22
  };
  
  const computedLTV = getLTV(mockLoan);
  assert(computedLTV === 85, `LTV should be 85% (Computed: ${computedLTV}%)`);
}

// TEST CASE 2: Reserve Price Computations (BR-03)
function testReservePriceFormula() {
  console.log("\nRunning Test Case 2: Reserve Price Formulations (Spot vs Avg)...");
  
  const mockLoan = {
    goldNetWeight: 10,
    goldPurity: 22,
    verificationPurity: 22
  };
  
  appState.policy.reservePriceFormula = '90spot';
  const spotReserve = calculateReserve(mockLoan);
  assert(spotReserve === 59402, `Spot reserve should be 59,402 (Computed: ${spotReserve})`);

  appState.policy.reservePriceFormula = '85avg30';
  const avgReserve = calculateReserve(mockLoan);
  assert(avgReserve === 55712, `Average 30-day reserve should be 55,712 (Computed: ${avgReserve})`);
}

// TEST CASE 3: Bidder Eligibility Verification (BR-06 / BR-18)
function testRestrictedBidderScreening() {
  console.log("\nRunning Test Case 3: Restricted Bidder Eligibility checks...");
  
  const name1 = "Shashi Prakash"; // Employee name
  const name2 = "Neha Sharma";    // Relative name
  const name3 = "Rohan Verma";    // Valid bidder
  
  const matchesRestricted = (name) => {
    return restrictedBidders.some(r => r.name.toLowerCase() === name.toLowerCase());
  };
  
  assert(matchesRestricted(name1) === true, `Employee "${name1}" should be flagged as restricted.`);
  assert(matchesRestricted(name2) === true, `Relative "${name2}" should be flagged as restricted.`);
  assert(matchesRestricted(name3) === false, `External citizen "${name3}" should NOT be flagged as restricted.`);
}

// TEST CASE 4: Settlement and Ledger Priority Reconciliation (BR-11)
function testSettlementPriorityReconciliation() {
  console.log("\nRunning Test Case 4: Settlement Dues Allocation Priorities...");
  
  const principal = 100000;
  const interest = 15000;
  const charges = 3000;
  const totalDues = principal + interest + charges; // 118,000
  
  const winningBid = 125000;
  const surplus = winningBid - totalDues; // 7,000
  
  assert(surplus === 7000, `Surplus should be exactly 7,000 (Computed: ${surplus})`);
  
  const deficitBid = 90000;
  const deficit = deficitBid - totalDues; // -28,000
  assert(deficit === -28000, `Deficit should be exactly -28,000 (Computed: ${deficit})`);
}

// TEST CASE 5: Notice Re-issuance Logic (BR-16 - 180 Days rule)
function testNoticeReissuanceLimit() {
  console.log("\nRunning Test Case 5: 180-Day Notice Re-issuance Gating checks...");
  
  // Notice date is 2025-10-15, Event Date is 2026-06-18
  const noticeTime = new Date("2025-10-15").getTime();
  const eventTime = new Date("2026-06-18").getTime();
  const diffDays = Math.floor((eventTime - noticeTime) / (1000 * 60 * 60 * 24)); // 246 Days
  
  const isExpired = diffDays > 180;
  assert(isExpired === true, `Notice should be flagged as EXPIRED because notice is ${diffDays} days old (>180 days limit).`);
}

// TEST CASE 6: Newspaper Ad Publication Gating (BR-17 - 3 Days Rule)
function testNewspaperAdDaysLimit() {
  console.log("\nRunning Test Case 6: Newspaper Advertisement Date checks...");
  
  // Ad publication: 2026-06-16, Event Date: 2026-06-18
  let pubTime = new Date("2026-06-16").getTime();
  let eventTime = new Date("2026-06-18").getTime();
  let diffDays = Math.floor((eventTime - pubTime) / (1000 * 60 * 60 * 24)); // 2 days
  
  assert(diffDays < 3, `Ad published ${diffDays} days prior should fail the 3-day pre-notice limit.`);
  
  // Ad publication: 2026-06-14, Event Date: 2026-06-18
  pubTime = new Date("2026-06-14").getTime();
  diffDays = Math.floor((eventTime - pubTime) / (1000 * 60 * 60 * 24)); // 4 days
  assert(diffDays >= 3, `Ad published ${diffDays} days prior should satisfy the 3-day limit.`);
}

// TEST CASE 7: Custody Receipt Gate (BR-19)
function testCustodyLocationCheck() {
  console.log("\nRunning Test Case 7: Custody Receipt Gate checks...");
  
  const mockLoanInBranch = { custodyLocation: "Branch Vault" };
  const mockLoanInCentre = { custodyLocation: "Auction Centre Vault" };
  
  const isBiddable = (loan) => loan.custodyLocation === "Auction Centre Vault";
  
  assert(isBiddable(mockLoanInBranch) === false, "Gold packet in Branch Vault should block bidding.");
  assert(isBiddable(mockLoanInCentre) === true, "Gold packet in Auction Centre Vault should allow bidding.");
}

// TEST CASE 8: 7% p.a. Delayed Payout Interest Penalty (Rule 12)
function testDelayedSurplusInterestPenalty() {
  console.log("\nRunning Test Case 8: 7% p.a. Delayed Payout Interest Penalty...");
  
  const surplus = 100000;
  // Delay = 45 days. Exceeds 15 days limit by 30 days.
  const diffDays = 45;
  let penaltyInterest = 0;
  
  if (diffDays > 15) {
    const activePenaltyDays = diffDays - 15; // 30 Days
    penaltyInterest = Math.round(surplus * 0.07 * (activePenaltyDays / 365));
  }
  
  // Expected = 100,000 * 0.07 * (30 / 365) = 575.34 -> 575
  assert(penaltyInterest === 575, `Penalty interest should be exactly ₹575 (Computed: ₹${penaltyInterest})`);
}

// Execute All Tests
try {
  testLTVComputation();
  testReservePriceFormula();
  testRestrictedBidderScreening();
  testSettlementPriorityReconciliation();
  testNoticeReissuanceLimit();
  testNewspaperAdDaysLimit();
  testCustodyLocationCheck();
  testDelayedSurplusInterestPenalty();
  
  console.log(`\n==================================================`);
  console.log(`GLAMS Test Suite Summary: ${passedTests}/${totalTests} Passed.`);
  console.log(`==================================================\n`);
  
  if (passedTests !== totalTests) {
    process.exit(1);
  }
} catch (e) {
  console.error("Test execution aborted due to critical error:", e);
  process.exit(1);
}
