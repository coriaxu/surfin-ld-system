const {test}=require('node:test');const assert=require('node:assert/strict');const R=require('../assets/ld-report.js');const D=require('../assets/ld-domain.js');
const asOf='2026-10-13',p=(mode,month)=>R.period(mode,month,asOf);
const data={sessions:[{id:'prior',date:'2025-12-31',people:90,duration:1},{id:'jan',date:'2026-01-01',people:3,duration:2},{id:'sep',date:'2026-09-30',people:4,duration:1.5},{id:'oct',date:'2026-10-01',people:2,duration:1},{id:'future',date:'2026-10-31',people:80,duration:2}],expenses:[{id:'e1',date:'2026-10-02',month:'2026-09',amount:0.1},{id:'e2',date:'2026-09-05',month:'2026-09',amount:0.2},{id:'e3',date:'2026-10-31',month:'2026-09',amount:50}],budgets:[]};
test('January YTD equals monthly; no prior year or later month leaks',()=>{const a=R.aggregate(data,p('ytd','2026-01')),b=R.aggregate(data,p('month','2026-01'));for(const k of ['sessions','people','hours','spend','budget'])assert.deepEqual(a[k],b[k]);const sep=R.aggregate(data,p('ytd','2026-09'));assert.deepEqual(sep.sessions.map(s=>s.id),['sep','jan']);assert.equal(sep.hours,12);assert.equal(sep.people,7);});
test('current month ends today, historical year permits December, future month clamps',()=>{assert.equal(p('ytd','2026-10').end,asOf);assert.equal(p('ytd','2026-12').month,'2026-10');assert.equal(p('ytd','2025-12').end,'2025-12-31');assert.equal(p('month','2024-02').end,'2024-02-29');assert.equal(R.aggregate(data,p('ytd','2026-10')).sessions.length,3);assert.throws(()=>p('month','2026-13'));});
test('empty month retains earlier YTD, changes across years reset correctly',()=>{assert.equal(R.aggregate(data,p('month','2026-08')).sessions.length,0);assert.equal(R.aggregate(data,p('ytd','2026-08')).sessions.length,1);assert.equal(R.aggregate(data,p('ytd','2025-12')).people,90);});
test('AI shares use linked session once and reflect date edits without double counting',()=>{const state={sessions:[],aiShares:[]};D.upsertShare(state,{id:'share',date:'2026-09-01',episode:1,title:'AI',attendees:3,duration:90},()=> 'linked');let d=R.aggregate(state,p('ytd','2026-09'));assert.equal(d.sessions.length,1);assert.equal(d.shares.length,1);assert.equal(d.hours,4.5);D.upsertShare(state,{id:'share',date:'2026-10-01',episode:2,title:'AI',attendees:4,duration:90},()=> 'other');assert.equal(R.aggregate(state,p('ytd','2026-09')).sessions.length,0);assert.equal(R.aggregate(state,p('ytd','2026-10')).sessions.length,1);});
test('missing values stay unknown, known zero stays zero, partial hours only count valid pairs',()=>{const s={sessions:[{date:'2026-09-01',people:null,duration:2}]};let d=R.aggregate(s,p('month','2026-09'));assert.equal(d.people,null);assert.equal(d.hours,null);assert.equal(d.pending.hours,1);s.sessions.push({date:'2026-09-02',people:0,duration:1},{date:'2026-09-03',people:5,duration:2});d=R.aggregate(s,p('month','2026-09'));assert.equal(d.people,5);assert.equal(d.hours,10);assert.equal(d.pending.hours,1);assert.equal(R.aggregate({},p('month','2026-09')).hours,0);});
test('expenses honor attributed month, exclude future actuals, and round decimals',()=>{const d=R.aggregate(data,p('month','2026-09'));assert.equal(d.spend,0.3);assert.deepEqual(d.expenses.map(e=>e.id),['e1','e2']);assert.equal(d.budget,null);assert.equal(R.aggregate({...data,budgets:[{month:'2026-09',amount:0}]},p('month','2026-09')).budget,0);});
test('partial budgets cannot be presented as complete annual budgets',()=>{const d=R.aggregate({budgets:[{month:'2026-02',amount:200}]},p('ytd','2026-03'));assert.deepEqual(d.missingBudgetMonths,['2026-01','2026-03']);assert.match(R.budgetNote(d),/已录入预算合计/);assert.equal(d.budget,200);});
test('content follows date and publication status, pending records are preserved',()=>{const d=R.aggregate({aiStations:[{date:'2026-01-01',total:10,views:null},{date:'2026-11-01'}],financeWiki:[{date:'2026-09-01',published:true},{date:'2026-09-02',published:false},{date:'2026-10-31',published:true}]},p('ytd','2026-10'));assert.equal(d.stations.length,1);assert.equal(d.pending.stations,1);assert.equal(d.finance.length,1);assert.equal(d.pending.finance,1);});
test('export snapshot matches displayed metrics and all details, immune to subsequent edits',()=>{const source=structuredClone(data);source.sessions.push(...Array.from({length:35},(_,i)=>({id:'x'+i,date:'2026-09-01',course:'课程'+i,lecturer:'讲师'+i,people:2,duration:1})));const d=R.aggregate(source,p('ytd','2026-09')),m=R.model(d);source.sessions[1].people=999;source.expenses[0].amount=999;const o=Object.fromEntries(m.overview);assert.equal(o['培训场次'],d.sessions.length);assert.equal(o['总人时'],d.hours);assert.equal(o['参训人次'],d.people);assert.equal(o['实际支出'],0.3);assert.equal(m.sections.find(s=>s.name==='培训明细').rows.length,37);assert.equal(m.sections.find(s=>s.name==='培训明细').rows.at(-2)[3],'讲师34');assert.deepEqual(m.sections.find(s=>s.name==='实际开销').rows.map(r=>r[3]),[0.1,0.2]);assert.equal(m.filename,'Surfin_Annual_YTD_2026-09');assert.ok(!R.model(d,{includeTraining:false}).sections.some(s=>s.name==='培训明细'));});
test('report content retains manually entered AI share sessions without duplicating linked events',()=>{
 const state={sessions:[{id:'manual',date:'2026-09-15',project:'AI 分享月',course:'分享一',people:31,duration:1},{id:'linked',date:'2026-09-23',project:'AI 分享月',course:'分享二',people:20,duration:1}],aiShares:[{id:'sh',linkedSessionId:'linked',date:'2026-09-23',title:'分享二',attendees:20,duration:60}]};
 const d=R.aggregate(state,p('ytd','2026-09'));assert.equal(d.sessions.length,2);assert.equal(d.shares.length,2);assert.equal(d.people,51);assert.equal(d.hours,51);
 const rows=R.model(d).sections.find(s=>s.name==='AI 分享月').rows;assert.deepEqual(rows.map(r=>r.slice(3)),[[20,60],[31,60]]);
});
test('one-page brief groups effort, compares with last month and flags records that distort totals',()=>{
 const state={sessions:[{date:'2026-10-09',project:'管理者训练营',course:'认可与建设性反馈',people:6,duration:12},{date:'2026-10-09',project:'管理者训练营',course:'认可与建设性反馈',people:6,duration:2},{date:'2026-10-10',project:'：',course:'1对1辅导答疑',people:1,duration:1},{date:'2026-10-11',project:'AI赋能训练营',course:'1对1辅导答疑',people:1,duration:1},{date:'2026-09-20',project:'AI赋能训练营',course:'咖啡交流',people:2,duration:1}],expenses:[{date:'2026-10-02',month:'2026-10',amount:140,desc:'ChatGPT plus'}],aiStations:[{date:'2026-10-08',episode:1,title:'A',views:8,total:10},{date:'2026-10-09',episode:2,title:'B',views:9,total:10}]};
 const d=R.aggregate(state,p('month','2026-10')),prev=R.aggregate(state,R.period('month',R.previousMonth('2026-10'),asOf));
 const b=R.model(d,{previous:prev}).brief;
 assert.equal(R.previousMonth('2026-01'),'2025-12');
 assert.equal(b.projects[0].name,'管理者训练营');assert.equal(b.projects[0].hours,84);assert.equal(b.projects[0].share,98);
 assert.ok(b.projects.some(x=>x.name==='未填项目'));
 assert.equal(b.courses.find(c=>c.name==='1对1辅导答疑').sessions,2);
 assert.deepEqual(b.kpis.map(k=>[k.label,k.value,k.prev]),[['培训场次',4,1],['参训人次',14,2],['培训人时',86,2],['实际支出',140,0]]);
 assert.equal(b.stationAvg,85);
 assert.match(b.checks[0],/单场时长 12 小时.*同日另有 1 条同名课程记录.*72 人时（占本期 84%）/);
 assert.ok(b.checks.some(t=>/1对1辅导答疑」项目未填/.test(t)));
 assert.match(b.headline,/本月完成 4 场培训，覆盖 14 人次、86 人时；投入最多的是「管理者训练营」/);
 assert.match(b.headline,/占人时 84%，核对后总人时可能明显变化/);
 assert.deepEqual(b.outcomes,['「管理者训练营」：主题课推进 1 门（认可与建设性反馈），覆盖 12 人次。','「AI赋能训练营」：1 场 1对1 辅导跟进。','AI 广播站发布 2 期，平均回收率 85%；表现最好的是「B」（90%）。']);
 const y=R.model(R.aggregate(state,p('ytd','2026-10')),{includeBudget:false}).brief;
 assert.ok(y.kpis.every(k=>k.prev===undefined));assert.ok(!y.kpis.some(k=>k.label==='实际支出'));assert.match(y.headline,/^年度累计完成 5 场/);
});
test('published finance conflicts remain visible as review counts in reporting and export',()=>{
 const d=R.aggregate({financeWiki:[{date:'2026-09-01',published:true,read:12,downloads:1,total:10}]},p('ytd','2026-09'));assert.equal(d.finance.length,1);assert.equal(d.pending.financeReview,1);assert.equal(Object.fromEntries(R.model(d).overview)['金融百科待核对'],1);
});
test('report details list newest first even when a later record was entered last',()=>{
 const state={sessions:[{id:'a',date:'2026-10-12'},{id:'b',date:'2026-10-12'},{id:'c',date:'2026-10-01'},{id:'late',date:'2026-10-13'}],expenses:[{id:'e1',date:'2026-10-02',month:'2026-10',amount:1},{id:'e2',date:'2026-10-11',month:'2026-10',amount:1}]};
 const d=R.aggregate(state,p('month','2026-10'));assert.deepEqual(d.sessions.map(s=>s.id),['late','a','b','c']);assert.deepEqual(d.expenses.map(e=>e.id),['e2','e1']);
 assert.deepEqual(R.model(d).sections.find(s=>s.name==='培训明细').rows.map(r=>r[0]),['2026-10-13','2026-10-12','2026-10-12','2026-10-01']);
});

