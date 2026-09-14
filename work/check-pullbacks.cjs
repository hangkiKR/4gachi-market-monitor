const fs = require('fs');

(async () => {
  const { breakout } = await import('file:///C:/Users/an937/market-bot/integrated/highs.mjs');
  const rows = Array.from({ length: 30 }, (_, i) => ({
    date: `2026-01-${String(i + 1).padStart(2, '0')}`,
    value: i < 28 ? 100 + i : i === 28 ? 130 : 124,
  }));
  const result = breakout(rows);
  if (result.is_high) throw new Error('fixture should have left the high');
  if (!result.pullback_eligible) throw new Error('fixture should qualify as a pullback');
  if (result.correction_pct !== -4.615) throw new Error(`unexpected correction_pct: ${result.correction_pct}`);
  if (result.correction_sessions !== 1) throw new Error(`unexpected correction_sessions: ${result.correction_sessions}`);
  if (!result.recent_high_date || result.recent_high_close !== 130) throw new Error('recent high metadata missing');

  const sixSessions = Array.from({ length: 35 }, (_, i) => ({
    date: `2026-02-${String(i + 1).padStart(2, '0')}`,
    value: i < 28 ? 100 + i : i === 28 ? 130 : 124,
  }));
  const sixResult = breakout(sixSessions);
  if (sixResult.pullback_eligible) throw new Error('six-session-old high should not qualify');

  const html = fs.readFileSync('site/global.html', 'utf8');
  for (const token of ['ht-pullback-view', 'ht-high-count', 'correction_pct', '신고가 이탈']) {
    if (!html.includes(token)) throw new Error(`dashboard token missing: ${token}`);
  }
  console.log(JSON.stringify({ ok: true, correction_pct: result.correction_pct, recent_high_date: result.recent_high_date }));
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
