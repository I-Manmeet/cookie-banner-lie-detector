const fs = require('fs');
const path = require('path');
const { auditWebsite } = require('./auditor');

const TARGET_SITES = [
  'https://www.bbc.com', 'https://www.theguardian.com', 'https://www.cnn.com',
  'https://www.nytimes.com', 'https://www.forbes.com', 'https://www.wired.com',
  'https://techcrunch.com', 'https://www.theverge.com', 'https://mashable.com',
  'https://www.businessinsider.com', 'https://www.cnbc.com', 'https://www.bloomberg.com',
  'https://www.reuters.com', 'https://www.independent.co.uk', 'https://www.dailymail.co.uk',
  'https://www.mirror.co.uk', 'https://www.telegraph.co.uk', 'https://www.espncricinfo.com',
  'https://www.goal.com', 'https://www.ign.com', 'https://www.gamespot.com',
  'https://www.imdb.com', 'https://www.rottentomatoes.com', 'https://www.goodreads.com',
  'https://www.booking.com', 'https://www.expedia.com', 'https://www.tripadvisor.com',
  'https://www.airbnb.com', 'https://www.ikea.com', 'https://www.hm.com',
  'https://www.zara.com', 'https://www.asos.com', 'https://www.nike.com',
  'https://www.adidas.com', 'https://www.medium.com', 'https://stackoverflow.com',
  'https://www.reddit.com', 'https://www.quora.com', 'https://www.canva.com',
  'https://www.figma.com'
];

async function runBatch() {
  const results = [];
  const CONCURRENCY = 3;

  console.log(`Starting dual-visit audit across ${TARGET_SITES.length} websites...`);

  for (let i = 0; i < TARGET_SITES.length; i += CONCURRENCY) {
    const batch = TARGET_SITES.slice(i, i + CONCURRENCY);
    console.log(`[${i + 1}-${Math.min(i + CONCURRENCY, TARGET_SITES.length)}/${TARGET_SITES.length}] Auditing: ${batch.join(', ')}`);

    const batchResults = await Promise.all(batch.map(url => auditWebsite(url)));
    for (const res of batchResults) {
      if (res.rejectRun?.success && res.acceptRun?.success) {
        results.push(res);
        console.log(`  ✓ ${res.url} | Reject clicked: ${res.rejectRun.bannerFoundAndClicked} | Reject trackers: ${res.rejectRun.knownTrackerDomainsCount} vs Accept: ${res.acceptRun.knownTrackerDomainsCount}`);
      } else {
        console.log(`  ✗ Failed ${res.url}`);
      }
    }
  }

  const outPath = path.join(__dirname, '..', 'ml-pipeline', 'raw_audits.json');
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log(`\nSaved ${results.length} complete site audits to ${outPath}`);
}

runBatch();
