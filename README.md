# WeboticRanks SEO Audit · Chrome edition 2.1

Extract this ZIP and keep the folder. Open chrome://extensions, enable Developer mode, click Load unpacked and choose the folder containing manifest.json. Pin WeboticRanks SEO Audit in the Extensions menu. If you previously installed the V2 extension, disable that copy to avoid duplicate icons.

## Recommended workflow

1. Open the actual website to audit in Chrome. Wait for its content to appear.
2. Click the WeboticRanks SEO Audit toolbar icon. Chrome grants temporary access to the current tab. The report opens in a new tab. This reads the current top-level document without fetching it again. Use a public, signed-out page you have permission to audit. Do not scan private pages.
3. Type a keyword in the report to recalculate its frequency. Choose Print / Save PDF. Check the report for private details before sharing. Refreshing the report clears it.
4. For another page, switch to that page and click the icon again.

## Alternative URL entry

Right-click the extension icon and open Options, or choose New audit in a report. Enter the final website URL and click Run audit. The extension requests optional read access for that site and calls Chrome to remove the grant after fetching, including on errors. An interrupted tab may leave permissions in place. Review site access in Chrome extension details. URL mode retrieves HTML without credentials. A different redirect host, bot protection, a 20-second timeout, or a 3 MB limit can stop the request. Use the toolbar method for rendered sites.

The HTML source tab works offline. GitHub Pages cannot grant Chrome extension permissions. This package is a standalone extension, not an update to the hosted website.

## Scope and privacy

Page text and metadata pass through Chrome session storage to the report and are removed when the report loads. No analytics or external proxy. Optional link checks contact up to 20 destinations using HEAD. Cross-origin restrictions may leave some unverified. Use these checks only when authorised. Only 404 and 410 are flagged as broken. Chrome internal pages and other restricted tabs cannot be scanned. No iframe or shadow DOM analysis. Results are heuristics rather than a prediction of traffic or rankings.

MIT license. For browser tests, make Playwright available to Node, set CHROME_PATH to Chromium and run node tests.cjs. STANDALONE=1 uses a simulated extension worker.
