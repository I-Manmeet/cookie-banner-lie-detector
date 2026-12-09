const { chromium } = require('playwright');

const TRACKER_DOMAINS = [
  'doubleclick.net', 'google-analytics.com', 'googletagmanager.com',
  'facebook.com/tr', 'connect.facebook.net', 'criteo.com', 'hotjar.com',
  'taboola.com', 'outbrain.com', 'amazon-adsystem.com', 'adnxs.com',
  'rubiconproject.com', 'pubmatic.com', 'mixpanel.com', 'segment.io',
  'clarity.ms', 'tiktok.com/i18n', 'ads-twitter.com', 'scorecardresearch.com'
];

const REJECT_PATTERNS = [
  /reject all/i, /decline all/i, /deny all/i, /refuse all/i,
  /only essential/i, /essential only/i, /necessary only/i,
  /reject non-essential/i, /do not accept/i, /reject/i, /decline/i
];

const ACCEPT_PATTERNS = [
  /accept all/i, /allow all/i, /agree to all/i, /i accept/i,
  /accept cookies/i, /got it/i, /accept/i, /allow/i
];

function isThirdPartyTracker(reqUrl, pageHostname) {
  try {
    const u = new URL(reqUrl);
    if (u.hostname.endsWith(pageHostname)) return false;
    return TRACKER_DOMAINS.some(domain => reqUrl.includes(domain));
  } catch {
    return false;
  }
}

async function clickConsentButton(page, patterns) {
  const frames = [page, ...page.frames()];
  for (const frame of frames) {
    for (const pattern of patterns) {
      try {
        const btn = frame.getByRole('button', { name: pattern }).first();
        if (await btn.isVisible({ timeout: 500 })) {
          await btn.click({ timeout: 1500 });
          return { clicked: true, matchedText: pattern.toString() };
        }
      } catch {}
      try {
        const linkOrDiv = frame.locator('button, a, [role="button"]').filter({ hasText: pattern }).first();
        if (await linkOrDiv.isVisible({ timeout: 400 })) {
          await linkOrDiv.click({ timeout: 1500 });
          return { clicked: true, matchedText: pattern.toString() };
        }
      } catch {}
    }
  }
  return { clicked: false, matchedText: null };
}

async function runSingleMode(browser, targetUrl, mode) {
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
    viewport: { width: 1366, height: 768 }
  });

  const page = await context.newPage();
  const hostname = new URL(targetUrl).hostname.replace(/^www\./, '');
  const trackerRequests = new Set();
  let totalThirdPartyRequests = 0;

  page.on('request', (req) => {
    const reqUrl = req.url();
    try {
      const reqHost = new URL(reqUrl).hostname;
      if (!reqHost.endsWith(hostname)) {
        totalThirdPartyRequests++;
        if (isThirdPartyTracker(reqUrl, hostname)) {
          trackerRequests.add(reqHost);
        }
      }
    } catch {}
  });

  try {
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForTimeout(2500);

    let bannerAction = { clicked: false, matchedText: null };
    if (mode === 'reject') {
      bannerAction = await clickConsentButton(page, REJECT_PATTERNS);
      await page.waitForTimeout(3500);
    } else if (mode === 'accept') {
      bannerAction = await clickConsentButton(page, ACCEPT_PATTERNS);
      await page.waitForTimeout(3500);
    }

    const cookies = await context.cookies();
    const nowSec = Date.now() / 1000;

    const thirdPartyCookies = cookies.filter(c => !c.domain.includes(hostname));
    const persistentCookies = cookies.filter(c => c.expires > 0 && (c.expires - nowSec) > 86400 * 30);
    const longLivedCookies = cookies.filter(c => c.expires > 0 && (c.expires - nowSec) > 86400 * 365);
    const localStorageKeys = await page.evaluate(() => Object.keys(localStorage)).catch(() => []);

    await context.close();

    return {
      success: true,
      mode,
      bannerFoundAndClicked: bannerAction.clicked,
      matchedPattern: bannerAction.matchedText,
      totalCookies: cookies.length,
      thirdPartyCookieCount: thirdPartyCookies.length,
      persistentCookieCount: persistentCookies.length,
      longLivedCookieCount: longLivedCookies.length,
      localStorageCount: localStorageKeys.length,
      totalThirdPartyRequests,
      knownTrackerDomainsCount: trackerRequests.size,
      knownTrackerDomains: Array.from(trackerRequests),
      cookieNames: cookies.map(c => c.name)
    };
  } catch (err) {
    await context.close();
    return { success: false, mode, error: err.message };
  }
}

async function auditWebsite(targetUrl) {
  if (!targetUrl.startsWith('http')) targetUrl = 'https://' + targetUrl;
  const browser = await chromium.launch({ headless: true });
  try {
    const preConsent = await runSingleMode(browser, targetUrl, 'pre_consent');
    const rejectRun = await runSingleMode(browser, targetUrl, 'reject');
    const acceptRun = await runSingleMode(browser, targetUrl, 'accept');
    return { url: targetUrl, timestamp: new Date().toISOString(), preConsent, rejectRun, acceptRun };
  } finally {
    await browser.close();
  }
}

module.exports = { auditWebsite };
