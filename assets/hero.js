/* 首页趋势。左侧选指标，右侧选月份。悬停和滑动只预览，确认后才改变全站统计期间。 */
(() => {
  const $ = id => document.getElementById(id);
  const R = window.LDReport;
  const focus = document.querySelector('.trend-focus');
  const choices = [...focus.querySelectorAll('.trend-choice')];
  const chart = $('trendMonths');
  const units = {sessions:'场', hours:'人时', people:'人次', spend:'元'};
  const monthNo = p => Number(p.month.slice(5));
  const pointLabel = (key,v) => v===null ? '待补' : key==='spend' ? R.money(v) : R.fmt(v)+' '+units[key];
  const currentKey = () => focus.dataset.metric;
  let view,previewed;

  // 固定 12 个原生按钮，保留焦点和动画进度。后续月份停用，不能把未来读作零。
  const cells = Array.from({length:12},(_,index)=>{
    const button=document.createElement('button');
    button.type='button';
    button.disabled=true;
    button.className='trend-month';
    button.dataset.index=index;
    button.innerHTML='<span class="trend-track"><span class="trend-bar"></span></span><span class="trend-tick">'+(index+1)+'</span>';
    chart.append(button);
    return button;
  });
  const peak=document.createElement('span');
  peak.className='trend-peak';
  peak.setAttribute('aria-hidden','true');
  peak.hidden=true;
  const tip=peak.cloneNode();
  tip.className='trend-tip';
  chart.append(peak,tip);

  function comparison(key,value,point) {
    const {current,previous,compare,series}=view, p=current.period;
    if (!series) return window.LDLoadInfo.status==='failed'?'未加载':'正在加载…';
    if (point.pending[key]) return value===null?'数据待补':point.pending[key]+' 条待补，已汇总其余记录';
    if (!compare) {
      const month=window.getDashboardAggregate('month');
      const part=key==='sessions'?month.sessions.length:month[key];
      return '其中 '+monthNo(p)+' 月 '+pointLabel(key,part);
    }
    if (key==='spend') {
      const count=current.expenses.length;
      if (current.budget>0 && !current.pending.budget && !current.missingBudgetMonths.length) {
        const ratio=Math.round(value/current.budget*100);
        return count+' 笔开销 · '+(value>current.budget?'超出预算 '+R.money(value-current.budget):'预算已用 '+ratio+'%');
      }
      return count ? count+' 笔开销' : monthNo(p)+' 月暂无开销记录';
    }
    const prior=previous[key],label=monthNo(compare)+' 月'+(p.partialMonth?'同期':'');
    if (prior===null || previous.pending[key]) return label+'数据待补';
    const delta=+(value-prior).toFixed(2);
    if (!delta) return '与 '+label+'持平';
    const change=(delta>0?'多 ':'少 ')+pointLabel(key,Math.abs(delta));
    if (!prior) return '比 '+label+change;
    const rate=Math.abs(delta/prior)*100;
    if(rate<.01)return '比 '+label+change;
    const percent=document.createElement('strong');
    percent.textContent=(delta>0?'+':'−')+(rate<1?R.fmt(rate):Math.round(rate))+'%';
    const result=document.createDocumentFragment();
    result.append(percent,'比 '+label+change);
    return result;
  }

  function periodLabel(p){
    const end=Number(p.end.slice(8))+' 日';
    if (p.mode==='ytd')return '1 月 1 日至 '+monthNo(p)+' 月 '+end;
    return monthNo(p)+' 月 '+(end==='1 日'?end:'1–'+end);
  }

  function draw(refreshSeries=true) {
    const {current,series}=view, p=current.period;
    const key=currentKey(), index=monthNo(p)-1, point=series?.[index];
    const selected=choices.find(choice=>choice.dataset.metric===key);
    const title=selected.querySelector('.stat-label').textContent;
    for (const choice of choices) {
      const k=choice.dataset.metric,active=choice===selected;
      choice.setAttribute('aria-pressed',String(active));
      const amount=choice.querySelector('.stat-value');
      choice.classList.toggle('wide-value',amount.textContent.length>=8);
      const pending=point?.pending[k];
      choice.classList.toggle('has-pending',!!pending && point[k]!==null);
      choice.setAttribute('aria-label',choice.querySelector('.stat-label').textContent+'，'+
        (point?pointLabel(k,point[k]):'未加载')+(pending?'，'+pending+' 条待补':''));
    }
    const raw=point?.[key];
    const value=!point?'—':raw===null?'待补':key==='spend'?R.money(raw):R.fmt(raw);
    if(focus.hidden)$('trendValue').textContent=value;
    else window.LDMotion.value($('trendValue'),value);
    $('trendValue').classList.toggle('long-amount',value.length>7);
    $('trendUnit').textContent=key==='spend'||raw==null?'':units[key];
    $('trendChange').replaceChildren(comparison(key,raw,point));
    $('trendTitle').textContent=(p.mode==='month'?'每月':'逐月累计')+title;
    $('trendWhy').dataset.metric=key;
    $('trendWhy').disabled=!series;
    $('trendWhy').setAttribute('aria-label',title+'怎么算');
    $('trendNote').textContent=point?selected.querySelector('.stat-desc').textContent:'';
    $('trendNote').title=$('trendNote').textContent;
    if(refreshSeries)drawSeries(key,p,series);
    cells.forEach((cell,i)=>{
      cell.tabIndex=index===i && !cell.disabled ? 0 : -1;
      cell.setAttribute('aria-pressed',String(index===i));
    });
    clearPreview();
  }

  // 横轴始终指向同一自然年。年份、口径或数据改变时才更新整组柱子。
  function drawSeries(key,p,series) {
    const current=R.period('month',p.asOf.slice(0,7),p.asOf);
    const thisYear=p.year===current.year, partial=thisYear&&current.partialMonth;
    const day=Number(p.asOf.slice(8)),m=monthNo(current);
    $('trendPeriod').classList.toggle('partial',partial);
    $('trendPeriod').textContent=partial?m+' 月统计至 '+day+' 日':p.year+' 年 · '+(thisYear&&m<12?'截至 '+m+' 月':'全年');
    chart.setAttribute('aria-label',p.year+' 年'+$('trendTitle').textContent+'，左右方向键切换月份');
    const max=Math.max(...(series||[]).map(row=>row?.[key]??0),0);
    peak.hidden=true;
    cells.forEach((button,i)=>{
      const row=series?.[i],v=row?.[key],pending=row?.pending[key];
      button.disabled=!row;
      button.dataset.status=!series?'loading':!row?'future':v===null?'unknown':v===0?'zero':'value';
      const month=(i+1)+' 月',scope=p.mode==='ytd'?'截至 '+month+'累计':month;
      const text=!series?'未加载':!row?'尚未到来':pointLabel(key,v)+(pending&&v!==null?' · 待补':'');
      const period=scope+(partial&&i===m-1?'（至 '+day+' 日）':'');
      button.dataset.detail=period+' · '+text;
      button.setAttribute('aria-label',period+'，'+text);
      button.style.setProperty('--level',(max&&v>0?v/max*100:0)+'%');
      // 同高的柱只标一次数值，不在一排等高柱上反复写同一个数字。
      if(peak.hidden && max>0 && v===max && !pending && p.mode==='month'){
        peak.textContent=key==='spend'?R.money(v):R.fmt(v);
        peak.style.setProperty('--column',i);
        peak.hidden=false;
      }
    });
  }

  function clearPreview(){
    tip.hidden=true;
    previewed?.classList.remove('previewing');
    previewed=null;
  }
  function preview(cell){
    if(!cell || cell.disabled)return clearPreview();
    if(cell===previewed)return;
    const entering=!previewed;
    previewed?.classList.remove('previewing');
    previewed=cell;
    cell.classList.add('previewing');
    const {compare,previous,current,series}=view, key=currentKey(), index=Number(cell.dataset.index);
    const sameDays=current.period.partialMonth && compare && compare.year===current.period.year &&
      monthNo(compare)===index+1 && key!=='spend';
    tip.textContent=cell.dataset.detail;
    if(sameDays && !series[index].pending[key]){
      const prior=previous.pending[key]?'待补':pointLabel(key,previous[key]);
      tip.textContent=monthNo(compare)+' 月共 '+pointLabel(key,series[index][key])+
        ' · 前 '+Number(compare.end.slice(8))+' 天 '+prior;
    }
    tip.style.setProperty('--column',cell.dataset.index);
    tip.hidden=false;
    if(entering)LDMotion.fade(tip);
  }
  function choose(cell){
    if (!cell || cell.disabled) return;
    clearPreview();
    const month=String(Number(cell.dataset.index)+1).padStart(2,'0');
    view.selectMonth(view.current.period.year+'-'+month);
  }
  function selectMetric(choice){
    const key=choice.dataset.metric;
    if(!view || key===currentKey())return;
    focus.dataset.metric=key;
    draw();
    LDMotion.fade($('trendTitle'));
    LDMotion.fade($('trendChange'));
    LDMotion.fade($('trendNote'));
  }
  choices.forEach((choice,i)=>{
    choice.addEventListener('click',()=>selectMetric(choice));
    choice.addEventListener('keydown',e=>{
      const across=matchMedia('(max-width: 767px)').matches?2:1;
      const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-across,ArrowDown:across}[e.key];
      if(!step)return;
      e.preventDefault();
      const target=choices[(i+step+4)%4];
      target.focus({preventScroll:true});
      selectMetric(target);
    });
  });

  chart.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(drag){drag=null;skipClick=true;}
      return clearPreview();
    }
    const current=Number(e.target.dataset.index),end=cells.findLastIndex(b=>!b.disabled);
    const next={Home:0,End:end,ArrowLeft:current-1,ArrowRight:current+1}[e.key];
    if(next===undefined)return;
    e.preventDefault();
    const target=cells[Math.min(end,Math.max(0,next))];
    choose(target);
    target?.focus({preventScroll:true});
  });
  chart.addEventListener('focusout',clearPreview);
  chart.addEventListener('pointerover',e=>{
    if(e.pointerType!=='touch')preview(e.target.closest('.trend-month'));
  });
  chart.addEventListener('pointerleave',clearPreview);
  // 单击直接选中。水平拖动时只更新浮标，垂直滚动交给浏览器。
  let drag=null,skipClick=false;
  function cellAt(x){
    const {left,width}=drag.rect;
    const index=Math.floor(12*(x-left)/width);
    return cells[Math.max(0,Math.min(drag.last,index))];
  }
  chart.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0)return;
    skipClick=false;
    const cell=e.target.closest('.trend-month');
    if(!cell||cell.disabled)return;
    cell.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,rect:chart.getBoundingClientRect(),
      last:cells.findLastIndex(b=>!b.disabled)};
    preview(cell);
  });
  chart.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=Math.abs(e.clientX-drag.x),dy=Math.abs(e.clientY-drag.y);
    if(!drag.moving){
      if(Math.max(dx,dy)<6)return;
      if(dy>dx){drag=null;skipClick=true;clearPreview();return;}
      drag.moving=true;
    }
    preview(cellAt(e.clientX));
  });
  chart.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    if(drag.moving){
      skipClick=true;
      const cell=cellAt(e.clientX);
      choose(cell);
      if(e.pointerType==='mouse')cell.focus({preventScroll:true});
    }
    drag=null;
  });
  chart.addEventListener('pointercancel',()=>{drag=null;clearPreview();});
  chart.addEventListener('click',e=>{
    if(!skipClick||!e.detail)choose(e.target.closest('.trend-month'));
    skipClick=false;
  });
  window.renderHero=state=>{
    const refresh=!state.series || state.series!==view?.series;
    view=state;
    $('trendRange').textContent=periodLabel(state.current.period);
    if(state.compare){
      const versus=document.createElement('span');
      const year=state.compare.year===state.current.period.year?'':state.compare.year+' 年 ';
      versus.textContent='对比 '+year+periodLabel(state.compare);
      $('trendRange').append(versus);
    }
    draw(refresh);
  };
})();
