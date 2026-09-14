const reference=require('./reference-sectors.json');
const SECTORS=['IT','금융','산업재','소재','헬스케어','경기소비재','필수소비재','커뮤니케이션','에너지','유틸리티','부동산','기타'];
const mapping={
 '바이오':'헬스케어','제약':'헬스케어','건강관리장비 및 서비스':'헬스케어',
 '컴퓨터전자장비/기기':'IT','반도체 및 반도체장비':'IT','인터넷소프트웨어 및 IT서비스':'IT',
 '금융서비스':'금융','상업은행':'금융','보험':'금융','증권':'금융',
 '상업 및 전문서비스':'산업재','기계 및 전기장비':'산업재','무역회사':'산업재',
 '화학':'소재','철강':'소재','비철금속':'소재',
 '에너지 및 관련 서비스':'에너지',
 "REIT's 및 부동산관리개발":'부동산',
 '음식료 및 담배생산':'필수소비재',
 '미디어':'커뮤니케이션','무선통신':'커뮤니케이션',
 '가정용 내구재':'경기소비재','여행서비스 및 제품':'경기소비재',
 '공익사업':'유틸리티',
 '음식료·담배':'필수소비재','운송·창고':'산업재','건설':'산업재',
 '금속':'소재','비금속':'소재','종이·목재':'소재',
 '전기·가스':'유틸리티','통신':'커뮤니케이션','오락·문화':'커뮤니케이션',
 '기계·장비':'산업재','IT 서비스':'IT','의료·정밀기기':'헬스케어'
};
function classify(row){
 const raw=row.source_sector??row.sector??'';
 const known=reference.stocks[row.market_code+':'+row.symbol];
 if(known&&SECTORS.includes(known.sector))return {sector:known.sector,industry:known.industry,source:'원본 종목 분류',raw};
 const industry=raw.replace(/^KIS 업종\s*/, '');
 if(mapping[industry])return {sector:mapping[industry],industry,source:'세부 업종→통합 섹터 대응',raw};
 if(SECTORS.includes(industry)&&industry!=='기타')return {sector:industry,industry:row.industry||'',source:'제공자 섹터',raw};
 return {sector:'기타',industry:industry==='미분류'?'업종 확인 전':industry,source:'확인되지 않은 분류',raw};
}
function normalizeHighs(input){
 const data=structuredClone(input);data.sectors={};
 for(const market of Object.values(data.markets))market.sectors={};
 for(const row of data.highs){const c=classify(row);row.source_sector=c.raw;row.sector=c.sector;row.industry=c.industry;row.sector_source=c.source;
  data.sectors[c.sector]=(data.sectors[c.sector]||0)+1;
  const m=data.markets[row.market_code];m.sectors[c.sector]=(m.sectors[c.sector]||0)+1;
 }
 for(const row of data.pullbacks||[]){const c=classify(row);row.source_sector=c.raw;row.sector=c.sector;row.industry=c.industry;row.sector_source=c.source;}
 const top=Object.entries(data.sectors).sort((a,b)=>b[1]-a[1])[0];data.summary.top_sector=top?.[0]||'기타';data.summary.top_sector_count=top?.[1]||0;
 data.meta.sector_classification='원본의 11개 주요 섹터+기타. 원본에 있는 종목은 원본 분류 우선, 그 외 확인 가능한 세부 업종을 통합. 확인되지 않은 분류는 기타.';
 return data;
}
module.exports={normalizeHighs,classify,SECTORS};
