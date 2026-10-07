// Restore checked-in data parts when cloning without local snapshot files.
{
 const fs=require('node:fs');
 for(const name of ['snapshot.json','research.json'])if(!fs.existsSync(name)){
  const parts=fs.readdirSync('data-parts').filter(p=>p.startsWith(name+'.')&&p.endsWith('.part')).sort();
  if(!parts.length)throw Error('Missing data parts: '+name);
  const text=parts.map(p=>fs.readFileSync('data-parts/'+p,'utf8')).join('');JSON.parse(text);fs.writeFileSync(name,text);
 }
}
const fs=require('node:fs');const vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8').replace('earnings-v22.js','earnings-calendar-v1.js').replace('href="market-views-v22.css"','href="market-views-v22.css?rev=map-height-730"');
for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)){if(!m[0].includes('application/json'))new vm.Script(m[1]);}
new vm.Script(fs.readFileSync('dashboard.js','utf8'));
new vm.Script(fs.readFileSync('market-views.js','utf8'));
new vm.Script(fs.readFileSync('earnings.js','utf8'));
new vm.Script(fs.readFileSync('research.js','utf8'));
new vm.Script(fs.readFileSync('pullbacks.js','utf8'));
new vm.Script(fs.readFileSync('korea-funding.js','utf8'));
new vm.Script(fs.readFileSync('market-calendar.js','utf8'));
const data=JSON.parse(fs.readFileSync('snapshot.json','utf8'));
const {normalizeHighs,classify}=require('./sector-classification.cjs');
if(data.highs)data.highs=normalizeHighs(data.highs);
for(const m of Object.values(data.market_views?.maps||{}))for(const r of m.rows)if(r.market_code==='KR')r.sector=classify({...r,sector:r.industry||r.sector}).sector;
fs.writeFileSync('snapshot.json',JSON.stringify(data));
if(data.highs&&data.highs.highs.length!==data.highs.summary.highs)throw Error('Data count mismatch');
if(data.highs?.highs.some(r=>r.market_code==='HK'))throw Error('Hong Kong excluded');
let global=fs.readFileSync('global.html','utf8');
if(!data.highs)throw Error('Highs data required');
global=global.replace(/(id="ht-actual-data">)[\s\S]*?(<\/script>)/,(_,a,b)=>a+JSON.stringify(data.highs).replace(/</g,'\\u003c')+b);
for(const match of global.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)){if(!match[0].includes('application/json'))new vm.Script(match[1]);}
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/global.html',global);for(const name of ['index.html','dashboard.js','dashboard.css','market-views.js','market-views.css','earnings.js','snapshot.json'])fs.copyFileSync(name,'dist/'+name);for(const [src,dst] of [['dashboard.js','dashboard-v22.js'],['dashboard.css','dashboard-v22.css'],['market-views.js','market-views-v22.js'],['market-views.css','market-views-v22.css'],['earnings.js','earnings-calendar-v1.js']])fs.copyFileSync(src,'dist/'+dst);
console.log(`Built dashboard: ${data.highs?.highs.length||0} highs, ${data.korea?.rows.length||0} Korean flow rows. JavaScript syntax valid.`);
const research=JSON.parse(fs.readFileSync('research.json','utf8'));
if(!Array.isArray(research.items))throw Error('Research archive missing');
fs.writeFileSync('dist/index.html',html.replace('</head>','<link rel="stylesheet" href="research-v1.css"></head>').replace('</body>','<script src="research-v1.js"></script></body>'));
for(const [src,dst] of [['research.js','research-v1.js'],['research.css','research-v1.css'],['research.json','research.json']])fs.copyFileSync(src,'dist/'+dst);
fs.copyFileSync('pullbacks.js','dist/pullbacks-v1.js');
fs.copyFileSync('korea-funding.js','dist/korea-funding-v1.js');
fs.copyFileSync('korea-funding.css','dist/korea-funding-v1.css');
fs.copyFileSync('market-calendar.js','dist/market-calendar-v1.js');
fs.copyFileSync('market-calendar.css','dist/market-calendar-v1.css');
fs.writeFileSync('dist/index.html',fs.readFileSync('dist/index.html','utf8').replace('</head>','<link rel="stylesheet" href="market-calendar-v1.css"></head>').replace('</body>','<script src="market-calendar-v1.js"></script></body>'));
fs.writeFileSync('dist/index.html',fs.readFileSync('dist/index.html','utf8').replace('</head>','<link rel="stylesheet" href="korea-funding-v1.css"></head>').replace('</body>','<script src="korea-funding-v1.js"></script></body>'));
fs.writeFileSync('dist/index.html',fs.readFileSync('dist/index.html','utf8').replace('</body>','<script src="pullbacks-v1.js"></script></body>'));
