const fs = require('node:fs');
const path = require('node:path');

const dataDir = path.resolve(__dirname, 'runtime-market-bot/report-data');
const read = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'));
const latest = read('highs-latest.json');
const replacements = { KR: read('highs-KR-latest.json'), JP: read('highs-JP-latest.json') };

for (const [code, source] of Object.entries(replacements)) {
  const market = source.markets?.[code];
  if (!market || market.coverage_pct < 88) throw new Error(`${code} coverage below 88%`);
  latest.markets[code] = market;
  latest.highs = latest.highs.filter((row) => row.market_code !== code)
    .concat(source.highs.filter((row) => row.market_code === code));
  latest.pullbacks = (latest.pullbacks || []).filter((row) => row.market_code !== code)
    .concat((source.pullbacks || []).filter((row) => row.market_code === code));
}

latest.highs.sort((a, b) => b.breakout_pct - a.breakout_pct);
latest.pullbacks.sort((a, b) => a.correction_pct - b.correction_pct);
latest.sectors = {};
for (const row of latest.highs) latest.sectors[row.sector] = (latest.sectors[row.sector] || 0) + 1;
const fields = ['raw_universe','universe','screened','highs','pullbacks','new_highs','previous_highs','delta','excluded_small_cap','excluded_suspended','excluded_unknown_market_cap'];
for (const field of fields) latest.summary[field] = Object.values(latest.markets).reduce((sum, market) => sum + (market[field] || 0), 0);
latest.summary.coverage_pct = +(latest.summary.screened / latest.summary.universe * 100).toFixed(1);
latest.summary.ratio_pct = +(latest.summary.highs / latest.summary.screened * 100).toFixed(2);
const top = Object.entries(latest.sectors).sort((a, b) => b[1] - a[1])[0] || ['없음', 0];
latest.summary.top_sector = top[0];
latest.summary.top_sector_count = top[1];
latest.collected_at = new Date().toISOString();
latest.meta = { ...latest.meta, collected_at: latest.collected_at, afternoon_markets: ['KR', 'JP'] };

const target = path.join(dataDir, 'highs-latest.json');
const temporary = `${target}.${process.pid}.tmp`;
fs.writeFileSync(temporary, JSON.stringify(latest));
fs.renameSync(temporary, target);
console.log(JSON.stringify({ collected_at: latest.collected_at, highs: latest.highs.length, pullbacks: latest.pullbacks.length, KR: latest.markets.KR, JP: latest.markets.JP }));
