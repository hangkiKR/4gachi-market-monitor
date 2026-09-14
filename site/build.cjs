const fs=require('node:fs');const vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)){if(!m[0].includes('application/json'))new vm.Script(m[1]);}
new vm.Script(fs.readFileSync('dashboard.js','utf8'));
new vm.Script(fs.readFileSync('market-views.js','utf8'));
new vm.Script(fs.readFileSync('earnings.js','utf8'));
const data=JSON.parse(fs.readFileSync('snapshot.json','utf8'));
const {normalizeHighs,classify}=require('./sector-classification.cjs');
if(data.highs)data.highs=normalizeHighs(data.highs);
for(const m of Object.values(data.market_views?.maps||{}))for(const r of m.rows)if(r.market_code==='KR')r.sector=classify({...r,sector:r.industry||r.sector}).sector;
fs.writeFileSync('snapshot.json',JSON.stringify(data));
if(data.highs&&data.highs.highs.length!==data.highs.summary.highs)throw Error('Data count mismatch');
if(data.highs?.highs.some(r=>r.market_code==='TW'))throw Error('Taiwan excluded');
let global=fs.readFileSync('global.html','utf8');
if(!data.highs)throw Error('Highs data required');
global=global.replace(/(id="ht-actual-data">)[\s\S]*?(<\/script>)/,(_,a,b)=>a+JSON.stringify(data.highs).replace(/</g,'\\u003c')+b);
for(const match of global.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)){if(!match[0].includes('application/json'))new vm.Script(match[1]);}
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/global.html',global);for(const name of ['index.html','dashboard.js','dashboard.css','market-views.js','market-views.css','earnings.js','snapshot.json'])fs.copyFileSync(name,'dist/'+name);for(const [src,dst] of [['dashboard.js','dashboard-v22.js'],['dashboard.css','dashboard-v22.css'],['market-views.js','market-views-v22.js'],['market-views.css','market-views-v22.css'],['earnings.js','earnings-v22.js']])fs.copyFileSync(src,'dist/'+dst);
console.log(`Built dashboard: ${data.highs?.highs.length||0} highs, ${data.korea?.rows.length||0} Korean flow rows. JavaScript syntax valid.`);
