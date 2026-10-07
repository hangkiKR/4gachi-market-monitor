// Collect and compose only: no mail, messaging, scheduler or deployment side effects.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';

const WORK = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(WORK, 'runtime-market-bot/report-data');
export const MODES = Object.freeze({morning: ['US', 'CN', 'TW'], afternoon: ['KR', 'JP'], full: ['US', 'CN', 'TW', 'KR', 'JP']});
const sums = ['raw_universe', 'universe', 'screened', 'highs', 'pullbacks', 'new_highs', 'previous_highs', 'delta', 'excluded_small_cap', 'excluded_suspended', 'excluded_unknown_market_cap'];
const read = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
const write = (file, value) => { fs.mkdirSync(path.dirname(file), {recursive:true}); fs.writeFileSync(file + '.tmp', JSON.stringify(value, null, 2)); fs.renameSync(file + '.tmp', file); };
const timestamp = () => new Date().toISOString();
const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

export function validateHighs(value, code) {
  const market = value?.markets?.[code];
  if (!market || !Number.isFinite(market.coverage_pct) || market.coverage_pct < 88 ||
      !Number.isFinite(market.screened) || !(market.universe > 0) || market.screened / market.universe < .88 ||
      !validTime(value.collected_at) || !/^\d{4}-\d{2}-\d{2}$/.test(market.as_of || '') ||
      !validTime(market.as_of) || new Date(market.as_of).toISOString().slice(0,10) !== market.as_of ||
      !Array.isArray(value.highs) || !Array.isArray(value.pullbacks)) throw Error(code + ': verified 88% snapshot required');
  if (value.highs.some(row => row.market_code !== code || row.as_of !== market.as_of) ||
      value.highs.length !== market.highs || value.pullbacks.some(row => row.market_code !== code)) throw Error(code + ': inconsistent highs snapshot');
}

export function mergeHighs(previous, update, code) {
  validateHighs(update, code);
  const markets = Object.fromEntries(Object.entries(previous?.markets || {}).map(([key, value]) => [key,
    {...value, collected_at: value.collected_at || previous.collected_at}]));
  markets[code] = {...update.markets[code], collected_at: update.collected_at};
  const highs = [...(previous?.highs || []).filter(row => row.market_code !== code), ...update.highs];
  const pullbacks = [...(previous?.pullbacks || []).filter(row => row.market_code !== code), ...update.pullbacks];
  const sectors = {};
  for (const row of highs) sectors[row.sector] = (sectors[row.sector] || 0) + 1;
  const summary = Object.fromEntries(sums.map(key => [key, Object.values(markets).reduce((n, market) => n + (market[key] || 0), 0)]));
  summary.highs = highs.length;
  summary.pullbacks = pullbacks.length;
  summary.coverage_pct = summary.universe ? +(summary.screened / summary.universe * 100).toFixed(1) : 0;
  summary.ratio_pct = summary.screened ? +(highs.length / summary.screened * 100).toFixed(2) : 0;
  [summary.top_sector, summary.top_sector_count] = Object.entries(sectors).sort((a,b) => b[1]-a[1])[0] || ['없음', 0];
  return {...previous, ...update, markets, highs, pullbacks, sectors, summary,
    meta: {...previous?.meta, ...update.meta, partial_refresh_markets: [code],
      market_collected_at: Object.fromEntries(Object.entries(markets).map(([key, market]) => [key, market.collected_at]))}};
}

function observations(value) {
  if (!value) return null;
  return {collected_at: value.collected_at || value.created_at || null, as_of: value.as_of || null,
    markets: value.markets ? Object.fromEntries(Object.entries(value.markets).map(([key, market]) => [key, {as_of:market.as_of || null, collected_at:market.collected_at || value.collected_at || null, coverage_pct:market.coverage_pct}])) : undefined,
    maps: value.maps ? Object.fromEntries(Object.entries(value.maps).map(([key, map]) => [key, {as_of:map.as_of || null, collected_at:map.collected_at || null}])) : undefined,
    assets: value.assets ? Object.fromEntries(Object.entries(value.assets).map(([key, asset]) => [key, asset.date || null])) : undefined};
}

