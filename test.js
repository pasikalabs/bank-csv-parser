"use strict";

const assert = require("assert");
const A = require("./analyzer.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("PASS:", name);
}

test("US Chase checking + Amex credit card sign flip, payment netting & refund cancellation", () => {
  const chase = [
    "Details,Posting Date,Description,Amount,Type,Balance",
    "CREDIT,10/02/2026,ACME PAYROLL DIRECT DEP,2550.00,ACH_CREDIT,4800.00",
    "CREDIT,10/16/2026,ACME PAYROLL DIRECT DEP,2550.00,ACH_CREDIT,7350.00",
    "CREDIT,10/30/2026,ACME PAYROLL DIRECT DEP,2550.00,ACH_CREDIT,9900.00",
    "DEBIT,10/03/2026,OAKWOOD APARTMENTS RENT,-1750.00,ACH_DEBIT,3050.00",
    "DEBIT,11/03/2026,OAKWOOD APARTMENTS RENT,-1750.00,ACH_DEBIT,4600.00",
    "DEBIT,10/20/2026,AMEX EPAYMENT ACH PMT,-600.00,ACH_DEBIT,6750.00"
  ].join("\n");

  const amex = [
    "Date,Description,Amount",
    "10/04/2026,NETFLIX.COM,22.99",
    "10/08/2026,TRADER JOE'S #114,84.50",
    "11/04/2026,NETFLIX.COM,22.99",
    "10/10/2026,AMAZON.COM*2K4L1,68.00",
    "10/13/2026,AMAZON.COM*2K4L1,-68.00",
    "10/20/2026,AUTOPAY PAYMENT - THANK YOU,-600.00"
  ].join("\n");

  const res = A.analyzeStatements([
    { id: "c", name: "Chase.csv", text: chase },
    { id: "a", name: "Amex.csv", text: amex }
  ]);

  assert.strictEqual(res.displayCurrency, "USD");
  assert.strictEqual(res.files[1].effectiveSignMode, "credit_card_flipped");
  assert.strictEqual(res.excludedTxns.length, 4, "2 card payment sides + 2 matched refund sides");
  assert.ok(res.recurringBills.some((b) => /netflix/i.test(b.merchant)), "Netflix detected");
  assert.ok(res.recurringBills.some((b) => /oakwood/i.test(b.merchant)), "Rent detected");
});

test("Canadian TD chequing split columns + CAD detection + Interac e-Transfer review flag", () => {
  const td = [
    "TD Canada Trust Chequing Export",
    "Date,Description,Withdrawal,Deposit,Balance",
    "2026-10-02,NORTHSTAR TECH PAYROLL,,2750.00,5200.00",
    "2026-10-16,NORTHSTAR TECH PAYROLL,,2750.00,7950.00",
    "2026-10-03,INTERAC E-TRANSFER FRIEND,65.00,,5135.00",
    "2026-10-05,ROGERS WIRELESS BILL,88.14,,5046.86",
    "2026-11-05,ROGERS WIRELESS BILL,88.14,,4958.72"
  ].join("\n");

  const res = A.analyzeStatements([{ id: "td", name: "TD_Chequing.csv", text: td }]);
  assert.strictEqual(res.displayCurrency, "CAD");
  assert.strictEqual(res.reviewP2PTxns.length, 1, "Interac e-Transfer kept for review");
  assert.ok(res.recurringBills.some((b) => /rogers/i.test(b.merchant)));
});

test("Headerless Wells Fargo CSV detection", () => {
  const wf = [
    '"10/03/2026","-125.40","*","","TRADER JOE\'S #114"',
    '"10/10/2026","-45.00","*","","SHELL OIL 12345"',
    '"10/15/2026","2400.00","*","","EMPLOYER PAYROLL DIRECT DEP"'
  ].join("\n");

  const res = A.analyzeStatements([{ id: "wf", name: "WellsFargo.csv", text: wf }]);
  assert.strictEqual(res.activeTxns.length, 3);
  assert.strictEqual(Math.round(res.totals.totalOutflow * 100), 17040);
});

