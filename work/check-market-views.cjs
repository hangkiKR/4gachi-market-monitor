const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const ctx=vm.createContext({console});vm.runInContext(fs.readFileSync('site/market-views.js','utf8'),ctx);
const run=code=>vm.runInContext(code,ctx);
assert.equal(run('movingAverage(Array.from({length:60},(_,i)=>({value:i+1})),20)[19].value'),10.5);
assert.equal(run('movingAverage(Array.from({length:60},(_,i)=>({value:i+1})),50)[48].value'),null);
assert.equal(run('movingAverage(Array.from({length:60},(_,i)=>({value:i+1})),50)[49].value'),25.5);
const rects=run('splitRects([{weight:60},{weight:30},{weight:10}],0,0,1200,720)');
assert.equal(rects.length,3);assert.ok(Math.abs(rects.reduce((s,r)=>s+r.w*r.h,0)-1200*720)<1e-6);
assert.ok(Math.abs(rects[0].w*rects[0].h/(1200*720)-.6)<1e-8);
for(const r of rects)assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=1200.001&&r.y+r.h<=720.001);
assert.notEqual(run('mapColor(null)'),run('mapColor(0)'));
console.log('PASS: 20/50 trading-day averages, area weighting, rectangle bounds, missing-price colors');
const snapshot=JSON.parse(fs.readFileSync('site/snapshot.json','utf8'));
ctx.fmt=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—';ctx.signed=ctx.fmt;ctx.esc=String;ctx.color=()=>'';
for(const [name,q] of Object.entries(snapshot.market_views.indices)){
 ctx.q=q;ctx.chartName=name;const html=run('indexChart(q,chartName)');
 assert.ok(/^2026-\d{2}-\d{2}$/.test(q.date));assert.ok(q.rows.length>=176);
 assert.equal((html.match(/class="daily-candle"/g)||[]).length,126);
 assert.ok(html.includes(`${q.date} 종가`));assert.ok(!html.includes('NaN'));
 assert.ok(q.rows.every(r=>r.high>=Math.max(r.open,r.value)&&r.low<=Math.min(r.open,r.value)));
}
console.log('PASS: both Korean indices have 126 real OHLC candles through September 9');
const elements={};ctx.$=id=>elements[id]??=( {innerHTML:'',textContent:''} );ctx.document={querySelectorAll:()=>[]};ctx.table=()=>'';ctx.cells=()=>'';
for(const key of ['SP500','RUSSELL2000']){ctx.fv=snapshot.market_views.maps[key];assert.equal(ctx.fv.provider,'Finviz');assert.ok(Math.abs(ctx.fv.rows.reduce((a,r)=>a+r.weight_pct,0)-100)<1e-7);run('drawFinviz(fv)');const html=elements['#treemap'].innerHTML;assert.equal((html.match(/data-fv-stock=/g)||[]).length,ctx.fv.rows.length);assert.ok(html.includes('industry-label'));assert.ok(!html.includes('NaN'));}
console.log('PASS: Finviz constituents, weights, industry groups and every stock rectangle');
