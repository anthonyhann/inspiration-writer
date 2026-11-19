/* 灵感写手 · 工作台示例
   纯原生，无依赖。所有数据仅存在当前页面与 localStorage（主题）。
   交互覆盖：视图切换 / 记录灵感 / 筛选 / 文档 / 排期 / 发布 / 命令面板 / 明暗。 */

(function () {
  'use strict';

  var $ = function (selector, scope) { return (scope || document).querySelector(selector); };
  var $$ = function (selector, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(selector)); };
  var root = document.documentElement;
  var toastEl = $('#toast');
  var toastText = $('#toastText');
  var toastTimer = 0;

  function toast(message) {
    if (!toastEl || !toastText) return;
    toastText.textContent = message;
    toastEl.classList.add('is-on');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.classList.remove('is-on'); }, 2200);
  }

  /* ── 视图 ─────────────────────────────────────────────────────────── */

  var views = $$('.view');
  var navButtons = $$('.app-nav [data-view]');

  function go(name, options) {
    if (!document.getElementById('view-' + name)) return;
    views.forEach(function (view) {
      var active = view.id === 'view-' + name;
      view.hidden = !active;
      if (active) {
        view.classList.remove('is-entering');
        void view.offsetWidth;
        view.classList.add('is-entering');
      }
    });
    navButtons.forEach(function (button) {
      if (button.dataset.view === name) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    if (!options || !options.keepScroll) window.scrollTo(0, 0);
    try { history.replaceState(null, '', '#' + name); } catch (error) { /* file:// 下静默 */ }
  }

  document.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-view]');
    if (trigger) {
      go(trigger.dataset.view);
      if (trigger.hasAttribute('data-close-cmdk')) closeCmdk();
      return;
    }
    var close = event.target.closest('[data-close-drawer]');
    if (close) closeDrawer();
  });

  var startView = window.location.hash.replace('#', '');
  var knownViews = views.map(function (view) { return view.id.replace('view-', ''); });
  go(knownViews.indexOf(startView) > -1 ? startView : 'ideas', { keepScroll: true });

  /* ── 明暗主题 ─────────────────────────────────────────────────────── */

  var themeBtn = $('#themeBtn');

  function setTheme(theme, announce) {
    root.dataset.theme = theme;
    try { localStorage.setItem('iw-theme', theme); } catch (error) { /* 忽略 */ }
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
      themeBtn.setAttribute('aria-label', theme === 'dark' ? '切换到浅色主题' : '切换到深色主题');
    }
    if (announce) toast(theme === 'dark' ? '已切到深色主题' : '已切到浅色主题');
  }

  try {
    var savedTheme = localStorage.getItem('iw-theme') || localStorage.getItem('iw-kit-theme');
    if (savedTheme === 'dark' || savedTheme === 'light') setTheme(savedTheme, false);
  } catch (error) { /* 忽略 */ }

  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
    });
  }

  var settingsBtn = $('[data-test="settings"]');
  if (settingsBtn) {
    settingsBtn.addEventListener('click', function () {
      toast('设置页不在本示例中，可参考 v2/settings.html');
    });
  }

  /* ── 灵感墙 ───────────────────────────────────────────────────────── */

  var composer = $('#composer');
  var composerText = $('#composerText');
  var composerHint = $('#composerHint');
  var wall = $('#wall');
  var composerKind = '文字';
  var wallEmpty = null;
  var activeFilter = 'all';
  var chips = $$('.iw-chip[data-filter]');

  var placeholders = {
    '文字': '记下一个灵感，或贴一个链接',
    '金句': '记一句值得反复读的话',
    '链接': '贴一个链接，自动抓标题',
    '图片': '图片先落收集箱，稍后再归类型',
    '视频': '记下视频灵感，或贴一条参考'
  };

  $$('.iw-composer-tab', composer).forEach(function (tab) {
    tab.addEventListener('click', function () {
      composerKind = tab.dataset.kind || '文字';
      $$('.iw-composer-tab', composer).forEach(function (other) {
        other.setAttribute('aria-selected', other === tab ? 'true' : 'false');
      });
      composerText.placeholder = placeholders[composerKind] || placeholders['文字'];
      composerText.focus();
    });
  });

  if (composerText) {
    composerText.addEventListener('input', function () {
      composerText.style.height = 'auto';
      composerText.style.height = Math.min(150, composerText.scrollHeight) + 'px';
    });
    composerText.addEventListener('keydown', function (event) {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        if (composer) composer.requestSubmit();
      }
    });
  }

  function createIdeaCard(value, kind) {
    var typeMap = { '文字': '观点', '金句': '金句', '链接': '链接', '图片': '观点', '视频': '视频' };
    var type = typeMap[kind] || '观点';
    var lines = value.split('\n');
    var first = lines.shift().slice(0, 34);
    var rest = lines.join(' ').trim();

    var card = document.createElement('article');
    card.className = 'iw-wall-card is-new';
    card.dataset.type = type;
    if (type === '金句') card.classList.add('iw-wall-card--quote');

    if (kind === '链接') {
      var link = document.createElement('div');
      link.className = 'wc-link';
      var fav = document.createElement('span');
      fav.className = 'fav';
      fav.innerHTML = '<svg class="ic ic--sm"><use href="#i-link"/></svg>';
      var host = document.createElement('span');
      host.textContent = value.replace(/^https?:\/\//, '').split('/')[0];
      link.appendChild(fav);
      link.appendChild(host);
      card.appendChild(link);
    }

    var body = document.createElement('div');
    body.className = 'wc-bd';

    var kicker = document.createElement('div');
    kicker.className = 'wc-kicker';
    kicker.textContent = type + ' · NEW';

    var title = document.createElement('h3');
    title.textContent = first || '未命名灵感';

    var copy = document.createElement('p');
    copy.textContent = rest || '刚记下来，还没想好归到哪一类。';

    var meta = document.createElement('div');
    meta.className = 'wc-meta';
    meta.innerHTML = '<span>JUST NOW</span><span class="dot"></span><span>刚刚</span>';

    body.appendChild(kicker);
    body.appendChild(title);
    body.appendChild(copy);
    body.appendChild(meta);
    card.appendChild(body);
    return card;
  }

  function ensureEmpty(show) {
    if (!wall) return;
    if (!wallEmpty) {
      wallEmpty = document.createElement('div');
      wallEmpty.className = 'iw-empty';
      wallEmpty.id = 'wallEmpty';
      wallEmpty.style.padding = '46px 18px';
      wallEmpty.style.textAlign = 'center';
      wallEmpty.style.breakInside = 'avoid';
      wall.appendChild(wallEmpty);
    }
    wallEmpty.textContent = '没有符合条件的灵感。按 ⌘N 记一条，或换个类型。';
    wallEmpty.hidden = !show;
  }

  function applyFilter() {
    if (!wall) return;
    var cards = $$('.iw-wall-card', wall);
    var visible = 0;
    cards.forEach(function (card) {
      var show = activeFilter === 'all' || card.dataset.type === activeFilter;
      card.hidden = !show;
      if (show) visible += 1;
    });
    ensureEmpty(visible === 0);
  }

  function updateFilterCounts() {
    if (!wall) return;
    var cards = $$('.iw-wall-card', wall);
    chips.forEach(function (chip) {
      var filter = chip.dataset.filter;
      var count = filter === 'all' ? cards.length : cards.filter(function (card) { return card.dataset.type === filter; }).length;
      var badge = chip.querySelector('.iw-mono');
      if (badge) badge.textContent = String(count);
      chip.hidden = filter !== 'all' && count === 0;
    });
    var heroCount = $('#ideaCount');
    if (heroCount) heroCount.textContent = String(cards.length);
    var allBadge = $('#chipAll');
    if (allBadge) allBadge.textContent = String(cards.length);
  }

  function setFilter(value) {
    activeFilter = value;
    chips.forEach(function (chip) {
      var on = chip.dataset.filter === value;
      chip.classList.toggle('is-on', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    applyFilter();
  }

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () { setFilter(chip.dataset.filter); });
  });

  if (composer) {
    composer.addEventListener('submit', function (event) {
      event.preventDefault();
      var value = composerText.value.trim();
      if (!value) {
        toast('先写一句，再记下来');
        composerText.focus();
        return;
      }
      wall.prepend(createIdeaCard(value, composerKind));
      composerText.value = '';
      composerText.style.height = 'auto';
      updateFilterCounts();
      setFilter('all');
      toast('已记到灵感墙 · 本地');
    });
  }

  if (wall) {
    wall.addEventListener('click', function (event) {
      if (event.target.closest('.iw-wall-card')) toast('打开灵感详情（演示）');
    });
    updateFilterCounts();
    applyFilter();
  }

  /* 布局切换（网格 / 列表）：示例中只切换按钮状态 */
  var layoutButtons = $$('.home-toolbar .iw-seg button');
  layoutButtons.forEach(function (button, index) {
    button.addEventListener('click', function () {
      layoutButtons.forEach(function (other) {
        other.setAttribute('aria-pressed', other === button ? 'true' : 'false');
      });
      toast(index === 0 ? '已切到瀑布流' : '已切到列表（示例未展开）');
    });
  });

  $$('.inbox-item').forEach(function (item) {
    item.addEventListener('click', function () { toast('已打开收集项 · 待整理'); });
  });

  /* ── 内容工作区 ───────────────────────────────────────────────────── */

  var docItems = $$('#docList .doc-item');
  var docTitle = $('#docTitle');
  var docBody = $('#docBody');
  var wordCount = $('#wordCount');
  var docSearch = $('#docSearch');
  var docState = $('.editor-head .doc-state');

  function stateToDot(state) {
    if (state === '已发布') return '已发';
    if (state === '待审核') return '待发';
    return state || '草稿';
  }

  function countWords() {
    if (!docBody) return 0;
    var text = docBody.value.trim();
    var cjk = (text.match(/[\u3400-\u9fff]/g) || []).length;
    var latin = text.replace(/[\u3400-\u9fff]/g, ' ').split(/\s+/).filter(Boolean).length;
    return cjk + latin;
  }

  function updateWordCount() {
    if (!wordCount) return;
    wordCount.textContent = countWords().toLocaleString('zh-CN') + ' 字';
  }

  docItems.forEach(function (item) {
    item.addEventListener('click', function () {
      docItems.forEach(function (other) { other.classList.toggle('is-active', other === item); });
      if (docTitle) docTitle.value = item.dataset.title || '';
      var state = item.dataset.state || '草稿';
      if (docState) {
        var dot = docState.querySelector('.iw-state-dot');
        if (dot) dot.dataset.state = stateToDot(state);
        Array.prototype.slice.call(docState.childNodes).forEach(function (node) {
          if (node.nodeType === 3) docState.removeChild(node);
        });
        docState.appendChild(document.createTextNode(' ' + stateToDot(state) + ' · 自动保存'));
      }
      updateWordCount();
      toast('已打开：' + (item.dataset.title || '未命名'));
    });
  });

  if (docBody) {
    docBody.addEventListener('input', updateWordCount);
    updateWordCount();
  }

  if (docSearch) {
    docSearch.addEventListener('input', function () {
      var query = docSearch.value.trim().toLowerCase();
      docItems.forEach(function (item) {
        item.hidden = !!query && (item.dataset.title || '').toLowerCase().indexOf(query) === -1;
      });
    });
  }

  var steps = $$('#stepper .iw-step');
  steps.forEach(function (step) {
    step.addEventListener('click', function () {
      var current = Number(step.dataset.step);
      steps.forEach(function (other) {
        var own = Number(other.dataset.step);
        other.classList.toggle('is-done', own < current);
        if (own === current) other.setAttribute('aria-current', 'step');
        else other.removeAttribute('aria-current');
      });
      toast('已到第 ' + current + ' 步');
    });
  });

  /* ── 排期 ─────────────────────────────────────────────────────────── */

  var calGrid = $('#calGrid');
  var schedFoot = $('#schedFoot');
  var weekdays = {
    '11-16': '周一', '11-17': '周二', '11-18': '周三', '11-19': '周四',
    '11-20': '周五', '11-21': '周六', '11-22': '周日'
  };

  function selectDay(day) {
    if (!calGrid || !day) return;
    $$('.cal-day', calGrid).forEach(function (cell) {
      cell.classList.toggle('is-selected', cell === day);
    });
    var date = day.dataset.day;
    var events = $$('.cal-event', day);
    var first = events.length ? $('.tm', events[0]) : null;
    var summary = events.length
      ? events.length + ' 条' + (date === '11-18' ? '待确认' : '待发') + ' · 最早 ' + (first ? first.textContent : '—')
      : '本周留白 · 可排一条';
    if (schedFoot) {
      schedFoot.innerHTML = '';
      var label = document.createElement('b');
      label.textContent = date + ' · ' + (weekdays[date] || '');
      var text = document.createElement('span');
      text.textContent = summary;
      schedFoot.appendChild(label);
      schedFoot.appendChild(text);
    }
  }

  if (calGrid) {
    calGrid.addEventListener('click', function (event) {
      var day = event.target.closest('.cal-day');
      if (!day) return;
      selectDay(day);
      var slot = event.target.closest('.cal-slot');
      if (slot) toast('已占用 ' + (slot.dataset.slot || '周五 20:00') + '（演示）');
    });
  }

  function pickFriday() {
    var friday = $('.cal-day[data-day="11-20"]', calGrid);
    if (friday) selectDay(friday);
  }

  /* ── 发布中心 ─────────────────────────────────────────────────────── */

  var pubFilter = $('#pubFilter');
  var pubRows = $$('#pubTable tbody tr');
  var pubCount = $('#pubCount');
  var currentPubFilter = 'all';

  function applyPubFilter(value) {
    currentPubFilter = value;
    var visible = 0;
    pubRows.forEach(function (row) {
      var show = value === 'all' || row.dataset.status === value;
      row.hidden = !show;
      if (show) visible += 1;
    });
    if (pubCount) pubCount.textContent = '显示 ' + visible + ' / 11 条';
    if (pubFilter) {
      $$('button', pubFilter).forEach(function (button) {
        button.setAttribute('aria-pressed', button.dataset.pub === value ? 'true' : 'false');
      });
    }
  }

  if (pubFilter) {
    pubFilter.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-pub]');
      if (button) applyPubFilter(button.dataset.pub);
    });
    applyPubFilter('all');
  }

  function setRowPending(row) {
    if (!row) return;
    row.dataset.status = '待审核';
    var badge = $('.iw-badge', row);
    if (badge) {
      badge.className = 'iw-badge iw-badge--warn';
      badge.textContent = '待审核';
    }
    var lastCell = row.lastElementChild;
    if (lastCell) {
      lastCell.innerHTML = '<button class="iw-btn iw-btn-sm iw-btn-secondary" type="button" data-view="content">去审核</button>';
    }
    applyPubFilter(currentPubFilter);
  }

  /* ── 抽屉与命令面板 ───────────────────────────────────────────────── */

  var drawer = $('#humanDrawer');
  var cmdk = $('#cmdk');
  var cmdkInput = $('#cmdkInput');
  var cmdkItems = $$('.cmdk-item', cmdk);
  var cmdkIndex = 0;

  function openDrawer() {
    if (!drawer) return;
    drawer.hidden = false;
    window.requestAnimationFrame(function () { drawer.classList.add('is-open'); });
  }

  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove('is-open');
    drawer.hidden = true;
  }

  function visibleCmdkItems() {
    return cmdkItems.filter(function (item) { return !item.hidden; });
  }

  function setCmdkActive(item) {
    cmdkItems.forEach(function (other) { other.classList.toggle('is-active', other === item); });
    if (item) item.scrollIntoView({ block: 'nearest' });
  }

  function openCmdk() {
    if (!cmdk) return;
    cmdk.hidden = false;
    cmdk.classList.add('is-open');
    cmdkInput.value = '';
    cmdkItems.forEach(function (item) { item.hidden = false; });
    var items = visibleCmdkItems();
    cmdkIndex = 0;
    setCmdkActive(items[0]);
    window.setTimeout(function () { cmdkInput.focus(); }, 0);
  }

  function closeCmdk() {
    if (!cmdk) return;
    cmdk.classList.remove('is-open');
    cmdk.hidden = true;
  }

  if (cmdk) {
    cmdk.addEventListener('click', function (event) {
      if (event.target.closest('[data-close-cmdk]')) { closeCmdk(); return; }
      var item = event.target.closest('.cmdk-item');
      if (!item) return;
      closeCmdk();
      if (item.dataset.cmdView) go(item.dataset.cmdView);
      else if (item.dataset.cmdAction === 'new') {
        go('ideas');
        if (composerText) composerText.focus();
        toast('记一条新灵感');
      } else if (item.dataset.cmdAction === 'theme') {
        if (themeBtn) themeBtn.click();
      }
    });

    if (cmdkInput) {
      cmdkInput.addEventListener('input', function () {
        var query = cmdkInput.value.trim().toLowerCase();
        cmdkItems.forEach(function (item) {
          item.hidden = !!query && item.textContent.toLowerCase().indexOf(query) === -1;
        });
        var items = visibleCmdkItems();
        cmdkIndex = 0;
        setCmdkActive(items[0]);
      });

      cmdkInput.addEventListener('keydown', function (event) {
        var items = visibleCmdkItems();
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          if (!items.length) return;
          cmdkIndex = (cmdkIndex + 1) % items.length;
          setCmdkActive(items[cmdkIndex]);
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          if (!items.length) return;
          cmdkIndex = (cmdkIndex - 1 + items.length) % items.length;
          setCmdkActive(items[cmdkIndex]);
        } else if (event.key === 'Enter') {
          event.preventDefault();
          var item = items[cmdkIndex] || items[0];
          if (item) item.click();
        }
      });
    }
  }

  $$('[data-open-cmdk]').forEach(function (button) {
    button.addEventListener('click', openCmdk);
  });

  /* ── 动作委托 ─────────────────────────────────────────────────────── */

  document.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-action]');
    if (!trigger) return;
    var action = trigger.dataset.action;

    if (action === 'preview') {
      toast('渠道版预览已生成（演示）');
    } else if (action === 'schedule') {
      go('schedule');
      toast('已送到排期 · 待确认');
    } else if (action === 'slot') {
      go('schedule');
      pickFriday();
      toast('已占用周五 20:00（演示）');
    } else if (action === 'auto') {
      go('schedule');
      pickFriday();
      toast('已按互动时段自动排入周五 20:00（示例）');
    } else if (action === 'receipt') {
      toast('回执已取回 · 读数 24h 后回采（示例）');
    } else if (action === 'stop') {
      setRowPending(trigger.closest('tr'));
      toast('已停止发布 · 内容回到待审核');
    } else if (action === 'human') {
      openDrawer();
    } else if (action === 'reauth') {
      var failed = $('tr[data-status="失败"]', $('#pubTable'));
      setRowPending(failed);
      closeDrawer();
      toast('授权已刷新，等待重新审核');
    } else if (action === 'sync') {
      toast('回执同步完成 · 10:06（示例）');
    }
  });

  /* ── 全局键盘 ─────────────────────────────────────────────────────── */

  document.addEventListener('keydown', function (event) {
    var meta = event.metaKey || event.ctrlKey;
    if (meta && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (cmdk && cmdk.classList.contains('is-open')) closeCmdk();
      else openCmdk();
      return;
    }
    if (meta && event.key.toLowerCase() === 'n') {
      event.preventDefault();
      go('ideas');
      if (composerText) composerText.focus();
      toast('记一条新灵感');
      return;
    }
    if (event.key === 'Escape') {
      if (cmdk && cmdk.classList.contains('is-open')) closeCmdk();
      else if (drawer && drawer.classList.contains('is-open')) closeDrawer();
    }
  });

})();
