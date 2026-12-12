/* 切换期间只显示真实数值。趋势、对比和「怎么算」共用同一份统计。 */
(() => {
  const R = window.LDReport, $ = id => document.getElementById(id);
  if (!R) return;
  const METRICS = [
    ['statSessions', d => d.sessions.length],
    ['statHours', d => d.hours],
    ['statMonthPeople', d => d.people],
    ['statMonthSpend', d => d.spend],
  ];

  // 月度看截至所选月的近 12 个月；年度累计看当年 1 月到所选月。
  function months() {
    const month = $('overviewMonth')?.value || R.today().slice(0, 7);
    const ytd = document.querySelector('.period-switch [data-period="ytd"]')?.classList.contains('active');
    const [y, m] = month.split('-').map(Number), out = [];
    const n = ytd ? m : 12;
    for (let i = n - 1; i >= 0; i--) { const d = new Date(Date.UTC(y, m - 1 - i, 1)); out.push(d.toISOString().slice(0, 7)); }
    return out;
  }

  function spark(values, labels, ongoing) {
    const W = 200, H = 34, pad = 3, known = values.filter(v => v !== null);
    if (known.length < 2) return '';
    const max = Math.max(...known, 0), min = 0, span = max - min || 1;
    const x = i => pad + (W - pad * 2) * (values.length === 1 ? 0 : i / (values.length - 1));
    const y = v => H - pad - (H - pad * 2) * ((v - min) / span);
    // 缺数断开成几段，各自成线
    const runs = []; let run = [];
    values.forEach((v, i) => { if (v === null) { if (run.length) runs.push(run); run = []; } else run.push([x(i), y(v)]); });
    if (run.length) runs.push(run);
    const path = r => 'M' + r.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L');
    // 本月还没过完：最后一段画虚线，避免读成下滑
    const tail = ongoing && run.length > 1 && values[values.length - 1] !== null ? runs[runs.length - 1].splice(-2, 2) : null;
    if (tail) runs[runs.length - 1].push(tail[0]);
    const line = runs.filter(r => r.length).map(path).join('');
    if (tail) runs[runs.length - 1].push(tail[1]);
    const area = runs.filter(r => r.length > 1).map(r => `M${r[0][0].toFixed(1)} ${H}L` + r.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L') + `L${r[r.length - 1][0].toFixed(1)} ${H}Z`).join('');
    const li = values.length - 1, last = values[li];
    const dot = last === null ? '' : `<circle class="dot" cx="${x(li).toFixed(1)}" cy="${y(last).toFixed(1)}" r="3"/>`;
    return `<svg class="mz-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${labels[0]} 至 ${labels[li]} 每月趋势"><path class="area" d="${area}"/><path class="line" d="${line}"/>${tail ? `<path class="line ongoing" d="${path(tail)}"/>` : ''}${dot}</svg>`;
  }
  // 与图表横轴同一写法：同一年写「10月」，跨年都写「25.11」「26.10」
  const short = (m, ref, cross) => cross ? `${m.slice(2, 4)}.${m.slice(5, 7)}` : `${Number(m.slice(5))}月`;

  const knownMonths=values=>values.length===1?'仅有一个月，暂不显示趋势':'可用月份不足，暂不显示趋势';
  function drawSparks() {
    const list = months(), unavailable=['failed','loading'].includes(window.LDLoadInfo?.status);
    const data = unavailable ? [] : list.map(m => window.getDashboardAggregate('month',m));
    const cross = list[0].slice(0, 4) !== list[list.length - 1].slice(0, 4);
    for (const [id, get] of METRICS) {
      const card = $(id)?.closest('.stat-card');
      if (!card) continue;
      card.querySelectorAll('.mz-spark,.mz-spark-cap').forEach(n => n.remove());
      const values = data.map(d => { const v = get(d); return v === null || v === undefined ? null : Number(v); });
      const svg = spark(values, list, list[list.length - 1] === R.today().slice(0, 7));
      if (!svg) {
        const hint=unavailable?'':knownMonths(values);
        card.querySelector('.stat-desc').insertAdjacentHTML('beforebegin',`<span class="mz-spark empty-spark">${hint}</span><div class="mz-spark-cap" aria-hidden="true"></div>`);
        continue;
      }
      card.querySelector('.stat-desc').insertAdjacentHTML('beforebegin', svg + `<div class="mz-spark-cap" aria-hidden="true"><span>${short(list[0], 0, cross)}</span><span>${short(list[list.length - 1], 0, cross)}</span></div>`);
    }
  }

  // 月度给上期差额，累计给其中当月的贡献。两个位置同高。
  const num = v => Number(v).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
  function drawDeltas() {
    document.querySelectorAll('#page-dashboard .mz-delta').forEach(n => n.remove());
    const ytd = document.querySelector('.period-switch [data-period="ytd"]')?.classList.contains('active');
    const month = $('overviewMonth')?.value;
    if (!month || ['loading', 'failed'].includes(window.LDLoadInfo?.status)) return;
    const current = R.period('month', month);
    const previous = R.comparisonPeriod(current);
    const cur = window.getDashboardAggregate('month');
    const label = `${Number(previous.month.slice(5))} 月${current.partialMonth ? '同期' : ''}`;
    const pct = (d, b) => Number(b) ? `（${d > 0 ? '+' : '−'}${Math.round(Math.abs(d) / Number(b) * 100)}%）` : '';
    const chip = (id, text, kind, title) => $(id)?.insertAdjacentHTML('afterend', `<span class="mz-delta ${kind}" title="${title}">${text}</span>`);
    if (ytd) {
      const units=[' 场',' 人时',' 人次',''];
      METRICS.forEach(([id,get],i)=>{
        const value=get(cur);
        const text=value==null?'待补':(i===3?R.money(value):num(value))+units[i];
        chip(id, `${Number(month.slice(5))} 月 ${text}`, 'flat', `其中 ${cur.period.range} 为 ${text}`);
      });
      return;
    }
    const before=R.aggregate(state, previous);
    for (const [id, get] of METRICS.slice(0, 3)) {
      const a = get(cur), b = get(before);
      if (a==null || b==null) {
        chip(id,'暂无可比数据','flat',a==null?'本期数据待补':'对比期数据待补');
        continue;
      }
      const d = Math.round((Number(a) - Number(b)) * 100) / 100;
      chip(id, d === 0 ? `与 ${label}持平` : `<span class="mz-delta-ctx">比 ${label}</span>${d > 0 ? '多' : '少'} ${num(Math.abs(d))}${pct(d, b)}`, d > 0 ? 'up' : d < 0 ? 'down' : 'flat',
        `${previous.range}：${num(b)}`);
    }
    // 四张卡同一结构：支出看预算使用率，没设预算也占位说明
    if (cur.budget && cur.spend !== null) chip('statMonthSpend', `预算已用 ${Math.round(cur.spend / cur.budget * 100)}%`, cur.spend > cur.budget ? 'over' : 'flat', `本月预算 ¥${num(cur.budget)}`);
    else chip('statMonthSpend', `${Number(month.slice(5))} 月 ${cur.expenses.length} 笔开销`, 'flat', '开销按归属月份统计');
  }

  // 每组统一字号。先还原、再批量测量、最后一次写回；不逐帧改文字。
  const groups=[METRICS.map(([id])=>$(id)),['statYearSessions','statYearPeople','statYearHours','statYearSpend'].map($)];
  function fitAll(){
    const visible=groups.filter(nodes=>nodes[0]?.offsetWidth);
    for(const nodes of visible) for(const n of nodes)n.style.fontSize='';
    const sizes=visible.map(nodes=>{
      const base=parseFloat(getComputedStyle(nodes[0]).fontSize);
      const ratio=Math.min(...nodes.map(n=>n.clientWidth/Math.max(n.scrollWidth,1)));
      return ratio<1 ? Math.max(18,Math.floor(base*ratio))+'px' : '';
    });
    visible.forEach((nodes,i)=>nodes.forEach(n=>n.style.fontSize=sizes[i]));
  }
  window.fitHero=fitAll;
  const grid=document.querySelector('#page-dashboard > .stats-grid');
  let width=0;
  new ResizeObserver(([entry])=>{
    if(width!==entry.contentRect.width) { width=entry.contentRect.width; if(width)fitAll(); }
  }).observe(grid);
  window.renderHero = function () {
    drawSparks();
    drawDeltas();
    fitAll();
  };
})();
