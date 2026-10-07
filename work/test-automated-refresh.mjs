import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {buildSteps, executeSteps, mergeHighs} from './automated-refresh.mjs';

const fixture = (code, date, coverage=100) => ({collected_at:date+'T09:00:00Z',
  markets:{[code]:{as_of:date, universe:100, screened:coverage, coverage_pct:coverage, highs:1, pullbacks:0}},
  highs:[{market_code:code, as_of:date, symbol:code+'1', sector:'Tech'}], pullbacks:[]});

test('country merge preserves other markets and their real timestamps', () => {
  const previous = mergeHighs(null, fixture('KR', '2026-09-25'), 'KR');
  const next = mergeHighs(previous, fixture('US', '2026-09-28'), 'US');
  assert.equal(next.markets.KR.as_of, '2026-09-25');
  assert.equal(next.markets.KR.collected_at, '2026-09-25T09:00:00Z');
  assert.equal(next.markets.US.collected_at, '2026-09-28T09:00:00Z');
  assert.equal(next.summary.highs, 2);
  assert.equal(next.highs.length, 2);
});

test('88% threshold rejects low and malformed coverage', () => {
  for (const coverage of [87.9, NaN, null]) assert.throws(() => mergeHighs(null, fixture('US', '2026-09-28', coverage), 'US'));
  assert.doesNotThrow(() => mergeHighs(null, fixture('US', '2026-09-28', 88), 'US'));
});

test('failed collector writes roll back without blocking later sections', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'refresh-test-'));
  try {
    const old = JSON.stringify({collected_at:'2026-09-25T00:00:00Z', as_of:'2026-09-24', rows:[1]});
    fs.writeFileSync(path.join(directory, 'failed.json'), old);
    const status = await executeSteps([
      {name:'bad', files:['failed.json', 'new.json'], run:async () => {
        fs.writeFileSync(path.join(directory, 'failed.json'), '{broken');
        fs.writeFileSync(path.join(directory, 'new.json'), '{}');
        throw Error('Provider unavailable');
      }},
      {name:'good', files:['good.json'], run:async () => fs.writeFileSync(path.join(directory, 'good.json'), JSON.stringify({as_of:'2026-09-28'}))},
    ], {dataDir:directory});
    assert.equal(fs.readFileSync(path.join(directory, 'failed.json'), 'utf8'), old);
    assert.equal(fs.existsSync(path.join(directory, 'new.json')), false);
    assert.equal(status.results.good.ok, true);
    assert.equal(status.results.bad.data.as_of, '2026-09-24');
    assert.equal(status.results.bad.preserved_previous, true);
    assert.equal(status.state, 'partial');
    const second = await executeSteps([{name:'other', run:async () => ({as_of:'2026-09-29'})}], {dataDir:directory});
    assert.equal(second.sections.bad.state, 'failed');
    assert.equal(second.results.bad, undefined);
  } finally {
    assert.ok(path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep + 'refresh-test-'));
    fs.rmSync(directory, {recursive:true, force:true});
  }
});

test('morning and afternoon select deterministic independent sections', () => {
  assert.deepEqual(buildSteps('morning').map(step => step.name), ['highs_US','highs_CN','highs_TW','market','finviz','earnings']);
  assert.deepEqual(buildSteps('afternoon').map(step => step.name), ['highs_KR','highs_JP','maps','korea','funding']);
  assert.throws(() => buildSteps('unknown'));
});
