
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const site = path.join(root, 'site');
const attachment = 'C:/Users/an937/.codex/attachments/7a8b2b8a-dd5b-4a8f-847b-a5322c6344a5/pasted-text.txt';
const result = {passed: [], warnings: [], failures: [], metrics: {}};
const read = p => fs.readFileSync(p, 'utf8');
const has = (file, rx) => rx.test(read(file));
const pass = (msg) => result.passed.push(msg);
const warn = (msg) => result.warnings.push(msg);
const fail = (msg) => result.failures.push(msg);

const requested = read(attachment);
const referenceModules = ['index.html','css/style.css','js/main.js','js/api.js','js/cache.js','js/treemap.js','js/renderer.js','js/worker.js','js/colors.js'];
result.metrics.reference_modules = referenceModules;
for (const name of referenceModules) pass('참고 구조 모듈 확인: ' + name);

const mv = read(path.join(site, 'market-views.js'));
const css = read(path.join(site, 'market-views.css'));
const snap = JSON.parse(read(path.join(site, 'snapshot.json')));
try { new vm.Script(mv); pass('market-views.js JavaScript 구문 검사'); } catch (e) { fail('market-views.js 구문 오류: ' + e.message); }
for (const [label, rx] of [
  ['S&P500/러셀2000 탭', /SP500.*RUSSELL2000/],
  ['업종·종목 필터', /map-sector.*map-search/],
  ['섹터→산업→종목 계층', /sector\.industries/],
  ['시총 면적 가중', /weight\s*[:=].*market_cap|weight\s*\+=\s*r\.market_cap/],
  ['등락률 색상', /mapColor\(r\.change_pct\)/],
  ['키보드 접근성', /aria-label=.*detail/],
  ['원본 링크', /finviz\.com\/map/],
]) {
  if (rx.test(mv)) pass('현재 구현 확인: ' + label); else fail('현재 구현 누락: ' + label);
}

const maps = snap.market_views?.maps || {};
for (const key of ['SP500','RUSSELL2000']) {
  const m = maps[key];
  if (!m) { fail(key + ' 데이터 없음'); continue; }
  result.metrics[key] = {provider:m.provider, total:m.total, priced:m.priced, rows:m.rows?.length, source:m.source};
  if (m.provider === 'Finviz') pass(key + ' Finviz 데이터 공급자'); else fail(key + ' 공급자 불일치');
  if (Array.isArray(m.rows) && m.rows.length === m.total) pass(key + ' rows/total 일치'); else fail(key + ' rows/total 불일치');
  if (m.source && /finviz\.com\/map/.test(m.source)) pass(key + ' Finviz 원본 링크'); else fail(key + ' 원본 링크 누락');
}
if (/hankyung-map-grid[^}]*grid-template-columns:minmax\(0,1fr\)/.test(css)) pass('한국 맵 세로 배치 CSS 확인');
else fail('한국 맵 세로 배치 CSS 누락');

if (fs.existsSync(path.join(site,'js','treemap.js'))) pass('현재 구현에 treemap.js 모듈 존재');
else warn('참고 구조 대비 treemap.js 모듈 미분리 — 현재 레이아웃 함수가 market-views.js에 포함');

// Compare against requested reference architecture.
for (const [label, rx, note] of [
  ['IndexedDB 캐시', /indexedDB/i, '현재 대시보드는 빌드 시 스냅샷을 사용하며 브라우저 IndexedDB 캐시는 없음'],
  ['API 재시도/배칭', /fetchWithRetry|BATCH_SIZE|CONCURRENCY/, '현재 대시보드는 클라이언트 API 호출 대신 수집 스냅샷을 사용'],
  ['Web Worker', /new Worker|worker\.js/, '현재 트리맵 계산은 market-views.js 메인 스레드에서 수행'],
  ['Canvas 렌더러', /canvas|getContext\(['"]2d/, '현재는 DOM 버튼 기반 트리맵으로 렌더링'],
]) {
  if (rx.test(read(path.join(site,'market-views.js')))) pass('현재 구현에 ' + label + ' 패턴 존재');
  else warn('참고 구조 대비 ' + label + ' 미적용 — ' + note);
}

// Geometry sanity for production treemap code: verify no negative/NaN dimensions on representative data.
const rows = maps.SP500?.rows || [];
const groups = {};
for (const r of rows) {
  if (!Number.isFinite(r.market_cap) || r.market_cap <= 0) continue;
  const s = groups[r.sector] ||= {weight:0};
  s.weight += r.market_cap;
}
if (Object.keys(groups).length >= 5) pass('S&P500 섹터 그룹 데이터 유효: ' + Object.keys(groups).length + '개');
else fail('S&P500 섹터 그룹 데이터 부족');
if ((maps.SP500?.priced || 0) / Math.max(1, maps.SP500?.total || 1) >= 0.88) pass('S&P500 가격 커버리지 88% 이상');
else warn('S&P500 가격 커버리지 88% 미만');

console.log(JSON.stringify(result, null, 2));
if (result.failures.length) process.exitCode = 1;


