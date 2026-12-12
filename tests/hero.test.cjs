const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../assets/ld-report.js');

const asOf = '2026-03-12';
const data = {
  sessions: [
    {date:'2025-12-31',people:4,duration:2},
    {date:'2026-01-02',people:0,duration:1},
    {date:'2026-02-03',people:null,duration:1},
    {date:'2026-02-28',people:6,duration:2},
    {date:'2026-03-12',people:5,duration:1.25},
    {date:'2026-03-13',people:15,duration:2}
  ],
  expenses: [
    {date:'2026-03-02',month:'2026-02',amount:125.25},
    {date:'2026-03-12',month:'2026-03',amount:null},
    {date:'2026-03-13',month:'2026-02',amount:60}
  ]
};
for (const mode of ['month','ytd']) {
  test('工作总览的趋势、折叠摘要与当期报告逐月一致 · '+mode,()=>{
    for (const year of [2025,2026]) {
      const points = R.trendYear(data,R.period(mode,year+'-01',asOf));
      assert.equal(points.length,12);
      points.forEach((point,i)=>{
        const month = year+'-'+String(i+1).padStart(2,'0');
        if(month>asOf.slice(0,7))return assert.equal(point,null);
        const p = R.period(mode,month,asOf);
        const report = R.aggregate(data,p), summary = R.totals(data,p);
        assert.equal(point.sessions,report.sessions.length);
        assert.equal(summary.sessions.length,report.sessions.length);
        for (const key of ['people','hours','spend']) {
          assert.equal(point[key],report[key]);
          assert.equal(summary[key],report[key]);
          assert.equal(point.pending[key],report.pending[key]);
        }
      });
    }
  });
}
test('区分零、缺失、未到的月份和未过完的月份，补录费用按归属月计',()=>{
  const month = R.period('month','2026-03',asOf);
  const [jan,feb,mar,apr] = R.trendYear(data,month);
  assert.equal(jan.people,0);
  assert.equal(jan.pending.people,0);
  assert.equal(feb.pending.people,1);
  assert.equal(feb.spend,125.25);
  assert.equal(mar.spend,null);
  assert.equal(mar.sessions,1);
  assert.equal(apr,null);
  const prior = R.trendPoint(data,R.comparisonPeriod(month));
  assert.equal(prior.sessions,1);
  assert.equal(feb.sessions,2);
  assert.equal(prior.people,null);
});
