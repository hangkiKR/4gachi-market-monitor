import {scan} from './highs.mjs';
import {read,save} from './core.mjs';

const requested=process.argv.slice(2).map(x=>x.toUpperCase()).filter(Boolean);
if(!requested.length)throw Error('Market codes required');
const current=read('highs-latest.json');
if(!current)throw Error('Existing highs snapshot required');

const updates=[];
for(const market of requested)updates.push(await scan({market,refresh:true}));
const codes=new Set(requested);
const markets={...current.markets};
for(const update of updates)Object.assign(markets,update.markets);
const highs=[...(current.highs||[]).filter(r=>!codes.has(r.market_code)),...updates.flatMap(x=>x.highs||[])];
const pullbacks=[...(current.pullbacks||[]).filter(r=>!codes.has(r.market_code)),...updates.flatMap(x=>x.pullbacks||[])];
const sectors={};
for(const row of highs)sectors[row.sector]=(sectors[row.sector]||0)+1;
const summary={};
for(const key of ['raw_universe','universe','screened','highs','pullbacks','new_highs','previous_highs','delta','excluded_small_cap','excluded_suspended','excluded_unknown_market_cap'])summary[key]=Object.values(markets).reduce((n,m)=>n+(m[key]||0),0);
summary.coverage_pct=summary.universe?+(summary.screened/summary.universe*100).toFixed(1):0;
summary.ratio_pct=summary.screened?+(summary.highs/summary.screened*100).toFixed(2):0;
const top=Object.entries(sectors).sort((a,b)=>b[1]-a[1])[0]||['없음',0];
summary.top_sector=top[0];summary.top_sector_count=top[1];
const latest=updates.at(-1);
const merged={...current,collected_at:new Date().toISOString(),scope:latest.scope,note:latest.note,meta:{...current.meta,...latest.meta,collected_at:new Date().toISOString(),partial_refresh_markets:requested},summary,markets,sectors,highs,pullbacks};
save('highs-latest.json',merged);
console.log(JSON.stringify({updated:requested,summary,as_of:Object.fromEntries(requested.map(code=>[code,markets[code]?.as_of]))}));