test("Canadian SGML OFX/QFX parsing with unclosed tags and XML entities", () => {
  const ofx = [
    "OFXHEADER:100",
    "DATA:OFXSGML",
    "<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>CAD<BANKTRANLIST>",
    "<STMTTRN><TRNTYPE>DIRECTDEP<DTPOSTED>20261002<TRNAMT>2750.00<NAME>NORTHSTAR PAYROLL</STMTTRN>",
    "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261004<TRNAMT>-142.50<NAME>LOBLAWS<MEMO>GROCERY &amp; PRODUCE</STMTTRN>",
    "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261020<TRNAMT>-500.00<NAME>TD VISA AUTOPAY</STMTTRN>",
    "</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>"
  ].join("\n");

  const res = A.analyzeStatements([{ id: "ofx1", name: "TD_Export.qfx", text: ofx }]);
  assert.strictEqual(res.displayCurrency, "CAD");
  assert.strictEqual(res.files[0].delimiter, "OFX");
  assert.ok(res.activeTxns.some((t) => t.rawDesc.includes("GROCERY & PRODUCE")));
  assert.strictEqual(res.excludedTxns.length, 1);
});

test("Mixed Checking CSV + Credit Card XML QFX cross-file payment netting", () => {
  const csv = "Date,Description,Amount\n10/02/2026,ACME PAYROLL,2500.00\n10/20/2026,AMEX EPAYMENT ACH PMT,-500.00";
  const qfx = '<?xml version="1.0"?><OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><CURDEF>USD</CURDEF><BANKTRANLIST>'
    + "<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261005</DTPOSTED><TRNAMT>-22.99</TRNAMT><NAME>NETFLIX.COM</NAME></STMTTRN>"
    + "<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261105</DTPOSTED><TRNAMT>-22.99</TRNAMT><NAME>NETFLIX.COM</NAME></STMTTRN>"
    + "<STMTTRN><TRNTYPE>PAYMENT</TRNTYPE><DTPOSTED>20261020</DTPOSTED><TRNAMT>500.00</TRNAMT><NAME>AUTOPAY PAYMENT - THANK YOU</NAME></STMTTRN>"
    + "</BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>";

  const res = A.analyzeStatements([
    { id: "c", name: "Checking.csv", text: csv },
    { id: "q", name: "Card.qfx", text: qfx }
  ]);
  assert.strictEqual(res.excludedTxns.length, 2);
  assert.strictEqual(Math.round(res.totals.totalOutflow * 100), 4598);
  assert.strictEqual(res.recurringBills.length, 1);
});

test("3-calendar-day boundary pairing across CSV + OFX (local noon normalization)", () => {
  const csv = "Date,Description,Amount\n10/23/2026,AMEX EPAYMENT ACH PMT,-410.00";
  const ofx = "<OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><CURDEF>USD<BANKTRANLIST>"
    + "<STMTTRN><TRNTYPE>PAYMENT<DTPOSTED>20261020<TRNAMT>410.00<NAME>AUTOPAY PAYMENT - THANK YOU</STMTTRN>"
    + "</BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>";

  const res = A.analyzeStatements([
    { id: "c3", name: "Checking.csv", text: csv },
    { id: "q3", name: "Card.qfx", text: ofx }
  ]);
  assert.strictEqual(res.excludedTxns.length, 2, "3-calendar-day CSV+OFX payment pair must net without 12h skew");
});

test("CSV formula injection sanitization on cleaned export", () => {
  assert.strictEqual(A.sanitizeCSVCell("=HYPERLINK(\"http://evil\")").startsWith("\"'="), true);
  assert.strictEqual(A.sanitizeCSVCell("  +cmd|'/C calc'!A0").startsWith("'  +"), true);
  assert.strictEqual(A.sanitizeCSVCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
});

console.log(`\nAll ${passed} tests passed.`);
