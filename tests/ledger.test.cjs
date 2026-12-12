const {test} = require('node:test');
const assert = require('node:assert/strict');
const D = require('../assets/ld-domain.js');
const R = require('../assets/ld-report.js');

const share = {id:'s', episode:2, date:'2026-12-04', title:'案例分析', attendees:6, duration:30};
const manual = {id:'m', date:share.date, course:'团队协作', project:'AI 分享月', people:8, duration:1};

test('同日不同主题是两场分享，保存时不能覆盖当天唯一的手工记录', () => {
  const state = {sessions:[{...manual}], aiShares:[]};
  D.upsertShare(state, {...share}, ()=>'new');
  assert.deepEqual(state.sessions[0], manual);
  assert.equal(state.aiShares[0].linkedSessionId, 'new');
  assert.equal(D.shareEvents(state).length, 2);
  const d = R.aggregate(state, R.period('month','2026-12','2026-12-12'));
  assert.deepEqual([d.sessions.length,d.shares.length,d.people,d.hours], [2,2,14,11]);
});

test('制作期号相同，不会挪用旧培训或已关联其他分享的记录', () => {
  const old = {...manual,source:'ai_share',project:'AI分享月(第2期)',date:'2025-12-04'};
  const other = {...old,id:'other',sourceId:'another',date:share.date,course:share.title};
  const state = {sessions:[{...old},{...other}],aiShares:[]};
  D.upsertShare(state, {...share}, ()=>'new');
  assert.deepEqual(state.sessions.slice(0,2),[old,other]);
  assert.equal(state.sessions.length,3);
  assert.equal(D.linkedSession(state.sessions,state.aiShares[0]).id,'new');
  assert.equal(D.linkedSession(state.sessions,{...share,linkedSessionId:'other'}).id,'new');
});

test('补齐未关联的分享时用本次日期和主题匹配，后续改期保留关联和培训备注', () => {
  const target = {...manual,id:'target',course:' 案例 分析 ',note:'保留这条培训备注'};
  const state = {sessions:[{...manual},target],aiShares:[{...share,title:manual.course,attendees:null}]};
  D.upsertShare(state,{...share},()=>assert.fail('不应重复新增'));
  D.upsertShare(state,{...share,date:'2026-12-05',title:'更新主题'},()=>assert.fail('不应重复新增'));
  assert.equal(state.aiShares[0].linkedSessionId,'target');
  assert.deepEqual(state.sessions[0],manual);
  assert.deepEqual([target.date,target.course,target.note],['2026-12-05','更新主题','保留这条培训备注']);
});

test('同一制作阶段的两项任务可以分别勾选，预览不创建待办', () => {
  const template = [{name:'海报',stage:'produce'},{name:'播客',stage:'produce'}], tasks=[];
  const view = () => D.taskPreview(tasks,3,template,{},'station');
  const [poster,podcast] = view();
  assert.notEqual(poster.id,podcast.id);
  assert.deepEqual(tasks,[]);
  tasks.push({...podcast,done:true});
  assert.deepEqual(view().map(t=>t.done),[false,true]);
  assert.equal(tasks.length,1);
});

test('开销按归属月筛选，台账显示全部，实际支出和预算比较排除未来开销', () => {
  const asOf='2026-12-12',month='2026-11';
  const state = {expenses:[
    {id:'backfill',month,date:'2026-12-03',type:'regular',amount:100},
    {id:'future',month,date:'2026-12-25',type:'regular',amount:50},
    {id:'other',month:'2026-12',date:'2026-11-30',type:'special',amount:200},
    {id:'missing',month,date:'2026-11-30',type:'special',amount:null}
  ]};
  assert.deepEqual(D.search(state.expenses,'',month,[]).map(e=>e.id),['backfill','future','missing']);
  const d=R.aggregate(state,R.period('month',month,asOf));
  const summary=R.spending(state,[month],asOf);
  assert.deepEqual(summary.spend,{value:100,pending:1});
  assert.equal(d.spend,summary.spend.value);
  assert.equal(d.pending.spend,summary.spend.pending);
  assert.deepEqual(R.spending(state,[month],asOf,'special').spend,{value:null,pending:1});
  assert.deepEqual(R.spending(state,[month],asOf,'regular').spend,{value:100,pending:0});
  assert.equal(R.spending(state,[month],'2026-12-25','regular').spend.value,150);
});
