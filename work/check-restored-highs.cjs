const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('site/dist/global.html','utf8');
const data=JSON.parse(html.match(/id="ht-actual-data">([\s\S]*?)<\/script>/)[1]);
class Element{
 constructor(){this.children=[];this.attrs={};this.events={};this.dataset={};this.style={};this.classList={add(){},remove(){},toggle(){}};this.textContent=''}
 appendChild(x){this.children.push(x)}setAttribute(k,v){this.attrs[k]=v}addEventListener(k,f){this.events[k]=f}
 set innerHTML(v){this.html=v;this.children=[]}get innerHTML(){return this.html||''}
 click(){this.events.click?.({})}getBoundingClientRect(){return {left:0,top:0}}
}
const nodes=new Map(),get=s=>{if(!nodes.has(s))nodes.set(s,new Element());return nodes.get(s)};
const root=new Element();root.querySelector=get;root.querySelectorAll=s=>s==='.ht-tab'?get('.ht-tabs').children:s==='.ht-market-cell'?get('.ht-market-strip').children:[];
const context={document:{getElementById:id=>id==='actual-highs-tracker'?root:{textContent:JSON.stringify(data)},createElement:()=>new Element(),createElementNS:()=>new Element()},Intl,Date,console};
const script=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes("const root = document.getElementById"))[1];
vm.runInNewContext(script,context);
assert.deepEqual(get('.ht-tabs').children.map(x=>x.textContent),['전체','한국','미국','홍콩','중국','일본']);
for(const [i,code] of ['KR','US','HK','CN','JP'].entries()){
 get('.ht-tabs').children[i+1].click();assert.equal(get('#ht-highs').textContent,String(data.markets[code].highs));
 const legends=get('.ht-legend').children;assert(legends.length>0);legends[0].click();
 assert(get('#ht-list-note').textContent.includes(' · '));assert(get('tbody').children.length>0);
 get('.ht-clear').click();get('#ht-new-only').click();assert.equal(get('#ht-visible-count').textContent,data.highs.filter(r=>r.market_code===code&&r.is_new_high).length+'개');get('#ht-new-only').click();
}
get('.ht-tabs').children[0].click();get('#ht-next').click();assert(get('#ht-page-info').textContent.startsWith('26'));
get('#ht-search').events.input({target:{value:'NONEXISTENT-SYMBOL'}});assert.equal(get('#ht-visible-count').textContent,'0개');
assert(!data.markets.TW);console.log('PASS: 5 country tabs, sector filtering, new-only, pagination, search, Taiwan excluded.');