// A failed step is rolled back independently. Successful unrelated outputs stay intact.
export async function executeSteps(steps, {dataDir = DATA, statusFile = path.join(dataDir, 'automated-refresh-status.json'), mode = 'full', now = timestamp} = {}) {
  const previous = read(statusFile);
  const status = {schema_version:1, mode, started_at:now(), state:'running', results:{},
    sections: {...previous?.sections}};
  write(statusFile, status);
  for (const step of steps) {
    const files = (step.files || []).map(name => path.join(dataDir, name));
    const backup = new Map(files.map(file => [file, fs.existsSync(file) ? fs.readFileSync(file) : null]));
    const entry = {started_at:now()};
    try {
      const value = await step.run();
      await step.validate?.(value);
      const snapshot = files.length ? read(files[0]) : value;
      const failures = [...(Array.isArray(snapshot?.failures) ? snapshot.failures : []), ...(step.failures?.(snapshot) || [])];
      Object.assign(entry, {ok:true, state:failures.length ? 'partial' : 'ok', failures, data:observations(snapshot),
        preserved_previous:failures.some(failure => /previous verified|최근 검증 자료 유지/.test(failure))});
    } catch (error) {
      for (const [file, content] of backup) {
        if (content === null) { if (fs.existsSync(file)) fs.unlinkSync(file); }
        else { fs.writeFileSync(file + '.restore', content); fs.renameSync(file + '.restore', file); }
      }
      Object.assign(entry, {ok:false, state:'failed', error:String(error.message || error),
        preserved_previous:[...backup.values()].some(value => value !== null), data:observations(files.length ? read(files[0]) : null)});
    }
    entry.finished_at = now();
    status.results[step.name] = entry;
    status.sections[step.name] = entry;
    write(statusFile, status);
  }
  status.finished_at = now();
  const states = Object.values(status.results).map(entry => entry.state);
  status.state = states.every(state => state === 'ok') ? 'ok' : states.every(state => state === 'failed') ? 'failed' : 'partial';
  write(statusFile, status);
  return status;
}

const load = name => import(pathToFileURL(path.join(WORK, 'runtime-market-bot/integrated', name)).href);

