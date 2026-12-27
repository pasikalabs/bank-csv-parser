# bank-csv-parser

Zero-dependency JavaScript parser and cash-flow analyzer for US and Canadian bank and credit card exports (`.csv`, `.ofx`, `.qfx`, `.qbo`). Runs entirely in browser memory or Node.js with zero network calls.

**Live browser demo (zero login, zero uploads):** https://babloapp.com/tools/bank-statement-analyzer/

## Why this exists

Parsing real consumer bank exports across multiple US and Canadian institutions has a handful of annoying edge cases that break naive CSV scripts:

1. **Inconsistent sign conventions:** Checking exports list purchases as negative (`-42.50`), while Amex and several card exports list purchases as positive (`42.50`) and payments as negative (`-1124.50`).
2. **Double-counted credit card payments:** Dropping a checking CSV and a credit card CSV together counts card spend twice unless opposite-sign payment pairs (e.g., `AMEX EPAYMENT ACH PMT -1124.50` and `AUTOPAY PAYMENT - THANK YOU +1124.50`) are detected and netted out within a settlement window.
3. **Headerless & preamble bank exports:** Wells Fargo CSVs often ship with zero header row, while Canadian exports (BMO, TD, RBC) frequently include account summary preamble lines before the actual header row or split `Withdrawal` / `Deposit` columns.
4. **SGML & XML `.OFX` / `.QFX` exports:** Many Canadian banks (TD EasyWeb, RBC, Scotiabank, BMO, CIBC) export Quicken Web Connect files with unclosed SGML tags (`<DTPOSTED>20261004\n<TRNAMT>-142.50`) alongside `<CURDEF>CAD`.
5. **Interac e-Transfer & Zelle ambiguity:** Blindly dropping all P2P transfers hides rent payments; blindly counting all transfers inflates spend. This engine flags P2P rows for user review while excluding clear internal card payments and matched refunds.
6. **CSV formula injection on export:** Cleaned CSV output neutralizes leading `=`, `+`, `-`, `@`, tab, and newline characters (including leading-whitespace bypasses) before writing cells.

## Supported exports

- **Formats:** `.csv` (comma, semicolon, tab-delimited, quoted multiline), `.ofx`, `.qfx`, `.qbo`
- **US banks & apps:** Chase, American Express, Bank of America, Capital One, Wells Fargo (headerless), Citi, YNAB, Mint, Monarch Money
- **Canadian banks (CAD & USD):** TD Canada Trust, RBC, Scotiabank, BMO, CIBC

## Quick start (Node.js)

```js
const fs = require("fs");
const { analyzeStatements, buildCleanedCSV } = require("./analyzer.js");

const result = analyzeStatements([
  { id: "chk", name: "Chase_Checking.csv", text: fs.readFileSync("Chase_Checking.csv", "utf8") },
  { id: "cc",  name: "Amex_Gold.csv",      text: fs.readFileSync("Amex_Gold.csv", "utf8") }
], {
  savingsGoalMonthly: 300
});

console.log({
  currency: result.displayCurrency,
  estMonthlyIncome: Math.round(result.totals.monthlyInflowConservative),
  recurringBillsMonthly: Math.round(result.totals.monthlyFixedTotal),
  dailySafeToSpend: Math.round(result.totals.dailySafeToSpend),
  excludedRows: result.excludedTxns.length
});

// Export a formula-safe cleaned CSV
const cleaned = buildCleanedCSV(result);
```

## Run tests

```bash
node test.js
```

## Privacy & verification

The live web tool at https://babloapp.com/tools/bank-statement-analyzer/ runs this exact `analyzer.js` file directly in your browser and enforces `Content-Security-Policy: connect-src 'none'` at the HTTP header level so the page cannot transmit statement data over the network.

## License

MIT (c) 2026 [Pasika Labs LLC](https://pasikalabs.com)
