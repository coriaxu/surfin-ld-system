/* 教室只读取本期报告。人次与席位分开，放大单场时仍给出准确人数。 */
(function(root, factory) {
  if (typeof module==='object' && module.exports) module.exports=factory(require('./ld-domain.js'),require('./ld-report.js'));
  else root.LDClassroom=factory(root.LDDomain,root.LDReport);
})(globalThis,(D,R)=>{
  const {number}=D, {fmt}=R;
  const count=s=>Math.max(0,number(s.people)??0);
  function places(n){
    const rows=n<8?1:n<20?2:n<35?3:n<56?4:5;
    const radii=Array.from({length:rows},(_,i)=>rows===1?36:26+i*20/(rows-1));
    const sum=radii.reduce((a,b)=>a+b,0), seats=[];
    for(const r of radii){
      const size=r===radii.at(-1)?n-seats.length:Math.round(n*r/sum);
      for(let i=0;i<size;i++){
        const angle=148*((i+.5)/size-.5), a=angle*Math.PI/180;
        seats.push({x:50+r*Math.sin(a),y:(51-r*Math.cos(a))*1.88,angle});
      }
    }
    return seats.sort((a,b)=>a.angle-b.angle||a.y-b.y);
  }

  function seating(rows,total){
    if(!total || total<0 || !Number.isSafeInteger(total))return {marks:[],legend:''};
    // 大班按总人次等分，最多 66 席。末席不足一组时单独标明。
    const unit=Math.ceil(total/66), n=Math.ceil(total/unit);
    const size=Math.min(7.2,Math.sqrt(28/n)*7.25,n>=56?4.35:n>=35?5.85:9);
    const marks=places(n);
    let i=0;
    for(let j=rows.length-1;j>=0 && i<n;j--){
      const s=rows[j];
      const end=unit===1?i+count(s):n;
      while(i<end && i<n){
        const index=unit===1?j:-1;
        Object.assign(marks[i],{index,id:unit===1?s.id+'-'+(end-i):'group-'+i,size});
        i++;
      }
    }
    const last=total%unit;
    const legend=unit===1?'每个座位代表 1 人次':'每席 '+fmt(unit)+' 人次'+(last?' · 末席 '+fmt(last)+' 人次':'');
    return {marks,legend,grouped:unit>1};
  }

  function headline(d,prior){
    const p=d.period,n=d.sessions.length;
    if(!n) return ['这段时间还没记培训',d.stations.length?'已发布 '+d.stations.length+' 期广播。':'登记后，学员会在这里入座。'];
    const first='已计入 '+fmt(n)+' 场培训，';
    if(d.pending.people)return [first,'还有 '+d.pending.people+' 场人数待补。'];
    if(p.mode==='ytd'&&p.months.length>1){
      const months=new Map();
      for(const s of d.sessions){
        const month=Number(s.date.slice(5,7));
        months.set(month,(months.get(month)||0)+count(s));
      }
      const peak=Math.max(...months.values());
      const best=[...months.keys()].filter(month=>months.get(month)===peak);
      if(peak>0&&best.length===1)return [first,best[0]+' 月参训人次最多。'];
    }
    if(!prior || prior.sessions===0 || prior.pending.people || prior.people===null)return [first,'共 '+fmt(d.people)+' 人次参加。'];
    const diff=d.people-prior.people,ref=p.partialMonth?'上月同期':'上月';
    if(!diff)return [first,'参训人次与'+ref+'持平。'];
    if(prior.people>0 && d.people===2*prior.people)return [first,'人次是'+ref+'的两倍。'];
    return [first,'比'+ref+(diff>0?'多 ':'少 ')+fmt(Math.abs(diff))+' 人次。'];
  }

  function summary(d,prior){
    const {period:p,pending,stations,shares,finance}=d;
    const parts=[];
    if(d.sessions.length){
      const entries=[d.sessions.length+' 场培训'];
      if(d.people!==null)entries.push((pending.people?'已知 ':'共 ')+fmt(d.people)+' 人次');
      if(d.hours!==null)entries.push((pending.hours?'已知 ':'累计 ')+fmt(d.hours)+' 人时');
      let totals='已计入 '+entries.join('，')+'。';
      if(pending.hours)totals+='其中 '+pending.hours+' 场的人数或时长待补，人时只合计已知值。';
      if(prior&&prior.sessions!==0&&!pending.people&&!prior.pending.people&&prior.people!==null){
        const change=d.people-prior.people;
        totals+='参训人次'+(change?'比':'与')+(p.partialMonth?'上月同期':'上月')+(change?(change>0?'增加 ':'减少 ')+fmt(Math.abs(change))+' 人次':'持平')+'。';
      }
      parts.push(totals);
      const example=p.mode==='ytd'?d.sessions.reduce((a,b)=>count(a)>=count(b)?a:b):d.sessions.find(s=>count(s)>0);
      if(example && count(example)>0){
        const when=Number(example.date.slice(5,7))+' 月 '+Number(example.date.slice(8))+' 日';
        parts.push(when+'的「'+(example.course||'未命名课程')+'」有 '+fmt(count(example))+' 人参加'+(R.hours(example)===null?'':'，计 '+fmt(R.hours(example))+' 人时')+'。');
      }
    }else parts.push('本期暂无培训记录。');
    if(stations.length){
      const rates=stations.map(s=>D.stationMetric(s).value).filter(v=>v!==null);
      parts.push('AI 广播站发布 '+stations.length+' 期'+(rates.length?'，已回收的 '+rates.length+' 期平均查看率为 '+fmt(rates.reduce((v,x)=>v+x,0)/rates.length)+'%':'，查看数据待回收')+'。');
    }
    if(shares.length){
      const missing=shares.filter(x=>x.people===null||!x.minutes).length;
      parts.push('AI 分享月记录 '+shares.length+' 场'+(missing?'，其中 '+missing+' 场待补人数或时长':'')+'。');
    }
    if(finance.length)parts.push('金融小百科发布 '+finance.length+' 期。');
    if(d.expenses.length)parts.push('项目开销 '+d.expenses.length+' 笔'+(d.spend===null?'':'，已录入 '+R.money(d.spend))+(pending.spend?'，'+pending.spend+' 笔金额待补':'')+'，不含项目报销。');
    return parts.join('\n');
  }

  // 与台账共用分享关联规则。撤销只反转本次修改的记录，不恢复整库快照。
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function plan(state,key,payload,uid){
    const original=state[key].find(x=>x.id===payload.id);
    const next={...original,...payload};
    const patches=[];
    function add(table,before,after){
      if(!same(before,after))patches.push({table,id:after.id,before:before&&{...before},after});
    }
    if(key==='aiShares'){
      const prior=D.linkedSession(state.sessions,original||next)||D.matchingSession(state.sessions,next);
      const draft={aiShares:original?[{...original}]:[],sessions:prior?[{...prior}]:[]};
      D.upsertShare(draft,next,uid);
      if(draft.sessions.length)add('sessions',prior,draft.sessions[0]);
    }
    add(key,original,next);
    return patches;
  }
  function compatible(state,patches,side){
    return patches.every(p=>same(state[p.table].find(x=>x.id===p.id),p[side]));
  }
  function apply(state,patches,save,undo=false){
    const source=undo?'after':'before',target=undo?'before':'after';
    if(!compatible(state,patches,source))throw Error('这条记录已有新改动，请查看最新数据。');
    const old={};
    for(const p of patches){
      const list=state[p.table];
      old[p.table]=list;
      const next=p[target];
      if(!next)state[p.table]=list.filter(x=>x.id!==p.id);
      else if(!p[source])state[p.table]=[...list,{...next}];
      else state[p.table]=list.map(x=>x.id===p.id?{...next}:x);
    }
    try{save()}catch(error){Object.assign(state,old);throw error}
  }
  return {seating,headline,summary,plan,apply,compatible};
});