export function buildSteps(mode) {
  if (!MODES[mode]) throw Error('Mode must be morning, afternoon or full');
  const steps = MODES[mode].map(code => ({name:'highs_' + code, files:['highs-latest.json', 'highs-' + code + '-latest.json'], run:async () => {
    const previous = read(path.join(DATA, 'highs-latest.json'));
    const update = await (await load('highs.mjs')).scan({market:code, refresh:true});
    const merged = mergeHighs(previous, update, code);
    write(path.join(DATA, 'highs-latest.json'), merged);
    return merged;
  }}));
  if (mode !== 'afternoon') {
    steps.push({name:'market', files:['latest-market.json', 'report-latest.json', 'report-latest.txt'], run:async () => {
      const previous = read(path.join(DATA, 'latest-market.json'));
      const reports = await load('reports.mjs');
      const data = await reports.collect(); // Collector enforces its original 88% gate.
      for (const group of ['assets', 'sectors', 'series', 'rates']) {
        for (const [key, value] of Object.entries(previous?.[group] || {})) {
          if (data[group]?.[key] == null || (Array.isArray(data[group][key]) && !data[group][key].length)) {
            data[group] ||= {};
            data[group][key] = value;
            data.failures.push(group + '.' + key + ': previous verified observation retained');
          }
        }
      }
      write(path.join(DATA, 'latest-market.json'), data);
      const sections = [reports.highsReport(), reports.marketReport(data), reports.liquidityReport(data)];
      write(path.join(DATA, 'report-latest.json'), {created_at:timestamp(), sections, failures:data.failures});
      fs.writeFileSync(path.join(DATA, 'report-latest.txt'), sections.join('\n\n'));
      return data;
    }});
  }
  if (mode !== 'morning') steps.push({name:'maps', files:['dashboard-markets-latest.json'], run:async () => {
    const previous = read(path.join(DATA, 'dashboard-markets-latest.json'));
    // KR index/flow observations only; US maps come from Finviz, custom KR maps are not collected.
    const data = await (await load('collect-maps.mjs')).collectMaps({onlyKorea:true, skipKoreaMaps:true});
    for (const [key, value] of Object.entries(previous?.indices || {})) if (!data.indices[key]) {
      data.indices[key] = value;
      data.failures.push(key + ': previous verified index retained');
    }
    data.flows = data.flows.map(row => {
      if (Number.isFinite(row.foreign)) return row;
      const old = previous?.flows?.find(value => value.market === row.market && value.instrument === row.instrument && Number.isFinite(value.foreign));
      if (!old) return row;
      data.failures.push(row.market + '/' + row.instrument + ': previous verified flow retained');
      return {...old, refresh_status:row.status, retained_previous:true};
    });
    write(path.join(DATA, 'dashboard-markets-latest.json'), data);
    return data;
  }});
  if (mode !== 'afternoon') {
    steps.push({name:'finviz', files:['finviz-maps-latest.json'], run:async () => (await load('finviz-maps.mjs')).collectFinviz()});
    steps.push({name:'earnings', files:['earnings-latest.json'], run:async () => (await load('earnings.mjs')).collectEarnings()});
  }
  if (mode !== 'morning') {
    steps.push({name:'korea', files:['korea-latest.json'], run:async () => {
      const highs = read(path.join(DATA, 'highs-latest.json'));
      const kr = highs?.markets?.KR;
      const countrySnapshot = read(path.join(DATA, 'highs-KR-latest.json'));
      // Legacy merges omit per-country timestamps; use the verified KR file, never another country's refresh time.
      const krCollectedAt = kr?.collected_at || (countrySnapshot?.markets?.KR?.as_of === kr?.as_of && countrySnapshot?.markets?.KR?.coverage_pct >= 88 ? countrySnapshot.collected_at : null);
      if (!kr || !Number.isFinite(kr.coverage_pct) || kr.coverage_pct < 88 || !validTime(krCollectedAt) || Date.now()-Date.parse(krCollectedAt) > 36*3600000) throw Error('Fresh verified KR snapshot required');
      const previous = read(path.join(DATA, 'korea-latest.json'));
      const result = await (await import('./refresh-korea-flows.mjs')).refreshKoreaFlows();
      result.failures = [];
      for (const row of result.rows) {
        if (!row.flow?.error) continue;
        const old = previous?.rows?.find(value => value.symbol === row.symbol && value.flow?.date && !value.flow.error);
        if (!old) continue;
        result.failures.push(row.symbol + ': previous verified flow retained');
        row.flow = {...old.flow, percentile:old.flow.date === row.as_of ? old.flow.percentile : null,
          refresh_error:row.flow.error, retained_previous:true, status:'이전 검증 수급 유지 · ' + old.flow.date};
      }
      write(path.join(DATA, 'korea-latest.json'), result);
      return result;
    }, failures:data => (data?.rows || []).filter(row => row.flow?.error).map(row => row.symbol + ': ' + row.flow.error)});
    steps.push({name:'funding', files:['korea-funding-latest.json'], run:async () => (await load('korea-funding.mjs')).collectFunding()});
  }
  return steps;
}

export async function main(args = process.argv.slice(2)) {
  const mode = args.find(arg => arg.startsWith('--mode='))?.slice(7) || 'full';
  const steps = buildSteps(mode);
  if (args.includes('--plan')) {
    console.log(JSON.stringify({mode, steps:steps.map(step => step.name), sync:!args.includes('--collect-only')}));
    return;
  }
  fs.mkdirSync(DATA, {recursive:true});
  const lock = path.join(DATA, 'automated-refresh.lock');
  if (fs.existsSync(lock)) {
    const pid = Number(fs.readFileSync(lock, 'utf8'));
    if (!Number.isInteger(pid) || pid <= 0) throw Error('Invalid refresh lock; inspect before retrying');
    try { process.kill(pid, 0); throw Error('Refresh already running'); }
    catch (error) { if (error.code !== 'ESRCH') throw error; fs.unlinkSync(lock); }
  }
  fs.writeFileSync(lock, String(process.pid), {flag:'wx'});
  try {
    const status = await executeSteps(steps, {mode});
    if (!args.includes('--collect-only')) {
      const result = spawnSync(process.execPath, [path.join(WORK, 'sync-dashboard.cjs')], {encoding:'utf8', cwd:WORK});
      status.composition = {ok:result.status === 0, at:timestamp(), exit_code:result.status, error:result.error?.message || (result.status ? result.stderr.trim() : null)};
      write(path.join(DATA, 'automated-refresh-status.json'), status);
      if (result.status !== 0) process.exitCode = 1;
    }
    // Partial collection is a publishable result with explicit failure receipts.
    console.log(JSON.stringify(status));
    return status;
  } finally { fs.unlinkSync(lock); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
