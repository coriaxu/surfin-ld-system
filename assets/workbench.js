/* Presentation-only enhancements; existing actions retain their original handlers. */
(() => {
  document.querySelectorAll('.form-group').forEach(group => {
    const label = group.querySelector('label'), input = group.querySelector('input[id],select[id],textarea[id]');
    if (label && input && !label.htmlFor) label.htmlFor = input.id;
  });
  const symbolPaths = {
    '⭐':'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>',
    '🎯':'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    '💬':'<path d="M21 11a8 8 0 0 1-8 8H8l-5 3V7a4 4 0 0 1 4-4h6a8 8 0 0 1 8 8Z"/><path d="M7 9h10M7 13h7"/>',
    '🧱':'<path d="M3 4h18v16H3zM3 12h18M12 4v8M8 12v8M16 12v8"/>',
    '👔':'<path d="M8 3h8v5l5 3v10H3V11l5-3zM8 3l4 5 4-5M12 8v13"/>',
    '📋':'<rect x="5" y="4" width="14" height="18" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1"/><path d="M9 11h6M9 15h6"/>',
    '🗺️':'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16"/>'
  };
  document.querySelectorAll('.case-card-icon,.case-section-icon').forEach(el => {
    const path = symbolPaths[el.textContent.trim()];
    if (path && !el.querySelector('img')) el.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  });
  document.querySelectorAll('.budget-tab').forEach(tab => {
    tab.textContent = tab.textContent.replace(/^[📊💳📈\s]+/u, '').trim();
  });
  const sidebar = document.getElementById('sidebar');
  const scrim = document.createElement('button');
  scrim.className = 'sidebar-scrim';
  scrim.setAttribute('aria-label', '关闭导航');
  document.body.append(scrim);
  const closeSidebar = () => {
    sidebar.classList.remove('open'); scrim.classList.remove('visible');
    document.getElementById('sidebarOpen').setAttribute('aria-expanded', 'false');
  };
  scrim.addEventListener('click', closeSidebar);
  document.getElementById('sidebarOpen').addEventListener('click', () => {
    if (matchMedia('(max-width:1024px)').matches) {
      sidebar.classList.add('open'); scrim.classList.add('visible');
      document.getElementById('sidebarOpen').setAttribute('aria-expanded', 'true');
    }
  });
  document.getElementById('sidebarToggle').addEventListener('click', closeSidebar);
  const actions = document.getElementById('topbarActions');
  const tools = document.createElement('details');
  tools.className = 'workbench-tools';
  tools.innerHTML = '<summary class="btn btn-secondary btn-sm" aria-label="打开工具菜单"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>工具</summary><div class="tools-panel"><div class="tools-panel-caption">数据与偏好</div></div>';
  const panel = tools.querySelector('.tools-panel');
  const shortcuts = document.createDocumentFragment();
  [...actions.children].forEach(el => {
    const action = el.getAttribute('onclick') || '';
    if (!action.includes('openMonthlyReportModal') && !action.includes('exportPdf')) { panel.append(el); return; }
    // Page-level shortcuts stay in the topbar; narrow screens reach them through the menu.
    el.classList.remove('btn-primary'); el.classList.add('btn-secondary'); el.removeAttribute('style');
    const copy = el.cloneNode(true); copy.classList.add('mobile-only');
    shortcuts.append(copy);
  });
  shortcuts.append(Object.assign(document.createElement('div'), { className: 'tools-panel-divider mobile-only' }));
  panel.prepend(shortcuts);
  actions.append(tools);
  const positionMenu = details => {
    const popup = details.querySelector('.tools-panel,.row-more-panel');
    const rect = details.querySelector('summary').getBoundingClientRect();
    const width = popup.offsetWidth;
    popup.style.left = Math.max(8, Math.min(rect.right - width, innerWidth - width - 8)) + 'px';
    const height = popup.offsetHeight;
    const above = rect.bottom + height + 14 > innerHeight && rect.top >= height + 14;
    popup.style.transformOrigin = above ? 'bottom right' : 'top right';
    const top = above ? rect.top - height - 6 : rect.bottom + 6;
    popup.style.top = Math.max(8, Math.min(top, innerHeight - height - 8)) + 'px';
  };
  const wireMenu = details => {
    details.addEventListener('toggle', () => {
      details.querySelector('summary').setAttribute('aria-expanded', String(details.open));
      if (details.open) {
        document.querySelectorAll('.workbench-tools[open],.row-more[open]').forEach(other => { if (other !== details) other.open = false; });
        positionMenu(details);
      }
    });
  };
  wireMenu(tools);
  panel.addEventListener('click', e => { if (e.target.closest('button:not(.appearance-option)')) tools.open = false; });
  // The finance form is static. Its menu needs to be wired only once.
  const deleteButton = document.querySelector('#financeForm .form-footer > .btn-delete');
  const more = document.createElement('details');
  more.className = 'row-more';
  more.innerHTML = '<summary class="btn btn-secondary btn-sm" aria-label="更多操作">更多 <span aria-hidden="true">⌄</span></summary><div class="row-more-panel"></div>';
  deleteButton.before(more);
  more.lastElementChild.append(deleteButton);
  deleteButton.addEventListener('click', () => { more.open = false; });
  wireMenu(more);
  const closeMenus = () => document.querySelectorAll('.workbench-tools[open],.row-more[open]').forEach(d => d.open = false);
  document.addEventListener('click', e => { if (!e.target.closest('.workbench-tools,.row-more')) closeMenus(); });
  document.addEventListener('keydown', e => {
    if(e.key!=='Escape' || e.defaultPrevented) return;
    const menu=document.querySelector('.workbench-tools[open],.row-more[open]');
    if(menu){closeMenus();menu.querySelector('summary').focus({preventScroll:true});}
    else if(sidebar.classList.contains('open') && !document.querySelector('dialog[open],.quick-add-menu:not([hidden])')){
      closeSidebar();document.getElementById('sidebarOpen').focus();
    }
  });
  window.addEventListener('resize', () => { closeMenus(); if (!matchMedia('(max-width:1024px)').matches) closeSidebar(); });
  document.addEventListener('scroll',e=>{if(!e.target.closest?.('.tools-panel,.row-more-panel'))closeMenus();},true);
  // Keep fixed editing surfaces outside animated page containers.
  const financeModal = document.getElementById('financeModal');
  document.body.append(financeModal);
  financeModal.setAttribute('role', 'dialog'); financeModal.setAttribute('aria-modal', 'true');
  financeModal.setAttribute('aria-labelledby', 'finModalTitle');
  financeModal.querySelector('.modal-close').setAttribute('aria-label', '关闭编辑');
  // 每次只管理最上层的焦点；返回时不改变列表的滚动位置。
  for (const overlay of document.querySelectorAll('.modal-overlay')) {
    const title=overlay.querySelector('.modal-header');
    if(!overlay.hasAttribute('role'))overlay.setAttribute('role','dialog');
    overlay.setAttribute('aria-modal','true');
    if(title&&!overlay.hasAttribute('aria-label')&&!overlay.hasAttribute('aria-labelledby')){
      title.id ||= overlay.id+'Heading';overlay.setAttribute('aria-labelledby',title.id);
    }
    const focusable=()=>[...overlay.querySelectorAll('button,input,select,textarea,summary')].filter(el=>!el.matches(':disabled') && !el.closest('details:not([open]) :not(summary)') && el.getClientRects().length);
    let opener;
    new MutationObserver(()=>{
      if(overlay.classList.contains('active')){
        opener=document.activeElement;
        const target=overlay.querySelector('.modal-close,.btn-secondary') || focusable()[0];
        target?.focus({preventScroll:true});
      } else if(opener?.isConnected) opener.focus({preventScroll:true});
    }).observe(overlay,{attributes:true,attributeFilter:['class']});
    overlay.addEventListener('keydown',e=>{
      if(e.key!=='Tab')return;
      const items=focusable(), first=items[0],last=items.at(-1);
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
      if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
    });
  }
  // Move existing forms, preserving listeners, validation and save behavior.
  const formDrawers = [
    ['sessionForm', '培训场次', 'editSession', 'resetSessionForm'],
    ['budgetForm', '预算计划', 'editBudget', 'resetBudgetForm'],
    ['expenseForm', '开销记录', 'editExpense', 'resetExpenseForm']
  ];
  formDrawers.forEach(([id, label, editName, resetName]) => {
    const form = document.getElementById(id);
    const add = document.createElement('button'); add.className = 'btn btn-primary';
    add.type = 'button'; add.textContent = '＋ 新增' + label;
    // A card with its own header carries the add action there; shared panels keep a toolbar.
    const header = form.closest('.budget-panel') ? null : form.closest('.card')?.querySelector(':scope > .card-header');
    if (header) header.append(add);
    else { const toolbar = document.createElement('div'); toolbar.className = 'record-toolbar'; toolbar.append(add); form.before(toolbar); }
    const drawer = document.createElement('dialog'); drawer.className = 'record-drawer';
    drawer.setAttribute('aria-labelledby', id + '-heading');
    drawer.innerHTML = `<div class="modal-header"><h2 id="${id}-heading">${label}</h2><button type="button" class="modal-close" aria-label="关闭编辑">×</button></div><div class="modal-body"></div>`;
    drawer.querySelector('.modal-body').append(form); document.body.append(drawer);
    const heading = drawer.querySelector('h2');
    drawer.querySelector('.modal-close').addEventListener('click', () => drawer.close());
    const cancel = document.createElement('button'); cancel.type = 'button';
    cancel.className = 'btn btn-secondary'; cancel.textContent = '取消';
    cancel.addEventListener('click', () => drawer.close());
    form.querySelector('.form-footer').prepend(cancel);
    add.addEventListener('click', () => {
      window[resetName](); heading.textContent = '新增' + label; drawer.showModal();
      // 打开就能打字：落在第一个还空着的必填项上，而不是关闭按钮。
      const first = [...form.querySelectorAll('input[required],select[required],textarea[required]')].find(field => !field.value && field.type !== 'hidden');
      (first || form.querySelector('input,select,textarea'))?.focus();
    });
    // 侧栏「记一笔」从这里打开同一个抽屉。
    (window.LDNew ||= {})[id] = () => add.click();
    const edit = window[editName];
    window[editName] = function(...args) {
      const result = edit.apply(this, args); heading.textContent = '编辑' + label;
      if (!drawer.open) drawer.showModal();
      return result;
    };
  });
  // Brand: a wave mark for Surfin, with the product line beneath the name.
  document.querySelector('.brand-mark').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 10c2.9 0 2.9-3.2 5.7-3.2S12.1 10 15 10s2.8-3.2 5.5-3.2"/><path d="M3.5 16.4c2.9 0 2.9-3.2 5.7-3.2s2.9 3.2 5.8 3.2 2.8-3.2 5.5-3.2" opacity=".62"/></svg>';
  const title = document.querySelector('.sidebar-title');
  const brandText = document.createElement('span'); brandText.className = 'brand-text';
  title.replaceWith(brandText); brandText.append(title, Object.assign(document.createElement('span'), { className: 'brand-sub', textContent: '学习发展工作台' }));
})();
