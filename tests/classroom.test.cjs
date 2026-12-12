const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../assets/ld-classroom.js');
const R=require('../assets/ld-report.js');
const D=require('../assets/ld-domain.js');
const asOf='2026-12-12', month=R.period('month','2026-12',asOf);
const course={id:'c',date:'2026-12-03',course:'实操',people:8,duration:1.5};
const share={id:'s',episode:2,title:'分享',date:'2026-12-11',duration:90,attendees:null};
const full={...share,attendees:12};
const sample=()=>({sessions:[{...course}],aiShares:[{...share}]});

test('每席保留单场身份，大班的末席计数准确，绘制量不随人数无限增长',()=>{
  for(let n=1;n<=140;n++){
    const rows=[{id:'a',people:n-1},{id:'b',people:1}];
    const {marks,grouped,legend}=C.seating(rows,n);
    assert.ok(marks.length<=66);
    assert.equal(new Set(marks.map(m=>m.id)).size,marks.length);
    for(const m of marks){
      assert.ok(m.x>m.size/2&&m.x<100-m.size/2);
      assert.ok(m.y>m.size/2&&m.y<100-m.size/2);
    }
    if(!grouped){
      assert.equal(marks.length,n);
      assert.equal(marks.filter(m=>m.index===1).length,1);
    }else{
      const unit=Math.ceil(n/66);
      assert.equal(marks.length,Math.ceil(n/unit));
      if(n%unit)assert.ok(legend.includes('末席 '+n%unit+' 人次'));
    }
  }
  assert.equal(C.seating([{id:'big',people:120000}],120000).marks.length,66);
  for(const n of [null,0])assert.equal(C.seating([],n).marks.length,0);
});

test('没有人数、明确零人和上月数据未齐时，首页不做虚假的增减判断',()=>{
  const current=R.aggregate(sample(),month);
  const prior={people:4,pending:{people:0}};
  assert.match(C.headline(current,prior).join(''),/两倍/);
  assert.doesNotMatch(C.headline(current,{people:4,pending:{people:1}}).join(''),/上月/);
  const zero=R.aggregate({sessions:[{...course,people:0}]},month);
  assert.match(C.headline(zero,prior).join(''),/少 4 人次/);
  const unknown=R.aggregate({sessions:[{...course,people:null}]},month);
  assert.match(C.headline(unknown,prior).join(''),/待补/);
  assert.doesNotMatch(C.summary(unknown,prior),/0 人次|0 人时/);
});

test('年度聚焦实际月份，峰值并列时不虚构单月第一',()=>{
  const d=R.aggregate({sessions:[course,{...course,id:'nov',date:'2026-11-01',people:20}]},R.period('ytd','2026-12',asOf));
  assert.match(C.headline(d,null).join(''),/11 月参训人次最多/);
  d.sessions[1].people=8;
  assert.doesNotMatch(C.headline(d,null).join(''),/最多/);
});

test('补分享、同步其它记录、撤销，只反转这笔分享和新增培训',()=>{
  const s=sample();
  const changes=C.plan(s,'aiShares',full,()=>'linked');
  assert.deepEqual(s,sample());
  let saves=0;
  C.apply(s,changes,()=>saves++);
  const d=R.aggregate(s,month);
  assert.deepEqual([d.sessions.length,d.people,d.hours,d.shares.length],[2,20,30,1]);
  assert.match(C.summary(d),/20 人次，累计 30 人时/);
  assert.equal(D.linkedSession(s.sessions,s.aiShares[0]).id,'linked');
  s.sessions[0].people=10;
  C.apply(s,changes,()=>saves++,true);
  assert.deepEqual(s.aiShares,[share]);
  assert.deepEqual(s.sessions,[{...course,people:10}]);
  assert.equal(saves,2);
  assert.throws(()=>C.apply(s,changes,()=>{},true),/已有新改动/);
});

test('匹配手工记录不新增场次，撤销恢复原备注与关联状态，后续改动受保护',()=>{
  const s=sample();
  s.sessions.push({...course,id:'prior',date:full.date,course:full.title,note:'原备注',project:'AI 分享月'});
  const before=structuredClone(s);
  const changes=C.plan(s,'aiShares',full,()=>assert.fail('重复新建'));
  C.apply(s,changes,()=>{});
  assert.equal(s.sessions.length,2);assert.equal(s.sessions[1].people,12);
  C.apply(s,changes,()=>{},true);
  assert.deepEqual(s,before);
  C.apply(s,changes,()=>{});
  s.sessions[1].note='补充说明';
  assert.throws(()=>C.apply(s,changes,()=>{},true),/新改动/);
  assert.equal(s.sessions[1].note,'补充说明');
  assert.equal(s.aiShares[0].attendees,12);
});

test('本机写入失败不残留半笔，重试后只出现一次，撤销失败也能恢复',()=>{
  const s=sample(),changes=C.plan(s,'aiShares',full,()=>'linked');
  const fail=()=>{throw Error('本机保存失败')};
  assert.throws(()=>C.apply(s,changes,fail),/失败/);assert.deepEqual(s,sample());
  C.apply(s,changes,()=>{});
  const after=structuredClone(s);
  assert.throws(()=>C.apply(s,changes,fail,true),/失败/);assert.deepEqual(s,after);
  assert.deepEqual(C.plan(s,'aiShares',full,()=>assert.fail('额外写入')),[]);
});

test('新建与更新的广播站、开销使用同一记录，撤销保留其他字段',()=>{
  const s=sample();
  s.aiStations=[{id:'b',total:100,views:null,collectionState:'pending',date:asOf}];
  s.expenses=[];
  const before=structuredClone(s);
  const a=C.plan(s,'aiStations',{id:'b',views:0,collectionState:'collected'});
  const b=C.plan(s,'expenses',{id:'e',amount:100,month:'2026-12',date:asOf});
  for(const x of [a,b])C.apply(s,x,()=>{});
  const d=R.aggregate(s,month);
  assert.equal(D.stationMetric(d.stations[0]).value,0);assert.equal(d.spend,100);
  for(const x of [a,b])C.apply(s,x,()=>{},true);
  assert.deepEqual(s,before);
});

test('保存任一步骤失败都保留上次台账，重试能持久保存且不会重复',()=>{
  require('../assets/ld-sync.js');
  for(const failedKey of ['data_sync_meta','data']){
    const state=sample(),before=structuredClone(state),stored=new Map();
    let fail=false;
    const controller=createLDSync({
      storage:{
        getItem:k=>stored.get(k)??null,
        setItem:(k,v)=>{if(fail&&k===failedKey)throw Error('quota');stored.set(k,v)}
      },
      key:'data',getState:()=>state,applyState:()=>{},getSettings:()=>({enabled:false})
    });
    controller.acceptRemote(before);
    const changes=C.plan(state,'aiShares',full,()=>'new');
    fail=true;
    assert.throws(()=>C.apply(state,changes,controller.save),/保存失败/);
    assert.deepEqual(JSON.parse(stored.get('data')),before);
    assert.equal(controller.hasPending(),false);
    assert.equal(JSON.parse(stored.get('data_sync_meta')).dirty,false);
    fail=false;
    C.apply(state,changes,controller.save);
    assert.equal(JSON.parse(stored.get('data')).sessions.length,2);
    assert.equal(controller.hasPending(),true);
  }
});
