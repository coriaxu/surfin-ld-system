/* 工作总览：小教室和趋势聚焦共享期间、明细与小结。 */
window.LDClassroomView=function({state,esc,shortDate,save,uid}){
  const $=id=>document.getElementById(id), all=s=>[...$('page-dashboard').querySelectorAll(s)];
  const C=LDClassroom,D=LDDomain,R=LDReport,M=LDMotion;
  const {fmt,hours}=R,{number}=D;
  const room=$('classroom'),trend=$('trendFocus'),desk=$('deskActivity'),action=$('deskAction');
  const pick=(label,cmd)=>`<button type="button" class="desk-link" data-desk="${cmd}">${label}</button>`;
  const edit=(kind,id,label='编辑记录')=>`<button type="button" class="desk-link" data-action="edit-${kind}" data-record="${esc(id)}">${label}</button>`;
  const live=message=>$('deskLive').textContent=message;
  const count=(v,unit)=>v===null?'待补':fmt(v)+' '+unit;
  const money=v=>R.money(number(v));
  const when=p=>p.mode==='month'?Number(p.month.slice(5))+' 月':p.year+' 年度累计';
  const briefName=p=>p.mode==='month'?'月度小结':'数据小结';
  const color=i=>'var(--mz-series-'+(i%4+1)+')';
  const range=p=>Number(p.month.slice(5))+' 月'+(p.partialMonth?'前 '+Number(p.end.slice(8))+' 天':'');
  const unavailable=()=>LDDataLoad.unavailable(window.LDLoadInfo.status);
  let data,previous,content,periodKey,scene='room',tab='training',open=-1,limit=8;
  let receipt,editing,seatIndex=-1,seating,showCompare=false;
  const seats=new Map();

  function activate(selector,key,current){
    for(const b of all(selector)){
      const on=b.dataset[key]===current;
      b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));
    }
  }
  function setScene(next,metric){
    if(scene===next)return;
    scene=next;
    const study=scene==='room';
    M.reflow([desk],()=>{
      activate('[data-scene]','scene',scene);
      room.hidden=!study;trend.hidden=study;annual.hidden=study;
      if(study){
        $('roomDates').append($('trendRange'));
        renderRoom(true);
      }else{
        trend.before($('trendRange'));
        if(metric){
          const choice=trend.querySelector('[data-metric="'+metric+'"]');
          choice.click();choice.focus({preventScroll:true});
        }
      }
    });
    M.enter(study?room:trend,study?-1:1);
  }
  for(const b of all('[data-scene]'))b.onclick=()=>setScene(b.dataset.scene);
  for(const b of all('[data-trend]'))b.onclick=()=>setScene('trend',b.dataset.trend);

  // 席位按培训记录复用。使用相对位置，视口变化不触发测量。
  function drawSeats(layout,motion){
    const next=new Set(layout.marks.map(s=>s.id));
    $('roomSeats').classList.toggle('empty',!next.size);
    for(const [id,node] of seats)if(!next.has(id)){
      seats.delete(id);
      if(motion)M.dismiss(node);else node.remove();
    }
    const wrap=$('roomAudience');
    for(const {id,index,x,y,angle,size} of layout.marks){
      let node=seats.get(id);
      if(!node){
        node=document.createElement('span');node.className='room-person';
        seats.set(id,node);wrap.append(node);
        if(motion)M.play(node,[{scale:'.45',opacity:0,translate:'0 10px'},{scale:'1',opacity:1,translate:'0 0'}],3);
      }else if(node.x===x&&node.y===y&&node.size===size&&node.index===index&&node.total===data.sessions.length){
        continue;
      }else if(motion){
        const dx=node.x-x,dy=node.y-y;
        if(Math.abs(dx)+Math.abs(dy)>.05)M.play(node,[{translate:dx+'cqw '+dy/1.88+'cqw'},{translate:'0 0'}],3);
      }
      Object.assign(node,{x,y,index,size,total:data.sessions.length});
      Object.assign(node.style,{left:x+'%',top:y+'%',width:size+'%',transform:'translate(-50%,-50%) rotate('+angle*.76+'deg)',
        color:index<0?'var(--mz-accent-graphic)':color(data.sessions.length-1-index)});
    }
  }
  function highlight(i,initial=false){
    if(!initial && (seatIndex===i || scene!=='room'))return;
    const item=data.sessions[i];
    const value=item?number(item.people):data.people;
    let layout=seating;
    if(seating.grouped && (item||seatIndex>=0)){
      layout=item?C.seating([item],value):seating;
      drawSeats(layout,false);
      M.fade($('roomAudience'));
    }
    seatIndex=i;
    for(const node of seats.values())node.classList.toggle('dim',!!item&&!seating.grouped&&node.index!==i);
    const n=$('roomCount');
    const text=value===null?'待补':fmt(value);
    if(initial)n.textContent=text;else M.value(n,text);
    n.classList.toggle('compact',text.length>=4);
    $('roomUnit').textContent=item?'本场人次':data.pending.people?'已知参训人次':'参训人次';
    let caption=seating.legend;
    if(!caption)caption=data.people===null?'参训人数待补':data.sessions.length?'暂无可显示的席位':'暂无培训记录';
    if(item){
      const share=data.people>0 && value!==null&&!data.pending.people?Math.round(value/data.people*1000)/10:null;
      caption=shortDate(item.date)+' · '+(share!==null?'占本期 '+(value>0&&!share?'不足 0.1':share)+'%':'本场人数'+(value===null?'待补':' '+fmt(value)+' 人'));
      if(seating.grouped)caption=value>66?layout.legend:caption+' · '+(value?'每席 1 人次':'暂无席位');
    }
    $('roomCaption').textContent=caption;
    $('roomSeats').setAttribute('aria-label', (item?item.course+'，':'')+$('roomUnit').textContent+' '+text+'，'+caption+'。查看参训人次趋势');
  }
  function comparison(){
    $('roomTable').hidden=!showCompare||!previous;
    if(previous)$('roomCompare').setAttribute('aria-expanded',String(showCompare));
    else $('roomCompare').removeAttribute('aria-expanded');
    if($('roomTable').hidden)return;
    const current={...data,sessions:data.sessions.length};
    const rows=[['sessions','培训场次','场'],['people','参训人次','人次'],['hours','总人时','人时']];
    const cell=(d,k,u)=>count(d[k],u)+(d[k]!==null&&d.pending[k]?'（部分待补）':'');
    $('roomTable').innerHTML=`<table><thead><tr><th scope="col">培训</th><th scope="col">${range(R.comparisonPeriod(data.period))}</th><th scope="col">${range(data.period)}</th></tr></thead><tbody>`+
      rows.map(([k,label,u])=>`<tr><th scope="row">${label}</th><td>${cell(previous,k,u)}</td><td>${cell(current,k,u)}</td></tr>`).join('')+'</tbody></table>';
  }
  $('roomCompare').onclick=()=>{
    if(!previous)return setScene('trend','people');
    showCompare=!showCompare;
    M.reflow([desk],comparison);
    if(showCompare)M.enter($('roomTable'));
  };
  function renderRoom(first){
    const off=unavailable();
    const [line,accent]=off?['',window.LDLoadInfo.status==='loading'?'正在读取台账…':'暂时无法读取台账']:C.headline(data,previous);
    const title=$('roomHeadline');
    if(title.textContent!==line+accent){
      title.innerHTML=esc(line)+'<em>'+esc(accent)+'</em>';
      if(!first&&!room.hidden)M.enter(title);
    }
    $('roomCompare').hidden=off;
    $('roomCompare').classList.toggle('go-trend',!previous);
    $('roomCompare').textContent=!previous?'查看累计趋势':(showCompare?'收起':'查看')+(data.period.partialMonth?'同期对比':'上月对比');
    const values={sessions:fmt(data.sessions.length),hours:fmt(data.hours),spend:R.money(data.spend)};
    room.querySelector('.room-metrics').classList.toggle('wide',Object.values(values).some(v=>v.length>=9)||Object.values(values).join('').length>19);
    for(const button of all('[data-trend]')){
      const k=button.dataset.trend;
      button.disabled=off;
      if(k==='people')continue;
      const n=button.querySelector('strong'),label=button.querySelector('span').textContent;
      const text=off?'—':values[k];
      if(first||room.hidden)n.textContent=text;else M.value(n,text);
      n.classList.toggle('compact',text.length>5);
      button.classList.toggle('partial',!!data.pending[k]);
      button.setAttribute('aria-label',label+' '+text+(data.pending[k]?'，部分待补':'')+'，查看趋势');
    }
    comparison();
    seating=C.seating(data.sessions,data.people);
    drawSeats(seating,!first&&!room.hidden);
    if(off){
      $('roomCount').textContent='—';$('roomCaption').textContent='';return;
    }
    seatIndex=-2;
    highlight(tab==='training'?open:-1,first);
  }

  // 只把正在看的几行放入页面，长台账也不会让换月变成整页重绘。
  const list=$('deskList');
  const fields=()=>tab==='training'?data.sessions:tab==='content'?content:data.expenses;
  function itemDetails(i){
    const row=fields()[i];
    if(tab==='training'){
      const n=number(row.people),d=number(row.duration);
      return {kind:'session',id:row.id,date:row.date,title:row.course||'未命名课程',
        tone:data.people>66?'var(--mz-accent-graphic)':color(data.sessions.length-1-i),
        amount:count(n,'人次'),extra:count(hours(row),'人时'),
        detail:[row.project,row.lecturer?'讲师 '+row.lecturer:'',count(n,'人')+' × '+count(d,'小时')+' = '+count(hours(row),'人时')].filter(Boolean).join(' · ')};
    }
    if(tab==='expenses'){
      return {kind:'expense',id:row.id,date:row.date,title:row.desc||'未填写用途',amount:money(row.amount),
        extra:row.type==='regular'?'常规项目':'特殊项目',detail:'归属 '+row.month+' · '+(row.desc||'未填写用途')};
    }
    const {kind,item:s}=row;
    const base={kind,id:s.id,date:s.date,title:s.title||'未命名内容'};
    if(kind==='station'){
      const m=D.stationMetric(s);
      return {...base,amount:m.value===null?m.label:'查看率 '+m.label,extra:'AI 广播站',detail:['AI 广播站',D.stationLabel(s),m.value===null?m.label:'已查看 '+s.views+' 人 / 共 '+s.total+' 人'].join(' · ')};
    }
    if(kind==='finance')return {...base,amount:D.financeStatus(s).label.split(' · ').at(-1),extra:'金融小百科',detail:'金融小百科 · 第 '+s.episode+' 期 · '+D.financeStatus(s).label};
    return {...base,amount:count(s.people,'人'),extra:'AI 分享月',detail:['AI 分享月',count(s.minutes,'分钟'),count(s.people,'人')].join(' · ')};
  }
  function expenseSummary(){
    if(!data.expenses.length&&!data.budgets.length)return '';
    const note=['系统已录入支出 · 不含项目报销'];
    for(const [type,name] of [['regular','常规项目'],['special','特殊项目']]){
      const {expenses,spend}=R.spending(data,data.period.months,data.period.asOf,type);
      if(expenses.length)note.push(name+' '+money(spend.value)+(spend.pending?'（'+spend.pending+' 笔待补）':''));
    }
    if(data.budgets.length)note.push(R.budgetNote(data));
    return '<p class="desk-note">'+esc(note.join('　'))+'</p>';
  }
  function renderList(){
    const rows=fields();
    const counts=[data.sessions.length,content.length,data.expenses.length];
    all('[data-list] span').forEach((s,i)=>M.value(s,fmt(counts[i])));
    activate('[data-list]','list',tab);
    const empty={training:'暂无培训记录',content:'暂无广播、分享或金融百科记录',expenses:'暂无归属本期的开销'};
    let html=tab==='expenses'?expenseSummary():'';
    if(!rows.length){
      const start=data.period.ongoing&&document.body.dataset.role!=='reader'&&tab!=='content';
      list.innerHTML=html+'<p class="desk-empty">'+empty[tab]+(start?pick(tab==='training'?'记一场培训':'记一笔开销','start'):'')+'</p>';return;
    }
    html+='<ul>';
    for(let i=0;i<Math.min(rows.length,limit);i++){
      const {kind,id,date,title,amount,extra,detail,tone}=itemDetails(i);
      html+=`<li><button type="button" class="desk-row" aria-expanded="${open===i}" data-index="${i}" aria-controls="deskRow${i}">
        ${tone?`<i style="background:${tone}"></i>`:''}<time>${esc((date||'').slice(5).replace('-','/'))}</time>
        <span class="desk-title">${esc(title)}</span><span class="desk-amount">${esc(amount)}</span><span class="desk-extra">${esc(extra)}</span>
      </button><div class="desk-detail" id="deskRow${i}" ${open===i?'':'hidden'}>
        <span>${esc(shortDate(date))} · ${esc(detail)}</span>${edit(kind,id)}
      </div></li>`;
    }
    list.innerHTML=html+'</ul>'+(rows.length>limit?pick('再看 '+Math.min(12,rows.length-limit)+' 条','more'):'');
  }
  function expand(i){
    open=open===i?-1:i;
    const buttons=all('.desk-row');
    M.reflow(buttons.map(b=>b.parentElement),()=>{
      buttons.forEach((b,j)=>{
        b.setAttribute('aria-expanded',String(j===open));b.nextElementSibling.hidden=j!==open;
      });
    });
    if(open>=0)M.enter(buttons[open].nextElementSibling);
    if(tab==='training'){highlight(open);if(open>=0&&!room.hidden)live($('roomCaption').textContent)}
  }
  for(const b of all('[data-list]'))b.onclick=()=>{
    if(tab===b.dataset.list)return;
    tab=b.dataset.list;open=-1;limit=8;highlight(-1);
    renderList();M.enter(list);
  };
  list.addEventListener('click',e=>{
    if(e.target.closest('[data-desk="start"]'))return window.LDNew[tab==='training'?'sessionForm':'expenseForm']();
    const row=e.target.closest('.desk-row');
    if(row)expand(Number(row.dataset.index));
    if(e.target.closest('[data-desk="more"]')){
      const start=limit;limit+=12;renderList();
      const next=all('.desk-row')[start];next?.focus({preventScroll:true});M.fade(next);
    }
  });
  list.addEventListener('pointermove',e=>{
    if(tab!=='training'||open>=0||e.pointerType!=='mouse'||seating.grouped||!matchMedia('(hover: hover)').matches)return;
    const row=e.target.closest('.desk-row');
    highlight(row?Number(row.dataset.index):-1);
  });
  list.addEventListener('pointerleave',()=>{if(tab==='training')highlight(open)});
  list.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&open>=0){const b=all('.desk-row')[open];expand(open);b.focus({preventScroll:true})}
  });

  const brief=$('deskBrief');
  function renderBrief(){
    if(brief.hidden)return;
    const ytd=data.period.mode==='ytd';
    brief.innerHTML=`<p>${esc(data.period.range)} · ${briefName(data.period)}</p><p id="deskText">${esc(C.summary(data,previous))}</p>
      <div>${pick('复制小结','copy')}<button class="desk-link" type="button" data-action="navigate" data-record="${ytd?'annual':'monthly'}">${ytd?'查看年度总结':'查看月度 OKR'} ›</button></div>`;
  }
  $('deskSummary').onclick=()=>{
    M.reflow([list],()=>{brief.hidden=!brief.hidden;renderBrief()});
    $('deskSummary').setAttribute('aria-expanded',String(!brief.hidden));
    if(!brief.hidden)M.enter(brief);
  };
  brief.addEventListener('click',async e=>{
    const b=e.target.closest('[data-desk="copy"]');
    if(!b)return;
    try{
      await navigator.clipboard.writeText(data.period.range+'\n'+$('deskText').textContent);
      b.textContent='已复制';M.fade(b);live('已复制小结');
      setTimeout(()=>{b.textContent='复制小结'},1600);
    }catch{
      const selection=getSelection();selection.selectAllChildren($('deskText'));showToast('已选中小结，请手动复制','info');
    }
  });

  // 只提醒本期有依据的缺项。已存在同名培训时明确告知会更新哪一条。
  function pending(){
    const result=[];
    for(const s of data.shares){
      if(s.kind!=='share')continue;
      const record=state.aiShares.find(x=>x.id===s.id);
      if(!record)continue;
      const n=number(record.attendees),d=number(record.duration);
      if(n!==null&&d>0)continue;
      const linked=D.linkedSession(state.sessions,record),match=linked||D.matchingSession(state.sessions,record);
      if(!linked&&match&&s.people!==null&&s.minutes>0)continue;
      const missing=n===null?(d?'人数':'人数和时长'):'时长';
      result.push({kind:'share',record,match,
        title:'AI 分享月 · '+s.title,label:'补'+missing,
        note:[n===null?'':n+' 人',d?fmt(d)+' 分钟':'',match?'更新已有培训':'暂未计入培训'].filter(Boolean).join(' · ')});
    }
    for(const s of data.sessions){
      if((number(s.people)===null||number(s.duration)===null)&&s.source!=='ai_share'&&!result.some(r=>r.match?.id===s.id))
        result.push({kind:'session',record:s,title:s.course,label:'补培训数据',note:number(s.people)===null?'人数待补':'时长待补'});
    }
    for(const s of data.stations){
      const metric=D.stationMetric(s);
      if(metric.status==='collected')continue;
      result.push({kind:'station',record:s,title:'广播站 · '+s.title,label:metric.status==='review'?'核对人数':'补查看数据',note:D.stationLabel(s)+' · '+metric.label});
    }
    for(const e of data.expenses)if(number(e.amount)===null)
      result.push({kind:'expense',record:e,title:e.desc||'项目开销',label:'补金额',note:'金额待补'});
    return result;
  }
  const message=(title,detail,buttons,done=false)=>`<div class="desk-notice">
    <span aria-hidden="true" class="desk-badge"><svg viewBox="0 0 24 24">${done?'<path d="m5 12 4 4L19 6"/>':'<path d="m4 16 11-11 4 4L8 20H4Zm9-9 4 4"/>'}</svg></span>
    <div><strong>${esc(title)}</strong><p>${esc(detail)}</p></div><div class="desk-options">${buttons}</div></div>`;

  function renderAction(){
    if(document.body.dataset.role==='reader'||unavailable()){action.hidden=true;return}
    const items=pending();
    if(receipt&&!C.compatible(state,receipt.changes,'after'))receipt=null;
    if(editing){
      // 同步回执可能在输入中返回。同一条草稿保持焦点，原记录改变时禁止覆盖。
      const current=items.find(x=>x.kind===editing.kind&&x.record.id===editing.record.id);
      if(JSON.stringify(current)!==editing.signature){
        $('deskCheck').textContent='这条记录已有新改动。请取消后核对最新记录。';
        $('deskApply').disabled=true;editing.stale=true;
      }
      return;
    }
    action.hidden=!receipt&&!items.length;
    action.classList.toggle('complete',!!receipt);
    if(receipt){
      const next=items.length?pick('还有 '+items.length+' 条 ›','next'):pick('收起','next');
      action.innerHTML=message(receipt.title,receipt.detail,pick('撤销','undo')+next,true);
    }else if(items.length){
      const {title,label,note,record,kind}=items[0];
      const inline=kind==='station'||kind==='share';
      action.innerHTML=message(title,[shortDate(record.date),note,items.length>1?'共 '+items.length+' 条待补':''].filter(Boolean).join(' · '),
        inline?pick(label,'fill'):edit(kind,record.id,label));
    }else action.replaceChildren();
  }

  function fillForm(){
    const first=pending()[0];if(!first)return;
    editing={...first,signature:JSON.stringify(first)};
    const {kind,record,match}=editing;
    const field=(k,title,min,value)=>`<label>${title}<input name="${k}" type="number" inputmode="numeric" min="${min}" step="1" required value="${esc(value??'')}" autocomplete="off"></label>`;
    const share=kind==='share';
    const inputs=share?
      (number(record.attendees)===null?field('attendees','参加人数',0,match?.people):'')+
      (number(record.duration)>0?'':field('duration','时长（分钟）',1,number(match?.duration)===null?'':Math.round(match.duration*60))):
      field('total','本期总人数',1,record.total)+field('unviewed','未查看人数',0,'');
    flowAction(()=>{
      action.querySelector('.desk-options').innerHTML=pick('取消','cancel');
      action.insertAdjacentHTML('beforeend',`<form id="deskFill" novalidate>${inputs}
        <output id="deskCheck" aria-live="polite"></output>
        <button type="submit" class="btn btn-primary" id="deskApply" disabled>${share?'计入 '+when(data.period):'保存查看数据'}</button></form>`);
    });
    const form=$('deskFill');
    M.enter(form);
    form.oninput=preview;
    form.onsubmit=e=>{
      e.preventDefault();
      const next=preview();
      if(!next)return;
      const old=editing;
      editing=null;
      if(!commit(share?'aiShares':'aiStations',next,true)){editing=old;return}
      action.querySelector('[data-desk="undo"]')?.focus({preventScroll:true});
    };
    preview();(form.querySelector('input:invalid')||form.querySelector('input'))?.focus();
  }
  function preview(){
    if(!editing||editing.stale)return;
    const {kind,record,match}=editing;
    const check=$('deskCheck'),submit=$('deskApply');
    const fields=[...$('deskFill').querySelectorAll('input')];
    const fail=(reason,invalid=true)=>{
      check.classList.toggle('invalid',invalid);check.textContent=reason;submit.disabled=true;
    };
    const invalid=fields.find(x=>x.validity.badInput||x.value&&(!x.validity.valid||!Number.isSafeInteger(x.valueAsNumber)));
    if(invalid)return fail(invalid.parentElement.textContent+'请填'+(invalid.min==='1'?'正整数':'大于或等于 0 的整数'));
    if(fields.some(x=>!x.value))return fail(kind==='share'?'填好后可预览人时':'填好后可预览查看率',false);
    const draft={...record,...Object.fromEntries(fields.map(x=>[x.name,x.valueAsNumber]))};
    if(kind==='share'){
      if(number(draft.total)!==null&&Number(draft.attendees)>Number(draft.total))return fail('参加人数不能超过 '+draft.total+' 人');
      const h=hours({people:draft.attendees,duration:draft.duration/60});
      if(!Number.isFinite(h))return fail('请核对人数和时长');
      check.textContent=(match?'更新已有场次 · ':'')+fmt(draft.attendees)+' 人 × '+fmt(draft.duration)+' 分钟 = '+fmt(h)+' 人时';
    }else{
      if(draft.unviewed>draft.total)return fail('未查看人数不能超过本期总人数');
      draft.views=draft.total-draft.unviewed;delete draft.unviewed;draft.collectionState='collected';
      check.textContent=fmt(draft.views)+' 人已查看 · 查看率 '+D.stationMetric(draft).label;
    }
    submit.disabled=false;check.classList.remove('invalid');return draft;
  }

  function feedback(table,item,changes,inline){
    const p=data.period;
    const month=table==='expenses'?item.month:item.date.slice(0,7);
    const future=item.date>R.today();
    const inPeriod=p.months.includes(month)&&!future;
    const target=Number(month.slice(0,4))+' 年 '+Number(month.slice(5))+' 月';
    let title='记录已保存',detail='';
    if(table==='aiStations'){
      const rate=D.stationMetric(item);
      title='广播站 · '+D.stationLabel(item)+'已保存';
      detail=rate.value===null?'可稍后补查看数据':fmt(item.views)+' 人已查看，查看率 '+rate.label;
    }else if(table==='expenses'){
      title='开销已保存';detail='归属 '+target+' · '+money(item.amount);
    }else{
      const change=changes.find(x=>x.table==='sessions');
      const share=table==='aiShares';
      title=share?(inline?'这场分享记齐了。':'分享已保存'):'培训记录已保存';
      if(change){
        const s=change.after;
        const what=!change.before?'新增':share?'已更新关联培训':'本场';
        detail=what+' '+count(number(s.people),'人次')+'、'+count(hours(s),'人时');
      }
      if(share&&(number(item.attendees)===null||!item.duration))detail=change?'已有关联培训，人数或时长待补':'补齐人数和时长后，可计入培训统计';
      if(!detail)detail='关联培训保持不变';
    }
    if(future)detail+=' · '+shortDate(item.date)+' 起统计';
    else if(!inPeriod)detail+=' · 不在当前统计范围';
    else detail+=' · '+briefName(p)+'已更新';
    if(!inPeriod&&!future&&table!=='expenses')title=title.replace(/。$/,'')+'（'+target+'）';
    return {title,detail,changes};
  }
  function commit(key,payload,inline=false){
    if(unavailable())return false;
    const changes=C.plan(state,key,payload,uid);
    if(!changes.length){showToast('记录没有变化','info');return true}
    const home=document.body.dataset.page==='dashboard'&&!editing;
    const last=receipt, priorOpen=open;
    if(home)open=-1;
    receipt=home?feedback(key,payload,changes,inline):null;
    try{
      const apply=()=>C.apply(state,changes,save);
      if(home)flowAction(apply);else apply();
    }catch(error){
      receipt=last;open=priorOpen;
      if(inline)$('deskCheck').textContent='未保存，输入已保留。请重试。';
      return false;
    }
    if(home&&receipt){
      M.enter(action);
      M.play(action.querySelector('.desk-badge'),[{scale:'.65'},{scale:'1.08',offset:.7},{scale:'1'}],3);
      live(receipt.title+' '+receipt.detail);
    }else if(document.body.dataset.page==='dashboard')showToast('记录已保存','success');
    return true;
  }

  const flowAction=change=>M.reflow([desk.querySelector('.desk-toolbar'),brief,list],change);
  function cancelFill(){
    editing=null;flowAction(renderAction);
    action.querySelector('button')?.focus({preventScroll:true});
  }
  action.addEventListener('keydown',e=>{if(editing&&e.key==='Escape')cancelFill()});
  action.addEventListener('click',e=>{
    const cmd=e.target.closest('[data-desk]')?.dataset.desk;
    if(cmd==='fill')fillForm();
    if(cmd==='cancel')cancelFill();
    if(cmd==='next'){
      receipt=null;flowAction(renderAction);
      (action.querySelector('button')||$('deskSummary')).focus({preventScroll:true});
    }
    if(cmd==='undo'&&receipt){
      const prev=receipt;receipt=null;
      try{
        flowAction(()=>C.apply(state,prev.changes,save,true));
        if(!action.hidden)M.enter(action);
        (action.querySelector('button')||$('deskSummary')).focus({preventScroll:true});
        showToast('已撤销上一次保存','info');
      }catch(err){
        receipt=prev;renderAction();showToast(err.message,'error');
      }
    }
  });

  function render(model,results){
    const p=model.current.period,key=p.mode+p.month;
    const first=!data||!model.series||!seating;
    const switched=key!==periodKey;
    const current=!switched&&open>=0?fields()[open]:null;
    if(switched){
      periodKey=key;limit=8;showCompare=false;receipt=null;editing=null;
    }
    data=model.current;previous=model.previous;content=results;
    open=current?fields().slice(0,limit).findIndex(row=>tab==='content'?
      row.kind===current.kind&&row.item.id===current.item.id:row.id===current.id):-1;
    if(!room.hidden)renderRoom(first);
    desk.hidden=unavailable();
    if(desk.hidden)return;
    $('deskSummary').querySelector('span').textContent=briefName(p);
    renderAction();renderBrief();renderList();
    if(!first&&switched){
      M.fade(list);
      live(data.period.title+'，已计入 '+data.sessions.length+' 场培训，'+count(data.people,'人次'));
    }
  }
  const annual=$('page-dashboard').querySelector('.annual-summary');
  annual.hidden=true;
  return {render,commit};
};
