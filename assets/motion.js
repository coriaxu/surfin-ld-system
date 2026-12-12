/* 明账的变化反馈。业务状态立即提交，动画只呈现结果，任何时候都能接着操作。 */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const running = new Map();
  const tokens = getComputedStyle(document.documentElement);
  const easing = tokens.getPropertyValue('--ease').trim();
  const duration = [0,1,2,3].map(i => i ? parseFloat(tokens.getPropertyValue('--dur-'+i))*1000 : 0);
  function play(node, frames, speed=2) {
    if (!node?.animate || reduced.matches || !node.isConnected) return;
    const old = running.get(node);
    if (old) {
      // 再次操作时从正在显示的那一帧接续。
      const style = getComputedStyle(node);
      for (const prop of Object.keys(frames[0])) frames[0][prop] = style[prop];
      old.cancel();
    }
    const animation = node.animate(frames, {duration:duration[speed],easing});
    running.set(node,animation);
    animation.onfinish = animation.oncancel = () => {
      if (running.get(node) === animation) running.delete(node);
    };
    return animation;
  }
  reduced.addEventListener('change', () => {
    if (reduced.matches) for (const a of running.values()) a.finish();
  });
  const fade = (node,speed=1) => play(node, [{opacity:.52},{opacity:1}],speed);
  function enter(node, direction=0, speed=2) {
    const from = direction ? direction*9+'px 0' : '0 4px';
    return play(node,[{opacity:.45,translate:from},{opacity:1,translate:'0 0'}],speed);
  }
  // 数字不经过虚构的中间值，更改后只提示读者关注新值。
  function value(node, text) {
    const before=node.textContent;
    if (before===String(text)) return;
    node.textContent=text;
    if (!before || !before.match(/\d/) || !String(text).match(/\d/)) return fade(node);
    const numeric=s=>Number(s.replace(/[^\d.−-]/g,'').replace('−','-'));
    const y = Math.sign(numeric(text+'')-numeric(before)) * 5;
    play(node,[{opacity:.45,translate:'0 '+y+'px'},{opacity:1,translate:'0 0'}]);
  }
  function dismiss(node) {
    node.inert = true;
    const a = play(node,[{opacity:1,scale:'1'},{opacity:0,scale:'.982'}],1);
    if (a) a.finished.then(()=>node.remove(),()=>node.remove());
    else node.remove();
  }

  // 只测选中项。宽窄差异交给色块缩放，文字始终用最终尺寸排版。
  function follow(group, type) {
    const marker = document.createElement('span');
    marker.className = 'selection-mark '+type;
    marker.setAttribute('aria-hidden','true');
    group.classList.add('has-indicator');
    let previous, last;
    function position(resizing=false) {
      const item=group.querySelector('button.active,button.is-active');
      if (!item?.offsetWidth) { previous=null; marker.hidden=true; return; }
      if (!marker.isConnected) group.prepend(marker);
      const x=item.offsetLeft, y=item.offsetTop, w=item.offsetWidth, h=item.offsetHeight;
      const line=type==='underline';
      const box=[x,line?y+h-2:y,w,line?2:h];
      if (marker.hidden || resizing || !previous || previous.parentNode!==group) {
        marker.classList.add('still');
      } else if (item!==previous) marker.classList.remove('still');
      if (last!==box.join(',')) {
        const base=type==='nav-fill'?w:64;
        marker.style.width=base+'px';
        marker.style.transform='translate3d('+box[0]+'px,'+box[1]+'px,0) scaleX('+w/base+')';
        marker.style.height=box[3]+'px';
        last=box.join(',');
      }
      marker.hidden=false;
      previous=item;
    }
    new MutationObserver(records=>{
      if (records.some(r=>r.target!==marker && (r.type==='attributes'||r.addedNodes[0]!==marker))) position();
    }).observe(group,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
    new ResizeObserver(()=>position(true)).observe(group);
    position(true);
  }

  // 收放只做一次布局。旁边仍在视口内的内容从原位移到终点。
  function reflow(nodes, change) {
    if (reduced.matches) return change();
    const rects=nodes.map(n=>n.getBoundingClientRect());
    for (const node of nodes) {
      running.get(node)?.cancel();
      running.delete(node);
    }
    change();
    const end=nodes.map(n=>n.getBoundingClientRect());
    nodes.forEach((node,i)=>{
      const a=rects[i], b=end[i];
      if (!a.width || !b.width || b.top>innerHeight || b.bottom<0) return;
      const dx=a.left-b.left, dy=a.top-b.top;
      if (dx || dy) play(node,[{translate:dx+'px '+dy+'px'},{translate:'0 0'}],3);
    });
  }

  window.LDMotion={enter,fade,play,value,dismiss,reflow};
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelectorAll('.primary-navigation,.module-tabs,.period-switch,.tv-seg,.ai-tabs,.budget-tabs,.case-tabs,.fin-segment').forEach(group=>{
      follow(group,group.matches('.module-tabs')?'underline':group.matches('.primary-navigation')?'nav-fill':'segment-fill');
    });
    // 保留原生 summary 的键盘、焦点和可访问性语义。
    document.addEventListener('click',e=>{
      const summary=e.target.closest('summary');
      const details=summary?.parentElement;
      if (e.defaultPrevented || !details?.matches('.annual-summary,.optional-fields,.workflow-fold,.why-all')) return;
      e.preventDefault();
      const after=details.nextElementSibling;
      const siblings=after && !after.matches('.form-footer') ? [after] : [];
      reflow(siblings,()=>{details.open=!details.open;});
      if (details.open) {
        if (details.matches('.annual-summary')) window.fitHero?.();
        const body=summary.nextElementSibling;
        if (body) fade(body,2);
      }
    });
  },{once:true});
})();