test('monthly comparisons use equal days until month-end, including across years', () => {
  const cases = [
    ['2026-11', '2026-11-11', '2026-10-11'],
    ['2027-01', '2027-01-01', '2026-12-01'],
    ['2024-03', '2024-03-30', '2024-02-29'],
    ['2026-03', '2026-03-30', '2026-02-28'],
    ['2024-02', '2024-02-29', '2024-01-31'],
    ['2026-02', '2026-02-28', '2026-01-31'],
    ['2026-09', '2026-11-11', '2026-08-31'],
  ];
  for (const [month, cutoff, expectedEnd] of cases) {
    const previous = R.comparisonPeriod(R.period('month', month, cutoff));
    assert.equal(previous.start, expectedEnd.slice(0,7) + '-01');
    assert.equal(previous.end, expectedEnd);
  }
  assert.equal(R.comparisonPeriod(R.period('ytd', '2026-11', '2026-11-11')), null);
});

test('the monthly PDF uses the comparison snapshot and prints its actual range', () => {
  const state = {sessions: ['2026-10-11','2026-10-12','2026-11-11'].map(date=>({date}))};
  const current = R.period('month', '2026-11', '2026-11-11');
  const previous = R.aggregate(state, R.comparisonPeriod(current));
  const {brief} = R.model(R.aggregate(state, current), {previous});
  assert.deepEqual([brief.kpis[0].value, brief.kpis[0].prev], [1,1]);
  assert.equal(brief.prevLabel, '上月同期');
  assert.equal(brief.prevRange, '2026-10-01 至 2026-10-11');
});

test('Excel 可以仅导出指定明细，同时保留整份 PDF 的摘要和同期比较',()=>{
  const d=R.aggregate(data,p('month','2026-10'));
  const previous=R.aggregate(data,R.comparisonPeriod(d.period));
  const both=R.model(d,{previous,fullBrief:true,includeBudget:false,includeAI:false,includeFinance:false});
  assert.deepEqual(both.sections.map(s=>s.name),['培训明细']);
  assert.deepEqual(both.brief,R.model(d,{previous}).brief);
  assert.ok(both.brief.kpis.some(k=>k.label==='实际支出'));
});
