import fs from 'node:fs';
import path from 'node:path';
import {read,save,DATA,day} from './core.mjs';
const site=process.argv[2];if(!site||!fs.existsSync(path.join(site,'.openai','hosting.json')))throw Error('Expected_site_directory');
const report=read('report-latest.json');if(report)save('report-'+day()+'.json',report);
const reports=fs.readdirSync(DATA).filter(n=>/^report-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse().slice(0,30).map(n=>read(n));
const snapshot={generated_at:new Date().toISOString(),highs:read('highs-latest.json'),korea:read('korea-latest.json'),market:read('latest-market.json'),report,reports};
// Explicit allowlist: never copy environment, auth tokens, raw logs or Telegram updates.
const text=JSON.stringify(snapshot);if(/\d{7,}:[A-Za-z0-9_-]{30,}/.test(text)||text.includes('access_token'))throw Error('Unexpected_secret');
fs.writeFileSync(path.join(site,'snapshot.json'),text);console.log(JSON.stringify({bytes:text.length,highs:snapshot.highs?.highs.length,korea:snapshot.korea?.rows.length,archived:reports.length}));
