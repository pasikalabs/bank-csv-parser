/* Bablo Client-Side Bank Statement & CSV Analyzer Engine
 * 100% browser-local, zero network calls, zero persistent storage.
 * Compatible with browser (<script>) and Node ESM tests.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.BabloCSVAnalyzer = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var MAX_FILE_BYTES = 15 * 1024 * 1024;
  var MAX_ROWS = 100000;

  var MONTH_MAP = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
    nov: 11, november: 11, dec: 12, december: 12
  };

  var TRANSFER_PATTERNS = [
    /\bpayment\s*[-:]?\s*thank\s*you\b/i,
    /\bautopay\b/i,
    /\bchase\s+credit\s+crd\b/i,
    /\bamex\s+epayment\b/i,
    /\bamerican\s+express\s+ach\s+pmt\b/i,
    /\bcapital\s+one\s+(crcardpmt|mobile\s+pmt|online\s+pmt)\b/i,
    /\bciti\s+(autopay|card\s+online)\b/i,
    /\bdiscover\s+e-?payment\b/i,
    /\bonline\s+(banking\s+)?(transfer|pmt|payment)\b/i,
    /\binternal\s+transfer\b/i,
    /\btransfer\s+(to|from)\s+(checking|chequing|savings|visa|mastercard|card)\b/i,
    /\bcredit\s+card\s+payment\b/i,
    /\bcard\s+payment\s+received\b/i,
    /\bpayment\s+received\s*[-:]?\s*thank\b/i,
    /\btd\s+visa\s+payment\b/i,
    /\brbc\s+visa\s+payment\b/i,
    /\bbmo\s+mastercard\s+payment\b/i,
    /\bscotiabank\s+visa\s+payment\b/i,
    /\bcibc\s+visa\s+payment\b/i,
    /\bmb-?credit\s+card\/loc\s+pay\b/i,
    /\bach\s+credit\s+card\s+pmt\b/i
  ];

  var REVIEW_P2P_PATTERNS = [
    /\binterac\s+e-?transfer\b/i,
    /\be-?transfer\b/i,
    /\bzelle\b/i,
    /\bvenmo\b/i,
    /\bcash\s+app\b/i
  ];

  var INVESTING_PATTERNS = [
    /\bvanguard\b/i,
    /\bfidelity\b/i,
    /\bcharles\s+schwab\b/i,
    /\bschwab\s+brokerage\b/i,
    /\bwealthsimple\b/i,
    /\bquestrade\b/i,
    /\bbetterment\b/i,
    /\brobinhood\b/i,
    /\beq\s+bank\b/i,
    /\bmorgan\s+stanley\b/i,
    /\binteractive\s+brokers\b/i,
    /\btransfer\s+to\s+savings\b/i,
    /\bhigh\s+yield\s+savings\b/i,
    /\brrsp\b/i,
    /\btfsa\b/i,
    /\b401k\b/i,
    /\broth\s+ira\b/i
  ];

  var INCOME_KEYWORDS = [
    /\bpayroll\b/i, /\bdirect\s+dep(osit)?\b/i, /\bsalary\b/i, /\bwages\b/i,
    /\bgusto\b/i, /\badp\b/i, /\bpaychex\b/i, /\bworkday\b/i, /\brippling\b/i,
    /\bdeel\b/i, /\bceridian\b/i, /\bdayforce\b/i, /\bemployer\b/i,
    /\bcanada\s+child\s+benefit\b/i, /\bgst\/hst\b/i, /\btax\s+refund\b/i
  ];

  var KNOWN_SUBSCRIPTION_HINTS = [
    /\bnetflix\b/i, /\bspotify\b/i, /\bapple\.com\/bill\b/i, /\bicloud\b/i,
    /\byoutube\s*(premium|tv|music)?\b/i, /\bdisney\s*\+?\b/i, /\bhulu\b/i,
    /\b(max\.com|hbo\s*max|hbomax|warnermedia.*max)\b/i, /\bcrave\b/i, /\bparamount\b/i, /\bpeacock\b/i,
    /\bamazon\s+prime\b|\bprime\s+video\b/i, /\bopenai\b|\bchatgpt\b/i,
    /\banthropic\b|\bclaude\b/i, /\bgithub\b/i, /\badobe\b/i, /\bfigma\b/i,
    /\bnotion\b/i, /\bdropbox\b/i, /\bgoogle\s*(one|storage|workspace)\b/i,
    /\bmicrosoft\s*365\b|\bxbox\s+game\s+pass\b/i, /\bplaystation\b/i,
    /\bnyt\b|\bnew\s+york\s+times\b|\bwsj\b|\bsubstack\b|\bpatreon\b/i,
    /\bequinox\b|\bplanet\s+fitness\b|\bgoodlife\b|\bla\s+fitness\b|\bpeloton\b|\bstrava\b|\bwhoop\b/i,
    /\brogers\b|\bbell\s+(canada|mobility)\b|\btelus\b|\bfido\b|\bkoodo\b|\bshaw\b/i,
    /\bverizon\b|\bat&t\b|\bt-?mobile\b|\bcomcast\b|\bxfinity\b|\bspectrum\b|\bcox\b|\bstarlink\b/i,
    /\bgeico\b|\bprogressive\b|\bstate\s+farm\b|\blemonade\b|\bintact\s+ins\b|\btd\s+insurance\b/i,
    /\bcon\s+ed\b|\bpg&e\b|\bhydro\s+(one|quebec)\b|\bbc\s+hydro\b|\benbridge\b|\bduke\s+energy\b/i,
    /\brent\b|\bmortgage\b|\bproperty\s+mgmt\b|\bapartment\b|\bhoa\b/i,
    /\bdashpass\b|\buber\s+one\b|\binstacart\+?\b|\bcineplex\b|\baudible\b|\bkindle\b/i
  ];

  var AGGREGATOR_MERCHANTS = [
    "apple.com/bill", "apple", "paypal", "google", "amazon", "amzn mktp"
  ];

  var CATEGORY_RULES = [
    { cat: "Housing & Utilities", re: /\b(rent|mortgage|apartment|property|hoa|hydro|enbridge|pg&e|con\s?ed|duke\s+energy|electric|water\s+util|gas\s+bill|xfinity|comcast|spectrum|rogers|bell\s+|telus|fido|koodo|verizon|t-?mobile|at&t|starlink|internet|insurance|geico|progressive|state\s+farm|lemonade|intact)\b/i },
    { cat: "Subscriptions & Software", re: /\b(netflix|spotify|apple\.com\/bill|icloud|youtube|disney|hulu|crave|hbo|max\.com|paramount|peacock|amazon\s+prime|openai|chatgpt|anthropic|claude|github|adobe|notion|dropbox|google\s+one|microsoft|nytimes|substack|patreon|peloton|strava|whoop|audible|dashpass|uber\s+one|cineplex)\b/i },
    { cat: "Transport & Gas", re: /\b(shell|chevron|exxon|mobil|bp\b|esso|petro-?canada|ultramar|sunoco|circle\s+k|gas\b|fuel|uber\b|lyft|transit|metro\s+(transit|north|rail|station|card)|metrocard|presto|ttc\b|stm\b|mta\b|bart\b|parking|toll|ezpass|407\s+etr|auto\s+repair|jiffy\s+lube)\b/i },
    { cat: "Groceries", re: /\b(trader\s+joe|whole\s+foods|kroger|safeway|publix|aldi|wegmans|heb|h-e-b|costco|sprouts|loblaws|no\s+frills|metro(?!\s+(transit|north|rail|station|card|pcs|by\s+t-?mobile))\s+|sobeys|freshco|farm\s+boy|food\s+basics|real\s+canadian\s+superstore|save-on-foods|iga\b|t&t\s+supermarket|walmart\s+supercenter|grocery|market)\b/i },
    { cat: "Dining & Coffee", re: /\b(starbucks|tim\s+hortons|dunkin|blue\s+bottle|philz|peets|coffee|cafe|bakery|chipotle|sweetgreen|cava|panera|mcdonald|chick-fil-a|shake\s+shack|wendy|subway|domino|pizza|sushi|ramen|thai|taco|burger|restaurant|bistro|grill|bar\s+&|pub\b|doordash|ubereats|uber\s+eats|skip\s*the\s*dishes|grubhub)\b/i },
    { cat: "Health & Fitness", re: /\b(cvs|walgreens|shoppers\s+drug|rexall|pharmacy|rite\s+aid|equinox|planet\s+fitness|goodlife|la\s+fitness|ymca|gym|fitness|dental|dentist|clinic|medical|hospital|optometr|therapy|doctor|labcorp)\b/i },
    { cat: "Travel", re: /\b(air\s+canada|westjet|united\s+air|delta\s+air|american\s+air|southwest|jetblue|alaska\s+air|porter\s+air|airbnb|marriott|hilton|hyatt|expedia|booking\.com|hotel|resort|hertz|enterprise\s+rent|avis)\b/i },
    { cat: "Shopping", re: /\b(amazon|amzn|target|walmart|best\s+buy|apple\s+store|ikea|home\s+depot|lowe'?s|canadian\s+tire|winners|marshalls|uniqlo|zara|h&m|nike|lululemon|sephora|ulta|indigo|etsy|shopify|ebay|nordstrom)\b/i }
  ];

  var CANADIAN_BANK_HINTS = /\b(td\s+canada|rbc|royal\s+bank|scotiabank|bmo|bank\s+of\s+montreal|cibc|desjardins|tangerine|simplii|wealthsimple|interac|e-?transfer|chequing|tim\s+hortons|loblaws|no\s+frills|shoppers\s+drug|petro-?canada|rogers|telus|bell\s+canada|hydro\s+quebec|bc\s+hydro|enbridge|crave)\b/i;

  function detectDelimiter(text) {
    var lines = text.split(/\r\n|\r|\n/).filter(function (l) { return l.trim().length > 0; }).slice(0, 15);
    if (!lines.length) return ",";
    var candidates = [",", ";", "\t"];
    var bestDelim = ",";
    var bestScore = -1;

    for (var c = 0; c < candidates.length; c++) {
      var d = candidates[c];
      var counts = [];
      for (var i = 0; i < lines.length; i++) {
        var inQ = false;
        var cnt = 0;
        var line = lines[i];
        for (var j = 0; j < line.length; j++) {
          var ch = line[j];
          if (ch === '"') {
            if (inQ && line[j + 1] === '"') { j++; }
            else { inQ = !inQ; }
          } else if (ch === d && !inQ) {
            cnt++;
          }
        }
        counts.push(cnt);
      }
      var nonZero = counts.filter(function (x) { return x > 0; });
      if (!nonZero.length) continue;
      var mean = nonZero.reduce(function (a, b) { return a + b; }, 0) / nonZero.length;
      var variance = nonZero.reduce(function (a, b) { return a + Math.pow(b - mean, 2); }, 0) / nonZero.length;
      // Favor delimiters that appear consistently on most rows with >= 2 separators
      var coverage = nonZero.length / lines.length;
      var score = (coverage * 100) + Math.min(mean, 12) * 3 - (variance * 5);
      if (score > bestScore) {
        bestScore = score;
        bestDelim = d;
      }
    }
    return bestDelim;
  }

  function parseCSVText(rawText) {
    if (typeof rawText !== "string") return { delimiter: ",", rows: [] };
    if (rawText.length > MAX_FILE_BYTES) {
      throw new Error("File is larger than the 15 MB browser safety limit. Try exporting a 3-to-12 month range.");
    }
    var text = rawText.replace(/^\uFEFF/, "");
    var delim = detectDelimiter(text);
    var rows = [];
    var row = [];
    var field = "";
    var inQuotes = false;
    var i = 0;
    var len = text.length;

    while (i < len) {
      var ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < len && text[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          } else {
            inQuotes = false;
            i++;
            continue;
          }
        } else {
          field += ch;
          i++;
          continue;
        }
      } else {
        if (ch === '"' && field.length === 0) {
          inQuotes = true;
          i++;
          continue;
        }
        if (ch === delim) {
          row.push(field.trim());
          field = "";
          i++;
          continue;
        }
        if (ch === "\r" || ch === "\n") {
          row.push(field.trim());
          field = "";
          if (row.some(function (cell) { return cell !== ""; })) {
            rows.push(row);
            if (rows.length >= MAX_ROWS) break;
          }
          row = [];
          if (ch === "\r" && text[i + 1] === "\n") i += 2;
          else i++;
          continue;
        }
        field += ch;
        i++;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field.trim());
      if (row.some(function (cell) { return cell !== ""; }) && rows.length < MAX_ROWS) {
        rows.push(row);
      }
    }
    return { delimiter: delim, rows: rows };
  }

  function parseAmount(raw) {
    if (raw == null) return NaN;
    var s = String(raw).replace(/[\u00A0\u202F\s]/g, "").trim();
    if (!s || s === "-" || s === "--") return NaN;

    var neg = false;
    if (/^\(.*\)$/.test(s)) {
      neg = true;
      s = s.slice(1, -1);
    }
    if (/DR$/i.test(s)) {
      neg = true;
      s = s.replace(/DR$/i, "");
    } else if (/CR$/i.test(s)) {
      s = s.replace(/CR$/i, "");
    }
    if (s.endsWith("-")) {
      neg = true;
      s = s.slice(0, -1);
    }
    // Strip currency prefix/suffix both before and after sign (handles "$-50.00" and "1 234,56 €")
    s = s.replace(/^(CA\$|US\$|CAD|USD|C\$|\$|€|£)/i, "").replace(/(CAD|USD|EUR|GBP|\$|€|£)$/i, "");
    if (s.startsWith("-")) {
      neg = true;
      s = s.slice(1);
    } else if (s.startsWith("+")) {
      s = s.slice(1);
    }
    s = s.replace(/^(CA\$|US\$|CAD|USD|C\$|\$|€|£)/i, "").replace(/(CAD|USD|EUR|GBP|\$|€|£)$/i, "");
    if (!s) return NaN;

    var lastDot = s.lastIndexOf(".");
    var lastComma = s.lastIndexOf(",");
    if (lastComma > -1 && lastDot > -1) {
      if (lastComma > lastDot) {
        // European / French-CA: 1.234,56
        s = s.replace(/\./g, "").replace(",", ".");
      } else {
        // US/CA: 1,234.56
        s = s.replace(/,/g, "");
      }
    } else if (lastComma > -1) {
      // Single comma: check if 2 decimal digits follow (123,45) or thousands (1,234)
      var decimals = s.length - lastComma - 1;
      if (decimals === 2 || decimals === 1) {
        s = s.replace(",", ".");
      } else {
        s = s.replace(/,/g, "");
      }
    }

    if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
    var val = parseFloat(s);
    if (!isFinite(val)) return NaN;
    return neg ? -val : val;
  }

  function inferDateOrder(dateStrings, preferDMY) {
    var sawFirstGT12 = false;
    var sawSecondGT12 = false;
    for (var i = 0; i < dateStrings.length; i++) {
      var s = String(dateStrings[i] || "").trim();
      var m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
      if (!m) continue;
      var a = parseInt(m[1], 10);
      var b = parseInt(m[2], 10);
      if (a > 12 && b <= 12) sawFirstGT12 = true;
      if (b > 12 && a <= 12) sawSecondGT12 = true;
    }
    if (sawFirstGT12 && !sawSecondGT12) return { order: "DMY", ambiguous: false };
    if (sawSecondGT12 && !sawFirstGT12) return { order: "MDY", ambiguous: false };
    return { order: preferDMY ? "DMY" : "MDY", ambiguous: true };
  }

  function parseDate(raw, order) {
    if (!raw) return null;
    var s = String(raw).trim().replace(/^"(.*)"$/, "$1");
    if (!s) return null;

    // Strip trailing time component if present
    s = s.replace(/[T\s]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/i, "").trim();

    // YYYY-MM-DD or YYYY/MM/DD
    var m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (m) {
      return makeSafeDate(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10));
    }

    // YYYYMMDD
    m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) {
      return makeSafeDate(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10));
    }

    // DD-MMM-YYYY or DD MMM YYYY
    m = s.match(/^(\d{1,2})[\s\-\/]([A-Za-z]{3,9})[\s\-\/,]+(\d{2,4})$/);
    if (m) {
      var mo = MONTH_MAP[m[2].toLowerCase()];
      if (mo) {
        var yr = normalizeYear(parseInt(m[3], 10));
        return makeSafeDate(yr, mo, parseInt(m[1], 10));
      }
    }

    // MMM DD, YYYY or MMM DD YYYY
    m = s.match(/^([A-Za-z]{3,9})[\s\-\/]+(\d{1,2})[\s,\/\-]+(\d{2,4})$/);
    if (m) {
      var mo2 = MONTH_MAP[m[1].toLowerCase()];
      if (mo2) {
        var yr2 = normalizeYear(parseInt(m[3], 10));
        return makeSafeDate(yr2, mo2, parseInt(m[2], 10));
      }
    }

    // Numeric D/M/Y or M/D/Y
    m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
    if (m) {
      var p1 = parseInt(m[1], 10);
      var p2 = parseInt(m[2], 10);
      var yr3 = normalizeYear(parseInt(m[3], 10));
      var month, day;
      if (p1 > 12 && p2 <= 12) { day = p1; month = p2; }
      else if (p2 > 12 && p1 <= 12) { month = p1; day = p2; }
      else if (order === "DMY") { day = p1; month = p2; }
      else { month = p1; day = p2; }
      return makeSafeDate(yr3, month, day);
    }

    return null;
  }

  function normalizeYear(y) {
    if (y >= 100) return y;
    return y >= 70 ? 1900 + y : 2000 + y;
  }

  function makeSafeDate(y, m, d) {
    if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
    var dt = new Date(y, m - 1, d, 12, 0, 0, 0);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  function formatISODate(dt) {
    var y = dt.getFullYear();
    var m = String(dt.getMonth() + 1).padStart(2, "0");
    var d = String(dt.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + d;
  }

  function detectWellsFargoHeaderless(rows) {
    if (!rows.length) return false;
    var r0 = rows[0];
    if (r0.length !== 5) return false;
    var dOk = parseDate(r0[0], "MDY") !== null;
    var aOk = !isNaN(parseAmount(r0[1]));
    var starOk = r0[2] === "*" || r0[2] === "";
    var descOk = r0[4] && r0[4].length > 1;
    return dOk && aOk && starOk && descOk;
  }

  function scoreHeaderRow(row) {
    if (!row || row.length < 3) return -10;
    var joined = row.map(function (c) { return String(c || "").toLowerCase().trim(); });
    var score = 0;
    var hasDate = false;
    var hasDesc = false;
    var hasAmt = false;
    for (var i = 0; i < joined.length; i++) {
      var h = joined[i];
      if (/^(transaction\s*)?date$|^posting\s*date$|^posted\s*date$|^date\s*posted$/.test(h)) { score += 5; hasDate = true; }
      else if (/date/.test(h)) { score += 2; hasDate = true; }
      if (/^(description|merchant|payee|name|details|memo|transaction\s*description|description\s*1)$/.test(h)) { score += 5; hasDesc = true; }
      else if (/desc|merch|payee|detail/.test(h)) { score += 2; hasDesc = true; }
      if (/^(amount|debit|credit|outflow|inflow|withdrawal|deposit|cad\$|usd\$|transaction\s*amount)$/.test(h)) { score += 5; hasAmt = true; }
      else if (/amount|debit|credit|outflow|inflow|withdraw|deposit/.test(h)) { score += 2; hasAmt = true; }
      if (/^(category|type|transaction\s*type|status|account|currency|balance)$/.test(h)) { score += 2; }
    }
    if (!hasDate || !hasAmt) score -= 8;
    if (hasDate && hasDesc && hasAmt) score += 6;
    return score;
  }

  function mapColumns(headers) {
    var norm = headers.map(function (h) { return String(h || "").toLowerCase().trim(); });
    function findCol(exactList, partialRegex, excludeIdx) {
      for (var e = 0; e < exactList.length; e++) {
        for (var i = 0; i < norm.length; i++) {
          if (excludeIdx && excludeIdx.indexOf(i) !== -1) continue;
          if (norm[i] === exactList[e]) return i;
        }
      }
      if (partialRegex) {
        for (var j = 0; j < norm.length; j++) {
          if (excludeIdx && excludeIdx.indexOf(j) !== -1) continue;
          if (partialRegex.test(norm[j])) return j;
        }
      }
      return -1;
    }

    var dateCol = findCol(["transaction date", "date", "posting date", "posted date", "date posted"], /date/);
    var descCol = findCol(["description", "merchant", "payee", "name", "description 1", "transaction description", "details"], /desc|merch|payee|detail/);
    var desc2Col = findCol(["description 2", "memo", "extended details", "notes"], /description\s*2|memo|note/, [descCol]);
    var amountCol = findCol(["amount", "transaction amount", "cad$", "usd$"], /amount|cad\$|usd\$/);
    var debitCol = findCol(["debit", "outflow", "withdrawal", "withdrawals", "money out", "charge"], /debit|outflow|withdraw/);
    var creditCol = findCol(["credit", "inflow", "deposit", "deposits", "money in"], /credit|inflow|deposit/);
    var typeCol = findCol(["transaction type", "type"], /^type$|transaction\s*type/);
    var catCol = findCol(["category", "category group"], /category/);
    var statusCol = findCol(["status", "state"], /status/);
    var currencyCol = findCol(["currency", "curr"], /currency/);
    var accountCol = findCol(["account", "account type", "account name", "card"], /account/);

    return {
      dateCol: dateCol,
      descCol: descCol,
      desc2Col: desc2Col,
      amountCol: amountCol,
      debitCol: debitCol,
      creditCol: creditCol,
      typeCol: typeCol,
      catCol: catCol,
      statusCol: statusCol,
      currencyCol: currencyCol,
      accountCol: accountCol
    };
  }

  function normalizeMerchant(rawDesc) {
    var s = String(rawDesc || "").trim();
    if (!s) return "Unknown Merchant";

    // Clean common POS / payment processor prefixes
    s = s.replace(/^(SQ\s*\*|TST\*\s*|PAYPAL\s*\*|SP\s+|PP\*|POS\s+(PURCHASE|DEBIT)\s*[-:]?\s*|DEBIT\s+CARD\s+PURCHASE\s*[-:]?\s*|CHECKCARD\s+\d{4}\s+|RECURRING\s+PAYMENT\s+AUTHORIZED\s+ON\s+\d{2}\/\d{2}\s+)/i, "");
    // Remove phone numbers, card suffixes, store numbers, dates
    s = s.replace(/\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/g, " ");
    s = s.replace(/#\s*[A-Z0-9-]+/gi, " ");
    s = s.replace(/\b\d{4,}\b/g, " ");
    s = s.replace(/\b\d{2}\/\d{2}(\/\d{2,4})?\b/g, " ");
    // Remove trailing US state / Canadian province + country codes
    s = s.replace(/\s+(US|USA|CA|CAN|ON|BC|QC|AB|MB|SK|NS|NY|TX|FL|IL|WA|MA|CO|GA|NC|VA|PA|OH|MI|NJ|AZ|OR)\s*$/i, "");
    s = s.replace(/\s+(SAN FRANCISCO|NEW YORK|SEATTLE|TORONTO|VANCOUVER|MONTREAL|CALGARY|OTTAWA|AUSTIN|CHICAGO|LOS ANGELES|BOSTON|MIAMI|ATLANTA)\s*$/i, "");
    s = s.replace(/[*_]+/g, " ").replace(/\s{2,}/g, " ").trim();

    if (!s) return String(rawDesc || "").trim().slice(0, 40) || "Unknown Merchant";

    // Canonicalize major known brands
    var lower = s.toLowerCase();
    if (/apple\.com\/bill|itunes\.com\/bill/.test(lower)) return "Apple.com/Bill";
    if (/amazon\s+prime|prime\s+video/.test(lower)) return "Amazon Prime";
    if (/amzn\s*mktp|amazon\.com|amazon\.ca/.test(lower)) return "Amazon";
    if (/netflix/.test(lower)) return "Netflix";
    if (/spotify/.test(lower)) return "Spotify";
    if (/openai|chatgpt/.test(lower)) return "ChatGPT / OpenAI";
    if (/anthropic|claude\.ai/.test(lower)) return "Claude / Anthropic";
    if (/uber\s*eats/.test(lower)) return "Uber Eats";
    if (/doordash/.test(lower)) return "DoorDash";
    if (/starbucks/.test(lower)) return "Starbucks";
    if (/tim\s+hortons/.test(lower)) return "Tim Hortons";
    if (/trader\s+joe/.test(lower)) return "Trader Joe's";
    if (/whole\s+foods/.test(lower)) return "Whole Foods";
    if (/costco/.test(lower)) return "Costco";
    if (/loblaws/.test(lower)) return "Loblaws";
    if (/shoppers\s+drug/.test(lower)) return "Shoppers Drug Mart";
    if (/rogers\b/.test(lower)) return "Rogers";
    if (/bell\s+(canada|mobility)/.test(lower)) return "Bell";
    if (/telus\b/.test(lower)) return "Telus";
    if (/verizon/.test(lower)) return "Verizon";
    if (/t-?mobile/.test(lower)) return "T-Mobile";
    if (/xfinity|comcast/.test(lower)) return "Xfinity";
    if (/youtube/.test(lower)) return "YouTube";
    if (/disney/.test(lower)) return "Disney+";
    if (/crave/.test(lower)) return "Crave";
    if (/wealthsimple/.test(lower)) return "Wealthsimple";
    if (/vanguard/.test(lower)) return "Vanguard";
    if (/fidelity/.test(lower)) return "Fidelity";

    // Title-case clean uppercase strings
    if (s === s.toUpperCase() && s.length > 3) {
      s = s.toLowerCase().replace(/\b([a-z])/g, function (_, ch) { return ch.toUpperCase(); });
    }
    return s.slice(0, 48);
  }

  function isRefundCreditRow(desc, csvCat, csvType) {
    if (/\b(return|refund|reversal|chargeback|cashback|rebate)\b/i.test((csvType || "") + " " + (desc || ""))) return true;
    var combined = (desc || "") + " " + (csvCat || "");
    if (INCOME_KEYWORDS.some(function (re) { return re.test(combined); })) return false;
    for (var i = 0; i < CATEGORY_RULES.length; i++) {
      if (CATEGORY_RULES[i].re.test(combined)) return true;
    }
    return false;
  }

  function classifyCategory(desc, csvCat, amount, csvType) {
    if (amount > 0) {
      if (isRefundCreditRow(desc, csvCat, csvType)) return "Refund / Credit";
      return "Income";
    }
    var combined = (desc || "") + " " + (csvCat || "");
    for (var i = 0; i < CATEGORY_RULES.length; i++) {
      if (CATEGORY_RULES[i].re.test(combined)) return CATEGORY_RULES[i].cat;
    }
    if (csvCat && !/^(uncategorized|other|general|misc|debit|credit|sale|purchase)$/i.test(csvCat.trim())) {
      return csvCat.trim().slice(0, 28);
    }
    return "Other Spending";
  }

  function detectCurrencyForFile(fileName, headers, sampleDescs) {
    var joined = (fileName || "") + " " + headers.join(" ") + " " + sampleDescs.slice(0, 40).join(" ");
    if (/\bUSD\b|US\$/.test(headers.join(" ")) && !/\bCAD\b|CA\$/.test(headers.join(" "))) {
      return "USD";
    }
    if (/\bCAD\b|CA\$/.test(headers.join(" ")) || CANADIAN_BANK_HINTS.test(joined)) {
      return "CAD";
    }
    return "USD";
  }

  function decodeXmlEntities(s) {
    return String(s || "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'");
  }

  function isOFXContent(fileName, text) {
    if (/\.(ofx|qfx|qbo)$/i.test(fileName || "")) return true;
    var head = String(text || "").slice(0, 2000);
    return /<OFX>|OFXHEADER:|<STMTTRN>/i.test(head);
  }

  function extractOFXTag(block, tag) {
    var reXml = new RegExp("<" + tag + ">\\s*([^<]*?)\\s*</" + tag + ">", "i");
    var m = block.match(reXml);
    if (m) return decodeXmlEntities(m[1].trim());
    var reSgml = new RegExp("<" + tag + ">([^<\\r\\n]+)", "i");
    var m2 = block.match(reSgml);
    return m2 ? decodeXmlEntities(m2[1].trim()) : "";
  }

  function parseOFXDate(raw) {
    var s = String(raw || "").trim();
    var m = s.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!m) return null;
    var y = parseInt(m[1], 10);
    var mo = parseInt(m[2], 10);
    var d = parseInt(m[3], 10);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var dt = new Date(y, mo - 1, d, 12, 0, 0, 0);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  function parseOFXText(fileObj) {
    var text = String(fileObj.text || "");
    if (text.length > MAX_FILE_BYTES) {
      throw new Error("File is larger than the 15 MB browser safety limit. Try exporting a 3-to-12 month range.");
    }
    var curMatch = text.match(/<CURDEF>\s*([A-Z]{3})/i);
    var declaredCurr = curMatch ? curMatch[1].toUpperCase() : "";
    var blocks = text.split(/<STMTTRN>/i).slice(1);
    if (!blocks.length) {
      throw new Error("No transactions found inside " + (fileObj.name || "this OFX/QFX file") + ".");
    }
    var rawTxns = [];
    var skippedZero = 0;
    var sampleDescs = [];
    for (var i = 0; i < blocks.length && rawTxns.length < MAX_ROWS; i++) {
      var chunk = blocks[i].split(/<\/STMTTRN>/i)[0];
      var dt = parseOFXDate(extractOFXTag(chunk, "DTPOSTED"));
      if (!dt) continue;
      var amt = parseAmount(extractOFXTag(chunk, "TRNAMT"));
      if (isNaN(amt)) continue;
      if (Math.abs(amt) < 0.005) { skippedZero++; continue; }
      var name = extractOFXTag(chunk, "NAME");
      var memo = extractOFXTag(chunk, "MEMO");
      var rawDesc = name;
      if (memo) {
        if (!rawDesc) rawDesc = memo;
        else if (rawDesc.toLowerCase().indexOf(memo.toLowerCase()) === -1 && memo.toLowerCase().indexOf(rawDesc.toLowerCase()) === -1) {
          rawDesc = (rawDesc + " " + memo).trim();
        } else if (memo.length > rawDesc.length) {
          rawDesc = memo;
        }
      }
      if (!rawDesc) rawDesc = "Transaction";
      sampleDescs.push(rawDesc);
      rawTxns.push({
        id: (fileObj.id || "f0") + "_" + i,
        fileId: fileObj.id || "f0",
        fileName: fileObj.name || "statement.qfx",
        date: dt,
        isoDate: formatISODate(dt),
        rawDesc: rawDesc,
        merchant: normalizeMerchant(rawDesc),
        amount: amt,
        usedSplitCols: true,
        csvCategory: "",
        csvType: extractOFXTag(chunk, "TRNTYPE"),
        currency: (declaredCurr === "CAD" || declaredCurr === "USD") ? declaredCurr : ""
      });
    }
    var detectedCurrency = (declaredCurr === "CAD" || declaredCurr === "USD")
      ? declaredCurr
      : detectCurrencyForFile(fileObj.name, [], sampleDescs.slice(0, 60));
    for (var j = 0; j < rawTxns.length; j++) {
      if (!rawTxns[j].currency) rawTxns[j].currency = detectedCurrency;
    }
    return {
      fileId: fileObj.id || "f0",
      fileName: fileObj.name || "statement.qfx",
      delimiter: "OFX",
      transactions: rawTxns,
      currency: detectedCurrency,
      detectedSignMode: "checking",
      effectiveSignMode: "checking",
      dateOrder: "ISO",
      dateAmbiguous: false,
      skippedPending: 0,
      skippedZero: skippedZero
    };
  }

  function parseSingleFile(fileObj, options) {
    options = options || {};
    if (isOFXContent(fileObj.name, fileObj.text)) {
      return parseOFXText(fileObj);
    }
    var parsed = parseCSVText(fileObj.text || "");
    var rows = parsed.rows;
    if (!rows.length) {
      return { fileName: fileObj.name || "statement.csv", transactions: [], currency: "USD", signMode: "checking", dateOrder: "MDY", dateAmbiguous: false, skippedPending: 0, skippedZero: 0 };
    }

    var isWF = detectWellsFargoHeaderless(rows);
    var headerIdx = -1;
    var headers = [];
    var cols;
    var dataRows;

    if (isWF) {
      headers = ["Date", "Amount", "Flag", "Check", "Description"];
      cols = { dateCol: 0, descCol: 4, desc2Col: -1, amountCol: 1, debitCol: -1, creditCol: -1, typeCol: -1, catCol: -1, statusCol: -1, currencyCol: -1, accountCol: -1 };
      dataRows = rows;
    } else {
      var bestScore = -999;
      var scanLimit = Math.min(25, rows.length);
      for (var i = 0; i < scanLimit; i++) {
        var sc = scoreHeaderRow(rows[i]);
        if (sc > bestScore) {
          bestScore = sc;
          headerIdx = i;
        }
      }
      if (headerIdx === -1 || bestScore < 2) {
        throw new Error("Could not find Date, Description, and Amount columns in " + (fileObj.name || "this CSV") + ". Make sure it is a transaction export.");
      }
      headers = rows[headerIdx];
      cols = mapColumns(headers);
      dataRows = rows.slice(headerIdx + 1);
    }

    if (cols.dateCol === -1 || (cols.amountCol === -1 && cols.debitCol === -1 && cols.creditCol === -1)) {
      throw new Error("Missing required Date or Amount columns in " + (fileObj.name || "this CSV") + ".");
    }

    var sampleDescs = dataRows.slice(0, 60).map(function (r) {
      return ((cols.descCol >= 0 ? r[cols.descCol] : "") + " " + (cols.desc2Col >= 0 ? r[cols.desc2Col] : "")).trim();
    });
    var detectedCurrency = detectCurrencyForFile(fileObj.name, headers, sampleDescs);
    var dateRawList = dataRows.map(function (r) { return r[cols.dateCol]; });
    var dateInfo = inferDateOrder(dateRawList, detectedCurrency === "CAD" && parsed.delimiter === ";");
    var effectiveDateOrder = (options.dateOrder && options.dateOrder !== "auto") ? options.dateOrder : dateInfo.order;

    var rawTxns = [];
    var skippedPending = 0;
    var skippedZero = 0;

    for (var rIdx = 0; rIdx < dataRows.length; rIdx++) {
      var r = dataRows[rIdx];
      if (!r || r.length < 2) continue;

      if (cols.statusCol >= 0) {
        var st = String(r[cols.statusCol] || "").toLowerCase();
        if (st.indexOf("pending") !== -1 || st.indexOf("declined") !== -1 || st.indexOf("void") !== -1) {
          skippedPending++;
          continue;
        }
      }

      var dt = parseDate(r[cols.dateCol], effectiveDateOrder);
      if (!dt) continue;

      var desc1 = cols.descCol >= 0 ? String(r[cols.descCol] || "").trim() : "";
      var desc2 = cols.desc2Col >= 0 ? String(r[cols.desc2Col] || "").trim() : "";
      var rawDesc = desc2 && desc2.toLowerCase() !== desc1.toLowerCase() ? (desc1 + " " + desc2).trim() : desc1;
      if (!rawDesc) rawDesc = "Transaction";

      var amt = NaN;
      var usedSplitCols = false;
      if (cols.debitCol >= 0 || cols.creditCol >= 0) {
        var dVal = cols.debitCol >= 0 ? parseAmount(r[cols.debitCol]) : NaN;
        var cVal = cols.creditCol >= 0 ? parseAmount(r[cols.creditCol]) : NaN;
        if (!isNaN(dVal) || !isNaN(cVal)) {
          var debitMag = isNaN(dVal) ? 0 : Math.abs(dVal);
          var creditMag = isNaN(cVal) ? 0 : Math.abs(cVal);
          amt = creditMag - debitMag;
          usedSplitCols = true;
        }
      }
      if (isNaN(amt) && cols.amountCol >= 0) {
        amt = parseAmount(r[cols.amountCol]);
        if (!isNaN(amt) && cols.typeCol >= 0) {
          var tStr = String(r[cols.typeCol] || "").toLowerCase();
          if (tStr === "debit" || tStr === "sale" || tStr === "purchase") {
            amt = -Math.abs(amt);
          } else if (tStr === "credit" || tStr === "deposit") {
            amt = Math.abs(amt);
          }
        }
      }

      if (isNaN(amt)) continue;
      if (Math.abs(amt) < 0.005) {
        skippedZero++;
        continue;
      }

      var rowCurr = detectedCurrency;
      if (cols.currencyCol >= 0 && r[cols.currencyCol]) {
        var rc = String(r[cols.currencyCol]).toUpperCase().trim();
        if (rc === "CAD" || rc === "USD") rowCurr = rc;
      }

      rawTxns.push({
        id: (fileObj.id || "f0") + "_" + rIdx,
        fileId: fileObj.id || "f0",
        fileName: fileObj.name || "statement.csv",
        date: dt,
        isoDate: formatISODate(dt),
        rawDesc: rawDesc,
        merchant: normalizeMerchant(rawDesc),
        amount: amt,
        usedSplitCols: usedSplitCols,
        csvCategory: cols.catCol >= 0 ? String(r[cols.catCol] || "").trim() : "",
        csvType: cols.typeCol >= 0 ? String(r[cols.typeCol] || "").trim() : "",
        currency: rowCurr
      });
    }

    // Deterministic sign-convention detection (Credit Card exports where charges are POSITIVE)
    var detectedSignMode = "checking";
    var hasSplit = rawTxns.some(function (t) { return t.usedSplitCols; });
    if (!hasSplit && rawTxns.length >= 3) {
      var posCount = 0;
      var negPaymentHits = 0;
      var posRetailHits = 0;
      var posIncomeHits = 0;
      for (var k = 0; k < rawTxns.length; k++) {
        var t = rawTxns[k];
        if (t.amount > 0) {
          posCount++;
          if (INCOME_KEYWORDS.some(function (re) { return re.test(t.rawDesc); })) {
            posIncomeHits++;
          } else {
            posRetailHits++;
          }
        } else if (t.amount < 0) {
          if (TRANSFER_PATTERNS.some(function (re) { return re.test(t.rawDesc); }) || /payment|autopay|thank you/i.test(t.rawDesc)) {
            negPaymentHits++;
          }
        }
      }
      var posRatio = posCount / rawTxns.length;
      var headerStr = headers.join(" ").toLowerCase() + " " + (fileObj.name || "").toLowerCase();
      var looksAmexOrCard = /amex|american\s*express|card\s*member|credit\s*card|visa|mastercard/.test(headerStr);
      var knownMerchantPosHits = rawTxns.filter(function (t) {
        return t.amount > 0 && (
          KNOWN_SUBSCRIPTION_HINTS.some(function (re) { return re.test(t.rawDesc); }) ||
          CATEGORY_RULES.some(function (r) { return r.re.test(t.rawDesc); })
        );
      }).length;
      if (posIncomeHits === 0 && (
        (posRatio >= 0.65 && (negPaymentHits >= 1 || looksAmexOrCard)) ||
        (posRatio >= 0.78 && posRetailHits >= 4) ||
        (posRatio >= 0.8 && posRetailHits >= 3 && knownMerchantPosHits >= 2)
      )) {
        detectedSignMode = "credit_card_flipped";
      }
    }

    var effectiveSignMode = (options.signMode && options.signMode !== "auto") ? options.signMode : detectedSignMode;
    if (effectiveSignMode === "credit_card_flipped") {
      for (var sIdx = 0; sIdx < rawTxns.length; sIdx++) {
        if (!rawTxns[sIdx].usedSplitCols) {
          rawTxns[sIdx].amount = -rawTxns[sIdx].amount;
        }
      }
    }

    return {
      fileId: fileObj.id || "f0",
      fileName: fileObj.name || "statement.csv",
      delimiter: parsed.delimiter,
      transactions: rawTxns,
      currency: detectedCurrency,
      detectedSignMode: detectedSignMode,
      effectiveSignMode: effectiveSignMode,
      dateOrder: effectiveDateOrder,
      dateAmbiguous: dateInfo.ambiguous,
      skippedPending: skippedPending,
      skippedZero: skippedZero
    };
  }

  function isTransferRow(t) {
    if (/\b(rent|mortgage|utility|electric|hydro|gas|water|internet|insurance|landlord|tuition|tax)\b/i.test(t.rawDesc)) {
      return false;
    }
    if (/\b(transfer|credit\s*card\s*payment)\b/i.test(t.csvCategory) && !/rent|utility|subscription/i.test(t.csvCategory)) {
      return true;
    }
    for (var i = 0; i < TRANSFER_PATTERNS.length; i++) {
      if (TRANSFER_PATTERNS[i].test(t.rawDesc)) return true;
    }
    return false;
  }

  function isInvestingRow(t) {
    if (/\b(invest|savings|brokerage|rrsp|tfsa|401k)\b/i.test(t.csvCategory)) return true;
    for (var i = 0; i < INVESTING_PATTERNS.length; i++) {
      if (INVESTING_PATTERNS[i].test(t.rawDesc)) return true;
    }
    return false;
  }

  function isReviewP2PRow(t) {
    for (var i = 0; i < REVIEW_P2P_PATTERNS.length; i++) {
      if (REVIEW_P2P_PATTERNS[i].test(t.rawDesc)) return true;
    }
    return false;
  }

  function median(nums) {
    if (!nums.length) return 0;
    var sorted = nums.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function daysBetween(d1, d2) {
    return Math.round(Math.abs(d2.getTime() - d1.getTime()) / 86400000);
  }

  function makeRecurringKey(t) {
    var mLower = t.merchant.toLowerCase();
    var isAgg = AGGREGATOR_MERCHANTS.some(function (a) { return mLower.indexOf(a) !== -1; });
    if (!isAgg) return mLower;
    // Bucket aggregators by coarse amount band so $2.99 iCloud+ and $10.99 Apple Music stay separate
    var absAmt = Math.abs(t.amount);
    var band = absAmt < 15 ? Math.round(absAmt / 2) * 2 : Math.round(absAmt / (absAmt * 0.15));
    return mLower + "::" + band;
  }

  function analyzeStatements(files, options) {
    options = options || {};
    var fxUsdToCad = Number(options.fxUsdToCad) > 0 ? Number(options.fxUsdToCad) : 1.40;
    var targetCurrency = options.targetCurrency || "auto";
    var manualOverrides = options.excludedOverrides || {}; // { txnId: true (force exclude) | false (force include) }
    var savingsGoalMonthly = Math.max(0, Number(options.savingsGoalMonthly) || 0);

    var fileMeta = [];
    var allTxns = [];
    for (var f = 0; f < files.length; f++) {
      var res = parseSingleFile({
        id: files[f].id || ("f" + f),
        name: files[f].name || ("statement_" + (f + 1) + ".csv"),
        text: files[f].text || ""
      }, options);
      fileMeta.push(res);
      for (var t = 0; t < res.transactions.length; t++) {
        allTxns.push(res.transactions[t]);
      }
    }

    // Currency reconciliation
    var currenciesFound = {};
    allTxns.forEach(function (t) { currenciesFound[t.currency] = true; });
    var currencyList = Object.keys(currenciesFound);
    var hasMixedCurrencies = currencyList.length > 1;
    var displayCurrency = targetCurrency !== "auto" ? targetCurrency : (currencyList[0] || "USD");

    allTxns.forEach(function (t) {
      t.originalAmount = t.amount;
      if (t.currency === displayCurrency) {
        t.displayAmount = t.amount;
      } else if (t.currency === "USD" && displayCurrency === "CAD") {
        t.displayAmount = t.amount * fxUsdToCad;
      } else if (t.currency === "CAD" && displayCurrency === "USD") {
        t.displayAmount = t.amount / fxUsdToCad;
      } else {
        t.displayAmount = t.amount;
      }
    });

    // Sort chronologically
    allTxns.sort(function (a, b) { return a.date.getTime() - b.date.getTime(); });

    // Multi-CSV internal transfer pairing (opposite-sign identical amounts within +-3 days across different files)
    // Require at least one leg to resemble a transfer/payment and never pair payroll or everyday retail.
    var pairedTransferIds = {};
    var TRANSFER_PAIR_HINT = /\b(payment|autopay|epayment|transfer|e-?transfer|card|pmt|visa|mastercard|amex|chase|citi|discover|capital\s+one)\b/i;
    function canBeTransferLeg(tx) {
      if (INCOME_KEYWORDS.some(function (re) { return re.test(tx.rawDesc); })) return false;
      var c = classifyCategory(tx.rawDesc, tx.csvCategory, -Math.abs(tx.displayAmount), tx.csvType);
      if (c === "Groceries" || c === "Dining & Coffee") return false;
      return true;
    }
    if (files.length >= 2) {
      for (var i = 0; i < allTxns.length; i++) {
        if (pairedTransferIds[allTxns[i].id]) continue;
        if (!canBeTransferLeg(allTxns[i])) continue;
        for (var j = i + 1; j < allTxns.length; j++) {
          if (pairedTransferIds[allTxns[j].id]) continue;
          if (allTxns[i].fileId === allTxns[j].fileId) continue;
          if (allTxns[i].currency !== allTxns[j].currency) continue;
          if (daysBetween(allTxns[i].date, allTxns[j].date) > 3) break;
          if (!canBeTransferLeg(allTxns[j])) continue;
          if (Math.abs(allTxns[i].originalAmount + allTxns[j].originalAmount) < 0.01) {
            var hasHint = isTransferRow(allTxns[i]) || isTransferRow(allTxns[j]) ||
              TRANSFER_PAIR_HINT.test(allTxns[i].rawDesc) || TRANSFER_PAIR_HINT.test(allTxns[j].rawDesc);
            if (!hasHint) continue;
            pairedTransferIds[allTxns[i].id] = "Paired transfer across CSVs";
            pairedTransferIds[allTxns[j].id] = "Paired transfer across CSVs";
            break;
          }
        }
      }
    }

    // Refund pairing: exact opposite-sign same-merchant same-currency within 30 days
    var pairedRefundIds = {};
    for (var r1 = 0; r1 < allTxns.length; r1++) {
      if (pairedTransferIds[allTxns[r1].id] || pairedRefundIds[allTxns[r1].id]) continue;
      if (allTxns[r1].displayAmount >= 0) continue; // start from outflow
      for (var r2 = r1 + 1; r2 < allTxns.length; r2++) {
        if (pairedTransferIds[allTxns[r2].id] || pairedRefundIds[allTxns[r2].id]) continue;
        if (daysBetween(allTxns[r1].date, allTxns[r2].date) > 30) break;
        if (allTxns[r2].displayAmount > 0 &&
            allTxns[r1].currency === allTxns[r2].currency &&
            allTxns[r1].merchant === allTxns[r2].merchant &&
            Math.abs(allTxns[r1].originalAmount + allTxns[r2].originalAmount) < 0.01) {
          pairedRefundIds[allTxns[r1].id] = "Netted refund pair";
          pairedRefundIds[allTxns[r2].id] = "Netted refund pair";
          break;
        }
      }
    }

    var activeTxns = [];
    var excludedTxns = [];
    var investingTxns = [];
    var reviewP2PTxns = [];

    for (var idx = 0; idx < allTxns.length; idx++) {
      var tx = allTxns[idx];
      tx.category = classifyCategory(tx.rawDesc, tx.csvCategory, tx.displayAmount, tx.csvType);
      tx.reviewFlag = isReviewP2PRow(tx);

      var autoExcludeReason = null;
      if (pairedTransferIds[tx.id]) autoExcludeReason = pairedTransferIds[tx.id];
      else if (pairedRefundIds[tx.id]) autoExcludeReason = pairedRefundIds[tx.id];
      else if (tx.displayAmount < 0 && isInvestingRow(tx)) autoExcludeReason = "Savings / Investing";
      else if (isTransferRow(tx)) autoExcludeReason = "Transfer / Card Payment";

      var isExcluded = autoExcludeReason !== null;
      if (Object.prototype.hasOwnProperty.call(manualOverrides, tx.id)) {
        isExcluded = Boolean(manualOverrides[tx.id]);
      }

      tx.autoExcludeReason = autoExcludeReason;
      tx.excluded = isExcluded;

      if (autoExcludeReason === "Savings / Investing" && isExcluded) {
        investingTxns.push(tx);
        excludedTxns.push(tx);
      } else if (isExcluded) {
        excludedTxns.push(tx);
      } else {
        activeTxns.push(tx);
        if (tx.reviewFlag) reviewP2PTxns.push(tx);
      }
    }

    // Span calculation
    var minDate = allTxns.length ? allTxns[0].date : null;
    var maxDate = allTxns.length ? allTxns[allTxns.length - 1].date : null;
    var spanDays = (minDate && maxDate) ? Math.max(1, daysBetween(minDate, maxDate) + 1) : 30;
    var spanMonths = Math.max(1, spanDays / 30.4375);

    // Recurring outflows & possible single-hit subscriptions
    var outflowGroups = {};
    var inflowGroups = {};
    activeTxns.forEach(function (t) {
      if (t.displayAmount < 0) {
        var key = makeRecurringKey(t);
        if (!outflowGroups[key]) outflowGroups[key] = [];
        outflowGroups[key].push(t);
      } else if (t.displayAmount > 0) {
        var inKey = t.merchant.toLowerCase();
        if (!inflowGroups[inKey]) inflowGroups[inKey] = [];
        inflowGroups[inKey].push(t);
      }
    });

    var recurringBills = [];
    var possibleSubscriptions = [];
    var recurringTxnIds = {};

    Object.keys(outflowGroups).forEach(function (key) {
      var list = outflowGroups[key].slice().sort(function (a, b) { return a.date - b.date; });
      var absAmounts = list.map(function (t) { return Math.abs(t.displayAmount); });
      var medAmt = median(absAmounts);

      if (list.length >= 2) {
        var isVariableRetailCat = /^(Groceries|Dining & Coffee|Shopping|Travel|Transport & Gas)$/.test(list[0].category);
        var matchesKnownSub = KNOWN_SUBSCRIPTION_HINTS.some(function (re) { return re.test(list[0].rawDesc); });
        if (isVariableRetailCat && !matchesKnownSub) {
          return;
        }
        var gaps = [];
        for (var g = 1; g < list.length; g++) {
          var gap = daysBetween(list[g - 1].date, list[g].date);
          if (gap > 0) gaps.push(gap);
        }
        var totalSpan = daysBetween(list[0].date, list[list.length - 1].date);
        var medGap = gaps.length ? median(gaps) : 0;
        var maxDeviation = absAmounts.reduce(function (mx, v) {
          return Math.max(mx, Math.abs(v - medAmt) / Math.max(medAmt, 1));
        }, 0);

        var cadence = null;
        var monthlyMultiplier = 0;
        if (medGap >= 24 && medGap <= 36 && totalSpan >= 20 && maxDeviation <= 0.25) {
          cadence = "Monthly";
          monthlyMultiplier = 1;
        } else if (medGap >= 12 && medGap <= 16 && totalSpan >= 10 && maxDeviation <= 0.20) {
          cadence = "Biweekly";
          monthlyMultiplier = 26 / 12;
        } else if (medGap >= 6 && medGap <= 8 && totalSpan >= 5 && maxDeviation <= 0.20 &&
                   KNOWN_SUBSCRIPTION_HINTS.some(function (re) { return re.test(list[0].rawDesc); })) {
          cadence = "Weekly";
          monthlyMultiplier = 52 / 12;
        }

        if (cadence) {
          list.forEach(function (t) { recurringTxnIds[t.id] = true; });
          var monthlyEst = medAmt * monthlyMultiplier;
          recurringBills.push({
            id: "rec_" + key,
            merchant: list[0].merchant,
            category: list[0].category,
            cadence: cadence,
            hits: list.length,
            typicalAmount: medAmt,
            monthlyCost: monthlyEst,
            annualCost: monthlyEst * 12,
            lastDate: list[list.length - 1].isoDate,
            isEssentialBill: list[0].category === "Housing & Utilities"
          });
          return;
        }
      }

      // Single-hit or short-window known subscription hint
      if (spanDays <= 50 && KNOWN_SUBSCRIPTION_HINTS.some(function (re) { return re.test(list[0].rawDesc); })) {
        possibleSubscriptions.push({
          id: "pos_" + key,
          merchant: list[0].merchant,
          category: list[0].category,
          cadence: "1 charge seen",
          hits: list.length,
          typicalAmount: medAmt,
          monthlyCost: medAmt,
          annualCost: medAmt * 12,
          lastDate: list[list.length - 1].isoDate,
          isEssentialBill: list[0].category === "Housing & Utilities"
        });
      }
    });

    recurringBills.sort(function (a, b) { return b.monthlyCost - a.monthlyCost; });
    possibleSubscriptions.sort(function (a, b) { return b.monthlyCost - a.monthlyCost; });

    // Income cadence detection
    var detectedPaychecks = [];
    Object.keys(inflowGroups).forEach(function (k) {
      var list = inflowGroups[k].slice().sort(function (a, b) { return a.date - b.date; });
      var amts = list.map(function (t) { return t.displayAmount; });
      var med = median(amts);
      if (med < 100) return;
      var looksPayroll = INCOME_KEYWORDS.some(function (re) { return re.test(list[0].rawDesc); });
      if (list.length >= 2) {
        var isVariableRetailCat = /^(Groceries|Dining & Coffee|Shopping|Travel|Transport & Gas)$/.test(list[0].category);
        var matchesKnownSub = KNOWN_SUBSCRIPTION_HINTS.some(function (re) { return re.test(list[0].rawDesc); });
        if (isVariableRetailCat && !matchesKnownSub) {
          return;
        }
        var gaps = [];
        for (var g = 1; g < list.length; g++) {
          var gap = daysBetween(list[g - 1].date, list[g].date);
          if (gap > 0) gaps.push(gap);
        }
        var medGap = gaps.length ? median(gaps) : 0;
        var daysOfMonth = list.map(function (t) { return t.date.getDate(); });
        var looksSemiMonthlyDates = list.length >= 3 && daysOfMonth.every(function (d) { return d <= 2 || (d >= 14 && d <= 16) || d >= 28; });
        if (medGap >= 13.5 && medGap <= 17 && looksSemiMonthlyDates) {
          detectedPaychecks.push({
            merchant: list[0].merchant,
            cadence: "Semi-monthly (24/yr)",
            medianPaycheck: med,
            monthlyExact: med * 2,
            monthlyConservative: med * 2,
            hits: list.length
          });
        } else if (medGap >= 13 && medGap <= 14.5) {
          detectedPaychecks.push({
            merchant: list[0].merchant,
            cadence: "Biweekly (26/yr)",
            medianPaycheck: med,
            monthlyExact: (med * 26) / 12,
            monthlyConservative: med * 2,
            hits: list.length
          });
        } else if (medGap > 14.5 && medGap <= 17) {
          detectedPaychecks.push({
            merchant: list[0].merchant,
            cadence: "Semi-monthly (24/yr)",
            medianPaycheck: med,
            monthlyExact: med * 2,
            monthlyConservative: med * 2,
            hits: list.length
          });
        } else if (medGap >= 25 && medGap <= 35) {
          detectedPaychecks.push({
            merchant: list[0].merchant,
            cadence: "Monthly (12/yr)",
            medianPaycheck: med,
            monthlyExact: med,
            monthlyConservative: med,
            hits: list.length
          });
        }
      } else if (looksPayroll) {
        detectedPaychecks.push({
          merchant: list[0].merchant,
          cadence: "Single deposit seen",
          medianPaycheck: med,
          monthlyExact: med,
          monthlyConservative: med,
          hits: 1
        });
      }
    });

    var totalInflow = 0;
    var totalOutflow = 0;
    var categoryTotals = {};
    var merchantTotals = {};

    activeTxns.forEach(function (t) {
      if (t.displayAmount > 0) {
        if (t.category !== "Refund / Credit") totalInflow += t.displayAmount;
      } else {
        var spend = Math.abs(t.displayAmount);
        totalOutflow += spend;
        categoryTotals[t.category] = (categoryTotals[t.category] || 0) + spend;
        if (!merchantTotals[t.merchant]) {
          merchantTotals[t.merchant] = { merchant: t.merchant, category: t.category, total: 0, count: 0 };
        }
        merchantTotals[t.merchant].total += spend;
        merchantTotals[t.merchant].count += 1;
      }
    });

    var savedInvestedTotal = investingTxns.reduce(function (acc, t) {
      return acc + Math.abs(t.displayAmount);
    }, 0);

    var estMonthlyIncome = detectedPaychecks.length
      ? detectedPaychecks.reduce(function (acc, p) { return acc + p.monthlyConservative; }, 0)
      : (totalInflow / spanMonths);
    var estMonthlyIncomeExact = detectedPaychecks.length
      ? detectedPaychecks.reduce(function (acc, p) { return acc + p.monthlyExact; }, 0)
      : (totalInflow / spanMonths);

    var monthlyRecurringTotal = recurringBills.reduce(function (a, b) { return a + b.monthlyCost; }, 0);
    var monthlyPossibleSubsTotal = possibleSubscriptions.reduce(function (a, b) { return a + b.monthlyCost; }, 0);
    var monthlyFixedTotal = monthlyRecurringTotal;

    var monthlySafeToSpend = estMonthlyIncome - monthlyFixedTotal - savingsGoalMonthly;
    var dailySafeToSpend = monthlySafeToSpend / 30;
    var weeklySafeToSpend = monthlySafeToSpend / 4.33;

    var categories = Object.keys(categoryTotals).map(function (c) {
      return {
        category: c,
        total: categoryTotals[c],
        monthlyAvg: categoryTotals[c] / spanMonths,
        share: totalOutflow > 0 ? categoryTotals[c] / totalOutflow : 0
      };
    }).sort(function (a, b) { return b.total - a.total; });

    var topMerchants = Object.keys(merchantTotals).map(function (k) {
      return merchantTotals[k];
    }).sort(function (a, b) { return b.total - a.total; }).slice(0, 20);

    return {
      files: fileMeta,
      displayCurrency: displayCurrency,
      currenciesFound: currencyList,
      hasMixedCurrencies: hasMixedCurrencies,
      fxUsdToCad: fxUsdToCad,
      dateRange: {
        start: minDate ? formatISODate(minDate) : null,
        end: maxDate ? formatISODate(maxDate) : null,
        spanDays: spanDays,
        spanMonths: spanMonths
      },
      totals: {
        activeCount: activeTxns.length,
        excludedCount: excludedTxns.length,
        totalInflow: totalInflow,
        totalOutflow: totalOutflow,
        monthlyInflowConservative: estMonthlyIncome,
        monthlyInflowExact: estMonthlyIncomeExact,
        monthlyOutflowAvg: totalOutflow / spanMonths,
        monthlyRecurringTotal: monthlyRecurringTotal,
        monthlyPossibleSubsTotal: monthlyPossibleSubsTotal,
        monthlyFixedTotal: monthlyFixedTotal,
        savedInvestedTotal: savedInvestedTotal,
        savingsGoalMonthly: savingsGoalMonthly,
        monthlySafeToSpend: monthlySafeToSpend,
        weeklySafeToSpend: weeklySafeToSpend,
        dailySafeToSpend: dailySafeToSpend
      },
      detectedPaychecks: detectedPaychecks,
      recurringBills: recurringBills,
      possibleSubscriptions: possibleSubscriptions,
      categories: categories,
      topMerchants: topMerchants,
      activeTxns: activeTxns,
      excludedTxns: excludedTxns,
      investingTxns: investingTxns,
      reviewP2PTxns: reviewP2PTxns
    };
  }

  function sanitizeCSVCell(value) {
    var s = String(value == null ? "" : value);
    // Prevent Excel / Sheets CSV formula injection (including leading whitespace bypasses)
    if (/^[\s]*[=+\-@\t\r\n]/.test(s)) {
      s = "'" + s;
    }
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function buildCleanedCSV(result) {
    var lines = [["Date", "Merchant", "Original Description", "Category", "Amount", "Currency", "Status"].join(",")];
    var combined = result.activeTxns.concat(result.excludedTxns).sort(function (a, b) {
      return a.date.getTime() - b.date.getTime();
    });
    for (var i = 0; i < combined.length; i++) {
      var t = combined[i];
      lines.push([
        sanitizeCSVCell(t.isoDate),
        sanitizeCSVCell(t.merchant),
        sanitizeCSVCell(t.rawDesc),
        sanitizeCSVCell(t.category),
        t.displayAmount.toFixed(2),
        sanitizeCSVCell(result.displayCurrency),
        sanitizeCSVCell(t.excluded ? ("Excluded: " + (t.autoExcludeReason || "Manual")) : (t.reviewFlag ? "Review (P2P)" : "Included"))
      ].join(","));
    }
    return lines.join("\n");
  }

  return {
    parseCSVText: parseCSVText,
    parseOFXText: parseOFXText,
    isOFXContent: isOFXContent,
    parseAmount: parseAmount,
    parseDate: parseDate,
    inferDateOrder: inferDateOrder,
    normalizeMerchant: normalizeMerchant,
    analyzeStatements: analyzeStatements,
    sanitizeCSVCell: sanitizeCSVCell,
    buildCleanedCSV: buildCleanedCSV
  };
});
