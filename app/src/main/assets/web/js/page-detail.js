/* ============================================================
 * page-detail.js — 议题 / 拉取请求 / 提交 / 发布 / Actions 运行
 * ============================================================ */
(function () {
  'use strict';
  var U = window.Util, UI = window.UI, P = (window.Pages = window.Pages || {});

  /* 取正文时要「markdown + 官方渲染好的 html」两份：
   * markdown 留给引用 / 编辑（那两处必须是原文），html 用来渲染 ——
   * 官方那份里，附件的类型（<img> 还是 <video>）和宽高都是服务端写好的，
   * 客户端不用猜。实测 `full` 一次请求就能把两份都带回来，
   * 不必为 html 再打一遍接口。 */
  var FULL = 'application/vnd.github.full+json';

  /* ── 下载即关联 ──

     ⚠️ 来源**必须钉在按钮上**，不能存在模块级变量里。

     早先的写法是一个全局 _curFull，进 release / run 页时赋值，下载时读它。
     问题：它是**陈旧状态** —— 用户看完 A 仓库的发布页，再切到 B 仓库从
     别处（文件页、仓库主页）下载一个 APK，_curFull 还停在 A，于是装了
     B 的软件却绑成 A 的仓库。表现就是「我下的是这个，怎么绑的是那个」。

     现在渲染按钮时把 owner/repo 直接写进 data-repo，点哪个按钮就用哪个
     来源 —— 来源跟按钮同生共死，不存在过期这回事。

     入账用的是**实际安装的 APK 的包名**（原生 getPackageArchiveInfo 读的），
     不是文件名猜的。所以「装 a 就绑 a」是硬的。 */
  function parseRepo(s) {
    var m = /^([^/\s]+)\/([^/\s]+)$/.exec(String(s || '').trim());
    return m ? { owner: m[1], repo: m[2] } : null;
  }

  /**
   * @param repoStr 显式来源 "owner/repo"，优先用它；
   *                没有才退回（老路径）。传 null 即「来源不明，不关联」。
   */
  function installTracked(url, name, tag, asset, repoStr) {
    var b = window.NativeBridge;
    var r = parseRepo(repoStr);
    var headers = { Accept: 'application/vnd.android.package-archive' };
    try {
      if (b && typeof b.installApkTracked === 'function' && r) {
        b.installApkTracked(url, name, JSON.stringify(headers),
          r.owner, r.repo, tag || '', asset || name, 'release');
        return true;
      }
      if (b && typeof b.installApk === 'function') {
        b.installApk(url, name, JSON.stringify(headers), 'release');
        return true;
      }
      if (window.Native && typeof window.Native.installApk === 'function') {
        window.Native.installApk(url, name, headers, 'release');
        return true;
      }
    } catch (e) {
    try{window.__diagJs&&window.__diagJs("page-detail.js",e)}catch(__diagIgnored){} /* 落到下面 */ }
    return false;
  }

  /* 正文渲染：有官方渲染好的 HTML 就用它（类型、宽高都是现成的），
   * 没有（老缓存、接口没给）就退回自己渲染 Markdown —— 行为与以前一致。 */
  function mountBody(el, it, full) {
    if (!el) return;
    if (it && it.body_html) window.MD.mountHtml(el, it.body_html, { repo: full });
    else window.MD.mount(el, (it && it.body) || '', { repo: full });
  }

  /* =================== 议题 / PR 详情 =================== */
  P.issue = {
    title: function (ctx) { return '#' + ctx.number; },
    render: function (ctx, host) {
      var full = ctx.owner + '/' + ctx.repo;
      var n = ctx.number;
      var hintPR = !!ctx.isPR;
      host.innerHTML = '<div class="card flat" style="border:0">' + UI.skeleton(4) + '</div>';
      // 渲染纪元：详情类页面都是「发一个请求、回来写整页」，响应比返回键慢时
      // 页面已经换了人 —— 整份丢弃（含错误框）。回调里还会改顶栏标题，一并护住。
      var epoch = window.Router.viewEpoch;
      var load = hintPR
        ? window.API.get('/repos/' + full + '/pulls/' + n, null, { accept: FULL })
        : window.API.get('/repos/' + full + '/issues/' + n, null, { accept: FULL });
      return load.then(function (r) {
        if (epoch !== window.Router.viewEpoch) return;
        var it = r.data;
        var isPR = hintPR || !!it.pull_request;
        window.App.title('#' + n, full);
        host.innerHTML =
          '<div class="detail-head">' +
          '<div class="detail-title">' + U.esc(it.title) + ' <span class="detail-number">#' + n + '</span></div>' +
          '<div class="detail-sub">' + UI.stateBadge(it, isPR) +
          '<span>' + U.esc((it.user && it.user.login) || '') + window.I18n.t(' 创建于 ') + U.timeAgo(it.created_at) + '</span>' +
          '<span>' + it.comments + window.I18n.t(" 条评论</span></div>") +
          (it.labels && it.labels.length ? '<div class="rowflex wrap mt12">' + it.labels.map(function (l) {
            return '<span class="label" style="' + U.labelStyle(l.color) + '">' + U.esc(l.name) + '</span>';
          }).join('') + '</div>' : '') +
          '<div class="rowflex wrap mt12">' +
          (it.assignees && it.assignees.length ? '<span class="chip">' + window.icon('person', 13) + U.esc(it.assignees.map(function (a) { return a.login; }).join('、')) + '</span>' : '') +
          (it.milestone ? '<span class="chip">' + window.icon('milestone', 13) + U.esc(it.milestone.title) + '</span>' : '') +
          (it.head ? '<span class="chip mono">' + U.esc(it.head.ref) + ' → ' + U.esc(it.base.ref) + '</span>' : '') +
          '</div></div>' +
          '<div id="iextras"></div>' +
          (isPR ? '<div class="tabs" id="dtabs">' +
            ['conversation', 'files', 'commits', 'checks'].map(function (t, i) {
              var label = { conversation: window.I18n.t('会话'), files: window.I18n.t('文件改动'), commits: window.I18n.t('提交'), checks: window.I18n.t('检查') }[t];
              return '<button data-t="' + t + '" class="' + (i === 0 ? 'active' : '') + '">' + label +
                (t === 'files' && it.changed_files ? '<span class="cnt">' + it.changed_files + '</span>' : '') + '</button>';
            }).join('') + '</div>' : '') +
          '<div id="dbody"></div>';

        var dbody = UI.$('#dbody', host);
        UI.$$('#dtabs button', host).forEach(function (b) {
          b.onclick = function () {
            UI.$$('#dtabs button', host).forEach(function (x) { x.classList.remove('active'); });
            b.classList.add('active');
            renderPRTab(b.getAttribute('data-t'), full, n, it, dbody);
          };
        });
        if (isPR) renderPRTab('conversation', full, n, it, dbody);
        else renderConversation(full, n, it, dbody);

        setupIssueActions(full, n, it, isPR);
        /* 官方议题能力增强：侧栏状态、Reactions、任务清单、子议题/依赖 */
        try { if (window.IssueExtras) window.IssueExtras.enhance(full, n, it, host); } catch (e) {
    try{window.__diagJs&&window.__diagJs("page-detail.js",e)}catch(__diagIgnored){} }
      }).catch(function (e) {
        if (epoch !== window.Router.viewEpoch) return;
        host.innerHTML = UI.errorBox(e);
      });
    }
  };

  function setupIssueActions(full, n, it, isPR) {
    var acts = [];
    if (window.Session.isLogin) {
      acts.push({ icon: it.state === 'open' ? 'issue-closed' : 'issue-opened', label: it.state === 'open' ? window.I18n.t('关闭') : window.I18n.t('重新打开'), key: 'state' });
      acts.push({ icon: 'tag', label: window.I18n.t('标签'), key: 'labels' });
      acts.push({ icon: 'person', label: window.I18n.t('指派'), key: 'assign' });
      if (isPR && it.state === 'open') {
        acts.push({ icon: 'eye', label: window.I18n.t('评审'), key: 'review' });
        acts.push({ icon: 'git-merge', label: window.I18n.t('合并'), key: 'merge' });
        acts.push({ icon: 'file-code', label: window.I18n.t('编辑文件'), key: 'editfiles' });
      }
      acts.push({ icon: 'link-external', label: window.I18n.t('在浏览器打开'), key: 'web' });
    } else {
      acts.push({ icon: 'link-external', label: window.I18n.t('在浏览器打开'), key: 'web' });
    }
    /* 官方议题菜单：编辑/里程碑/指派/订阅/锁定/置顶/关闭原因/转移/复制/关系 */
    try {
      if (window.IssueExtras) {
        var extra = window.IssueExtras.menuItems(full, n, it);
        if (extra && extra.length) acts = acts.concat(extra);
      }
    } catch (e) {
    try{window.__diagJs&&window.__diagJs("page-detail.js",e)}catch(__diagIgnored){} }
    window.App.setActions([{ icon: 'kebab-horizontal', onClick: function () {
      UI.menu(window.I18n.t('操作'), acts).then(function (k) {
        if (!k) return;
        try { if (window.IssueExtras && window.IssueExtras.dispatch(k, full, n, it)) return; } catch (e) {
    try{window.__diagJs&&window.__diagJs("page-detail.js",e)}catch(__diagIgnored){} }
        if (k === 'web') { var u = it.html_url; return window.NativeBridge && NativeBridge.openExternal ? NativeBridge.openExternal(u) : window.open(u, '_blank'); }
        if (k === 'state') return toggleState(full, n, it);
        if (k === 'labels') return pickLabels(full, n, it);
        if (k === 'assign') return pickAssignees(full, n);
        if (k === 'review') return reviewPR(full, n, it);
        if (k === 'merge') return mergePR(full, n, it);
        if (k === 'editfiles') {
          return window.Extras && window.Extras.editPRFiles
            ? window.Extras.editPRFiles(full, n, it)
            : UI.toast(window.I18n.t('当前版本不支持'));
        }
      });
    } }]);
    document.getElementById('fab').hidden = false;
    document.getElementById('fab').innerHTML = window.icon('comment', 22);
    document.getElementById('fab').onclick = function () { commentBox(full, n); };
  }

  function toggleState(full, n, it) {
    var next = it.state === 'open' ? 'closed' : 'open';
    window.API.patch('/repos/' + full + '/issues/' + n, { state: next }).then(function () {
      UI.toast(next === 'closed' ? window.I18n.t('已关闭') : window.I18n.t('已重新打开'));
      window.Router.reload();
    }).catch(function (e) { UI.toast(window.I18n.t('操作失败：') + e.message); });
  }

  function pickLabels(full, n, it) {
    window.API.get('/repos/' + full + '/labels', { per_page: 100 }, { cache: 60000 }).then(function (r) {
      var ls = r.data || [];
      if (!ls.length) return UI.toast(window.I18n.t('该仓库没有标签'));
      var root = document.getElementById('sheet-root');
      var cur = (it.labels || []).map(function (l) { return l.name; });
      UI.sheet({
        title: window.I18n.t('编辑标签'),
        body: '<div class="list">' + ls.map(function (l) {
          var on = cur.indexOf(l.name) >= 0;
          return '<button class="list-row" data-l="' + U.esc(l.name) + '" data-on="' + (on ? 1 : 0) + '">' +
            '<span class="label" style="' + U.labelStyle(l.color) + '">' + U.esc(l.name) + '</span>' +
            '<span class="row-side" data-ck style="color:var(--accent)">' + (on ? window.icon('check', 18) : '') + '</span></button>';
        }).join('') + '</div>',
        onMount: function () {
          UI.$$('.list-row', root).forEach(function (b) {
            b.onclick = function () {
              var name = b.getAttribute('data-l'), on = b.getAttribute('data-on') === '1';
              var ck = b.querySelector('[data-ck]');
              var call = on ? window.API.del('/repos/' + full + '/issues/' + n + '/labels/' + encodeURIComponent(name))
                : window.API.post('/repos/' + full + '/issues/' + n + '/labels', { labels: [name] });
              call.then(function () {
                b.setAttribute('data-on', on ? '0' : '1');
                ck.innerHTML = on ? '' : window.icon('check', 18);
              }).catch(function (e) { UI.toast(window.I18n.t('操作失败：') + e.message); });
            };
          });
        },
        onClose: function () { window.Router.reload(); }
      });
    });
  }

  function pickAssignees(full, n) {
    window.API.get('/repos/' + full + '/assignees', { per_page: 100 }, { cache: 60000 }).then(function (r) {
      var users = r.data || [];
      if (!users.length) return UI.toast(window.I18n.t('没有可指派的协作者'));
      UI.menu(window.I18n.t('指派给'), users.map(function (u) { return { icon: 'person', label: u.login, key: u.login }; })).then(function (k) {
        if (!k) return;
        window.API.post('/repos/' + full + '/issues/' + n + '/assignees', { assignees: [k] }).then(function () {
          UI.toast(window.I18n.t('已指派给 ') + k); window.Router.reload();
        }).catch(function (e) { UI.toast(window.I18n.t('操作失败：') + e.message); });
      });
    });
  }

  /** 分支删除：删的是 git ref，路径里的分支名要逐段编码，含 / 的分支名才不会撞车 */
  function deleteBranch(full, ref) {
    return window.API.del('/repos/' + full + '/git/refs/' + String(ref).split('/').map(encodeURIComponent).join('/'));
  }

  function mergePR(full, n, it) {
    window.API.get('/repos/' + full + '/pulls/' + n).then(function (r) {
      var pr = r.data;
      if (pr.merged) return UI.toast(window.I18n.t('该 PR 已合并'));
      if (pr.state === 'closed') return UI.toast(window.I18n.t('该 PR 已关闭，无法合并'));
      if (pr.draft) return UI.toast(window.I18n.t("草稿状态的 PR 不能合并，请先标记为可评审"));

      var st = pr.mergeable_state || '';
      var warn = '';
      if (st === 'dirty') warn = '<div class="fnote" style="color:var(--danger)">' + window.icon('alert', 12) + ' 该分支与目标分支存在冲突，需要先解决冲突</div>';
      else if (st === 'blocked') warn = '<div class="fnote" style="color:var(--danger)">' + window.icon('alert', 12) + ' 被分支保护规则阻止（缺少必需的检查或评审）</div>';
      else if (st === 'behind') warn = '<div class="fnote">' + window.icon('alert', 12) + ' 分支落后于目标分支，建议先更新</div>';
      else if (st === 'unstable') warn = '<div class="fnote">' + window.icon('alert', 12) + ' 有检查未通过，仍可合并</div>';
      else if (pr.mergeable === false) warn = '<div class="fnote">' + window.icon('alert', 12) + ' GitHub 正在计算合并状态，请稍后再试</div>';

      // 待提交的评审意见不能随合并一起发出，先提醒，别让人白写
      var pc = pendingCount(full, n);
      if (pc) warn += '<div class="fnote">' + window.icon('comment', 12) + window.I18n.t(' 还有 ') + pc + ' 条评审意见未提交，合并后这些行号就失效了</div>';

      var canDel = !!(pr.head && pr.head.ref) && pr.head.repo && pr.base.repo &&
        pr.head.repo.full_name === pr.base.repo.full_name && pr.head.ref !== (pr.base.repo.default_branch || '');
      var body = warn +
        '<div class="field"><label>合并方式</label>' +
        UI.seg('mseg', [
          { key: 'merge', label: window.I18n.t('创建合并提交') }, { key: 'squash', label: window.I18n.t('压缩合并') }, { key: 'rebase', label: window.I18n.t('变基合并') }], 'squash') +
        '</div><div class="field"><label>提交标题</label><input class="input" id="mt" value="' + U.esc(pr.title) + '"></div>' +
        '<div class="field"><label>提交描述</label><textarea class="textarea" id="mm" style="min-height:80px"></textarea></div>' +
        (canDel ? '<div class="field"><label class="rowflex" style="gap:8px;align-items:center">' +
          '<input type="checkbox" id="mdel" checked style="width:18px;height:18px">' +
          '<span>合并后删除分支 <span class="mono">' + U.esc(pr.head.ref) + '</span></span></label></div>' : '') +
        '<div class="muted tiny">合并后该拉取请求会自动关闭。</div>';
      var root = document.getElementById('sheet-root');
      UI.sheet({
        title: window.I18n.t('合并拉取请求'), body: body,
        foot: '<button class="btn" data-no>取消</button><button class="btn primary" data-yes>确认合并</button>',
        onMount: function () {
          var method = 'squash';
          UI.$$('#mseg button', root).forEach(function (b) {
            b.onclick = function () {
              method = b.getAttribute('data-v');
              UI.$$('#mseg button', root).forEach(function (x) { x.classList.remove('active'); });
              b.classList.add('active');
            };
          });
          root.querySelector('[data-yes]').onclick = function () {
            if (st === 'dirty' || st === 'blocked') {
              return UI.confirm(window.I18n.t('仍要继续？'), window.I18n.t('当前状态为「') + mergeableText(st) + '」，GitHub 很可能拒绝这次合并。是否仍要尝试？', window.I18n.t('继续'), true)
                .then(function (ok) { if (ok) doMerge(); });
            }
            doMerge();
          };
          function doMerge() {
            UI.loading(true);
            var ref = pr.head && pr.head.ref;
            var wantDel = canDel && root.querySelector('#mdel') && root.querySelector('#mdel').checked;
            window.API.put('/repos/' + full + '/pulls/' + n + '/merge', {
              commit_title: root.querySelector('#mt').value,
              commit_message: root.querySelector('#mm').value,
              merge_method: method
            }).then(function () {
              pending.list = [];
              if (!wantDel) { UI.loading(false); UI.closeSheet(); UI.toast(window.I18n.t('合并成功')); return window.Router.reload(); }
              // 删分支失败不算合并失败 —— 分支可能已被删或受保护，单独提示即可
              return deleteBranch(full, ref).then(function () {
                UI.loading(false); UI.closeSheet(); UI.toast(window.I18n.t('合并成功，分支已删除')); window.Router.reload();
              }).catch(function () {
                UI.loading(false); UI.closeSheet(); UI.toast(window.I18n.t('合并成功，但删除分支失败')); window.Router.reload();
              });
            }).catch(function (e) {
              UI.loading(false);
              UI.toast(window.I18n.t('合并失败：') + (e.status === 405 ? window.I18n.t('不允许合并（可能冲突或未满足保护规则）') : e.message));
            });
          }
          root.querySelector('[data-no]').onclick = function () { UI.closeSheet(); };
        }
      });
    }).catch(function (e) { UI.toast(window.I18n.t('读取 PR 失败：') + e.message); });
  }
  function mergeableText(s) {
    return ({ dirty: window.I18n.t('存在冲突'), blocked: window.I18n.t('被分支保护规则阻止'), behind: window.I18n.t('分支落后'), unstable: window.I18n.t('检查未通过'), draft: window.I18n.t('草稿状态'), clean: window.I18n.t('可合并') })[s] || s;
  }

  /* ---- 会话（正文 + 时间线） ---- */
  function renderConversation(full, n, it, box) {
    var isPR = !!it.head;
    box.innerHTML = '<div id="rvsum"></div><div class="comment">' + UI.avatar(it.user && it.user.login, it.user && it.user.avatar_url, 40, false, true) +
      '<div class="bubble"><div class="bubble-head"><b>' + U.esc((it.user && it.user.login) || 'ghost') + '</b>' +
      '<span class="muted">评论于 ' + U.timeAgo(it.created_at) + '</span>' +
      (it.author_association ? '<span class="chip" style="padding:0 6px">' + assocText(it.author_association) + '</span>' : '') + '</div>' +
      '<div class="bubble-body" id="main-body"></div></div></div>' +
      '<div id="tl"><div style="padding:16px"><div class="spinner"></div></div></div>';
    mountBody(UI.$('#main-body', box), it, full);
    /* 正文跟 README 一样是「骨架先到、内容后填」的，翻译的第一轮看不见它。
     * 打一声招呼，让翻译按整篇模式接上（详情见 ui.js 的 noticeRefresh）。 */
    if (window.UI) UI.noticeRefresh(UI.$('#main-body', box));

    Promise.all([
      window.API.get('/repos/' + full + '/issues/' + n + '/comments', { per_page: 100 }, { accept: FULL }),
      window.API.get('/repos/' + full + '/issues/' + n + '/timeline', { per_page: 100 }).catch(function () { return { data: [] }; })
    ]).then(function (rs) {
      var comments = rs[0].data || [];
      var events = (rs[1].data || []).filter(function (e) {
        /* 与官方时间线对齐：补全锁定/置顶/订阅/重复/里程碑/关联分支等事件 */
        return ['labeled', 'unlabeled', 'closed', 'reopened', 'assigned', 'unassigned', 'referenced', 'renamed', 'review_requested', 'review_requested_removed', 'reviewed', 'head_ref_force_pushed', 'merged', 'cross-referenced', 'milestoned', 'demilestoned', 'locked', 'unlocked', 'pinned', 'unpinned', 'subscribed', 'unsubscribed', 'marked_as_duplicate', 'unmarked_as_duplicate', 'converted_note_to_issue', 'connected', 'disconnected', 'mentioned', 'committed', 'convert_to_draft', 'ready_for_review', 'base_ref_changed', 'deployed', 'added_to_project', 'removed_from_project', 'moved_columns_in_project'].indexOf(e.event) >= 0;
      });
      var all = comments.map(function (c) { return { t: 'c', d: c, at: c.created_at }; })
        .concat(events.map(function (e) { return { t: 'e', d: e, at: e.created_at }; }))
        .sort(function (a, b) { return Date.parse(a.at) - Date.parse(b.at); });
      var tl = UI.$('#tl', box); if (!tl) return;
      tl.innerHTML = all.length ? all.map(function (x) {
        return x.t === 'c' ? commentHtml(x.d) : eventHtml(x.d);
      }).join('') : '<div style="height:1px;background:var(--border)"></div>';
      // 填充分条评论的 Markdown 内容
      var bodies = UI.$$('.bubble-body', tl);
      var ci = 0;
      all.forEach(function (x) {
        if (x.t === 'c') {
          if (bodies[ci]) mountBody(bodies[ci], x.d, full);
          ci++;
        }
      });
      window.bindHashLinks(tl);
      /* 用与 postMount 同一个入口绑（点 = 查看大图，长按 = 打开链接页）。
       * 以前这里直接 img.onclick 覆盖一遍，把 md.js 绑好的处理冲掉了。 */
      UI.$$('.md img', tl).forEach(function (img) { window.MD.bindImageTap(img); });
      UI.$$('[data-quote]', tl).forEach(function (b) {
        b.onclick = function () { commentBox(full, n, b.getAttribute('data-quote')); };
      });
      bindCommentOps(tl, full, n);
    }).catch(function () {
      var tl = UI.$('#tl', box); if (tl) tl.innerHTML = '';
    });

    // PR 才有的评审区：谁批准了 / 谁要求改，以及还没提交的行内意见
    if (isPR) {
      reviewSummary(full, n).then(function (h) {
        var s = UI.$('#rvsum', box); if (!s) return;
        var pc = pendingCount(full, n);
        s.innerHTML = h + (pc ? '<div class="fnote">' + window.icon('comment', 12) +
          window.I18n.t("有 <b>") + pc + window.I18n.t("</b> 条行内评论待提交") +
          '　<button class="btn sm" id="rv-sub">提交评审</button>' +
          '　<button class="btn sm" id="rv-clr">清空</button></div>' : '');
        var sb = UI.$('#rv-sub', s);
        if (sb) sb.onclick = function () { reviewPR(full, n, it); };
        var cb = UI.$('#rv-clr', s);
        if (cb) cb.onclick = function () {
          UI.confirm(window.I18n.t('清空未提交的评论？'), window.I18n.t('这 ') + pc + window.I18n.t(" 条意见还没发给任何人，清空后需要重新写。"), window.I18n.t('清空'), true)
            .then(function (ok) { if (ok) { pending.list = []; UI.toast(window.I18n.t('已清空')); window.Router.reload(); } });
        };
      });
    }
  }

  function assocText(a) {
    return ({ OWNER: window.I18n.t('作者'), MEMBER: window.I18n.t('成员'), COLLABORATOR: window.I18n.t('协作者'), CONTRIBUTOR: window.I18n.t('贡献者'), NONE: window.I18n.t('用户'), MANNEQUIN: window.I18n.t('马甲') })[a] || a;
  }

  function commentHtml(c) {
    /* 只有自己发的评论才给「更多」：别人的评论最多能引用，
       改和删的接口就算硬调也会被 GitHub 挡回来，摆个按钮反而是骗人。 */
    var mine = !!(window.Session.user && c.user && c.user.login === window.Session.user.login);
    return '<div class="comment" data-cid="' + c.id + '" data-cmine="' + (mine ? 1 : 0) +
      '" data-cbody="' + U.esc(encodeURIComponent(c.body || '')) + '">' + UI.avatar(c.user && c.user.login, c.user && c.user.avatar_url, 40, false, true) +
      '<div class="bubble"><div class="bubble-head"><b>' + U.esc((c.user && c.user.login) || 'ghost') + '</b>' +
      '<span class="muted">' + U.timeAgo(c.created_at) + '</span>' +
      (c.author_association ? '<span class="chip" style="padding:0 6px">' + assocText(c.author_association) + '</span>' : '') +
      '<span style="margin-left:auto;display:flex;align-items:center;gap:6px">' +
      '<button class="btn sm" data-quote="' + U.esc((c.body || '').substring(0, 400)) + '">引用</button>' +
      (mine ? '<button class="btn sm" data-cops="' + c.id + '" data-cbody="' +
        U.esc(encodeURIComponent(c.body || '')) + '" aria-label="评论操作">' +
        window.icon('kebab-horizontal', 13) + '</button>' : '') +
      '</span>' +
      '</div><div class="bubble-body md"></div></div></div>';
  }

  /* ---- 评论的编辑与删除（只对自己的评论开放） ----
   * 改走 PATCH、删走 DELETE，地址都是 /repos/:owner/:repo/issues/comments/:id。
   * 注意这套 id 是「会话评论」的：PR 里对着某一行发的那些 inline 评论走的是
   * 另一套 /pulls/comments 接口，时间线里根本不吐它们的 id，所以不在这里处理。 */
  function bindCommentOps(scope, full, n) {
    /* 「…」按钮：只在自己的评论上渲染（见 commentHtml） */
    UI.$$('[data-cops]', scope).forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-cops');
        var raw = b.getAttribute('data-cbody') || '';
        var old = '';
        try { old = decodeURIComponent(raw); } catch (e) {
    try{window.__diagJs&&window.__diagJs("page-detail.js",e)}catch(__diagIgnored){} old = raw; }
        commentMenu(full, n, id, old, true);
      };
    });

    /* 长按整条评论（气泡/头像任意位置）550ms 出同一个菜单：
       跟通知、发布列表的长按一致。自己的评论可编辑/删除，
       别人的评论只给引用 —— 删除按钮摆出来也是骗 GitHub。 */
    UI.$$('[data-cid]', scope).forEach(function (el) {
      var wasLong = UI.bindLongPress(el, function () {
        var id = el.getAttribute('data-cid');
        var raw = el.getAttribute('data-cbody') || '';
        var old = '';
        try { old = decodeURIComponent(raw); } catch (e) {
    try{window.__diagJs&&window.__diagJs("page-detail.js",e)}catch(__diagIgnored){} old = raw; }
        var mine = el.getAttribute('data-cmine') === '1';
        commentMenu(full, n, id, old, mine);
      }, 550);
      /* 长按松手带出的合成 click：吞掉，避免误触评论里的链接 */
      el.addEventListener('click', function (e) {
        if (wasLong()) { e.stopPropagation(); }
      });
    });
  }

  /** 评论操作菜单（「…」按钮与长按共用同一份） */
  function commentMenu(full, n, id, old, mine) {
    var items = [{ icon: 'quote', label: window.I18n.t('引用回复'), key: 'quote' }];
    if (mine) {
      items = [
        { icon: 'pencil', label: window.I18n.t('编辑评论'), key: 'edit' },
        { icon: 'quote', label: window.I18n.t('引用回复'), key: 'quote' },
        '-',
        { icon: 'trash', label: window.I18n.t('删除评论'), key: 'del' }
      ];
    }
    /* 官方：从某条评论直接开新议题 */
    items.push({ icon: 'issue-opened', label: window.I18n.t('从这条评论新建议题'), key: 'newissue' });
    UI.menu(window.I18n.t('评论操作'), items).then(function (k) {
      if (!k) return;
      if (k === 'newissue') {
        try { window.IssueExtras.fromComment(full, n, { body: old, user: null }); }
        catch (e) {
    try{window.__diagJs&&window.__diagJs("page-detail.js",e)}catch(__diagIgnored){} UI.toast(window.I18n.t('当前版本不支持')); }
        return;
      }
      if (k === 'edit') return editComment(full, id, old);
      if (k === 'quote') return commentBox(full, n, old.substring(0, 400));
      if (k === 'del') return deleteComment(full, id);
    });
  }

  function editComment(full, id, old) {
    var root = document.getElementById('sheet-root');
    UI.sheet({
      title: window.I18n.t('编辑评论'), full: true,
      body: '<div class="field"><label>评论内容</label>' +
        '<textarea class="textarea" id="ce" style="min-height:180px">' + U.esc(old) + '</textarea></div>' +
        '<div class="muted tiny">改动会留痕：GitHub 会在评论上标记已被编辑。</div>',
      foot: '<button class="btn" data-no>取消</button><button class="btn primary" data-yes>保存</button>',
      onMount: function () {
        root.querySelector('[data-no]').onclick = function () { UI.closeSheet(); };
        root.querySelector('[data-yes]').onclick = function () {
          var v = root.querySelector('#ce').value.trim();
          if (!v) return UI.toast(window.I18n.t('评论不能为空'));
          if (v === old.trim()) return UI.toast(window.I18n.t('内容没有变化'));
          UI.loading(true);
          window.API.patch('/repos/' + full + '/issues/comments/' + id, { body: v })
            .then(function () {
              UI.loading(false); UI.closeSheet(); UI.toast(window.I18n.t('评论已更新'));
              window.Router.reload();
            })
            .catch(function (e) {
              UI.loading(false);
              UI.toast(window.I18n.t('保存失败：') + (e.status === 403 ? window.I18n.t('没有权限修改这条评论') : e.message));
            });
        };
      }
    });
  }

  function deleteComment(full, id) {
    UI.confirm(window.I18n.t('删除评论？'), window.I18n.t("删除后无法恢复。如果是误发的内容，编辑一下通常比删除更好。"), window.I18n.t('删除'), true)
      .then(function (ok) {
        if (!ok) return;
        UI.loading(true);
        window.API.del('/repos/' + full + '/issues/comments/' + id)
          .then(function () {
            UI.loading(false); UI.toast(window.I18n.t("评论已删除"));
            window.Router.reload();
          })
          .catch(function (e) {
            UI.loading(false);
            UI.toast(window.I18n.t('删除失败：') + (e.status === 403 ? window.I18n.t("没有权限删除这条评论") : e.message));
          });
      });
  }

  function eventHtml(e) {
    var actor = e.actor && e.actor.login;
    var ico = 'dot-fill', text = '';
    switch (e.event) {
      case 'labeled': ico = 'tag'; text = '添加了标签 <span class="label" style="' + U.labelStyle(e.label.color) + '">' + U.esc(e.label.name) + '</span>'; break;
      case 'unlabeled': ico = 'tag'; text = window.I18n.t("移除了标签 ") + U.esc(e.label.name); break;
      case 'closed': ico = 'issue-closed'; text = window.I18n.t("关闭了该议题"); break;
      case 'reopened': ico = 'issue-opened'; text = window.I18n.t('重新打开'); break;
      case 'merged': ico = 'git-merge'; text = '合并了提交 <span class="mono">' + U.esc((e.commit_id || '').substring(0, 7)) + '</span>'; break;
      case 'assigned': ico = 'person'; text = '指派给 <a href="#/' + U.esc(e.assignee.login) + '">' + U.esc(e.assignee.login) + '</a>'; break;
      case 'unassigned': ico = 'person'; text = window.I18n.t("取消指派 ") + U.esc(e.assignee ? e.assignee.login : ''); break;
      case 'referenced': ico = 'cross-reference'; text = window.I18n.t("引用了该议题"); break;
      case 'cross-referenced': ico = 'cross-reference'; text = window.I18n.t("被引用"); break;
      case 'renamed': ico = 'pencil'; text = window.I18n.t("修改标题：") + U.esc(e.rename.from) + ' → ' + U.esc(e.rename.to); break;
      case 'review_requested': ico = 'eye'; text = window.I18n.t("请求 ") + U.esc(e.requested_reviewer ? e.requested_reviewer.login : '') + window.I18n.t(" 评审"); break;
      case 'reviewed':
        // timeline 里的是小写状态；具体意见在上方「评审」区展示，这里只记一笔动作
        if (e.state === 'approved') { ico = 'check-circle-fill'; text = window.I18n.t('批准了这些改动'); }
        else if (e.state === 'changes_requested') { ico = 'x-circle-fill'; text = window.I18n.t('请求修改'); }
        else { ico = 'comment'; text = window.I18n.t('发表了评审意见'); }
        break;
      case 'head_ref_force_pushed': ico = 'git-commit'; text = window.I18n.t("强制推送了分支"); break;
      case 'milestoned': ico = 'milestone'; text = window.I18n.t("加入了里程碑 ") + U.esc(e.milestone.title); break;
      case 'demilestoned': ico = 'milestone'; text = window.I18n.t('移出里程碑 ') + U.esc((e.milestone && e.milestone.title) || ''); break;
      case 'locked': ico = 'lock'; text = window.I18n.t('锁定了会话') + (e.lock_reason ? ' · ' + U.esc(e.lock_reason) : ''); break;
      case 'unlocked': ico = 'unlock'; text = window.I18n.t('解锁了会话'); break;
      case 'pinned': ico = 'pin'; text = window.I18n.t('置顶了议题'); break;
      case 'unpinned': ico = 'pin'; text = window.I18n.t('取消置顶'); break;
      case 'subscribed': ico = 'bell'; text = window.I18n.t('订阅了议题'); break;
      case 'unsubscribed': ico = 'bell-slash'; text = window.I18n.t('取消订阅'); break;
      case 'marked_as_duplicate': ico = 'copy'; text = window.I18n.t('标记为重复'); break;
      case 'unmarked_as_duplicate': ico = 'copy'; text = window.I18n.t('取消重复标记'); break;
      case 'converted_note_to_issue': ico = 'issue-opened'; text = window.I18n.t('把项目笔记转成议题'); break;
      case 'connected': ico = 'git-branch'; text = window.I18n.t('关联了拉取请求'); break;
      case 'disconnected': ico = 'git-branch'; text = window.I18n.t('取消关联'); break;
      case 'mentioned': ico = 'mention'; text = window.I18n.t('被提及'); break;
      case 'committed': ico = 'git-commit'; text = window.I18n.t('引用了提交'); break;
      case 'convert_to_draft': ico = 'git-pull-request-draft'; text = window.I18n.t('转为草稿'); break;
      case 'ready_for_review': ico = 'eye'; text = window.I18n.t('标记为可评审'); break;
      case 'review_requested_removed': ico = 'eye'; text = window.I18n.t('取消了评审请求'); break;
      default: text = U.esc(e.event);
    }
    return '<div class="event"><div class="event-ico">' + window.icon(ico, 16) + '</div>' +
      '<div class="event-body"><div><b>' + U.esc(actor || '') + '</b> <span class="what">' + text + '</span></div>' +
      '<div class="when">' + U.timeAgo(e.created_at) + '</div></div></div>';
  }

  /**
   * 把文本插到光标处（没有焦点就追加到末尾）。
   * 插图/插视频后光标要落到插入内容之后，方便接着往下写。
   */
  function insertAtCursor(ta, text) {
    var s = ta.selectionStart, e = ta.selectionEnd;
    if (s == null || s < 0) s = e = ta.value.length;
    ta.value = ta.value.substring(0, s) + text + ta.value.substring(e);
    var pos = s + text.length;
    ta.focus();
    try { ta.setSelectionRange(pos, pos); } catch (err) {
    try{window.__diagJs&&window.__diagJs("page-detail.js",err)}catch(__diagIgnored){} }
  }

  /* ---- 评论输入 ---- */
  function commentBox(full, n, quote) {
    if (!window.Session.isLogin) return UI.toast(window.I18n.t('请先登录'));
    var root = document.getElementById('sheet-root');
    var text = quote ? quote.split('\n').map(function (l) { return '> ' + l; }).join('\n') + '\n\n' : '';
    UI.sheet({
      title: window.I18n.t("发表评论"),
      body: '<div class="rowflex" style="gap:4px;margin-bottom:8px">' + ['bold', 'italic', 'quote', 'code', 'link', 'list-unordered'].map(function (i) {
        var t = i === 'link' ? ' title="' + window.I18n.t("上传附件") + '"' : '';
        return '<button class="btn sm" data-md="' + i + '"' + t + '>' + window.icon(i, 14) + '</button>';
      }).join('') +
        '<button class="btn sm" data-md="attach" title="' + window.I18n.t("插入图片或视频") + '">' + window.icon('image', 14) + '</button>' +
        '<button class="btn sm" data-md="mention" title="' + window.I18n.t("@ 提及协作者") + '">@</button>' +
        '<button class="btn sm" data-md="preview" style="margin-left:auto">预览</button></div>' +
        '<textarea class="textarea" id="cb" style="min-height:160px" placeholder="' + window.I18n.t("支持 Markdown，可使用 @ 提及他人") + '">' + U.esc(text) + '</textarea>' +
        '<div id="prev" class="card" hidden style="padding:12px;margin-top:10px"></div>',
      foot: '<button class="btn" data-no>取消</button><button class="btn primary" data-yes>提交评论</button>',
      onMount: function () {
        var ta = root.querySelector('#cb');
        setTimeout(function () { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 150);

        /* 统一走 upload-attach.js 的共用方法：选文件 → 上传 → 插入光标处。
         * accept 决定文件选择器放什么：图片/视频按钮给 image 与 video，
         * 链条（附件）按钮放行全部类型 —— 图片渲染成 img、视频裸链渲染播放器、
         * 其他文件（zip/log/txt/pdf…）生成可点击的下载链接。 */
        function doUpload(b, accept, hint) {
          window.Attach.pickInsert(b, ta,
            { repoFull: full, accept: accept, hint: hint });
        }

        UI.$$('[data-md]', root).forEach(function (b) {
          b.onclick = function () {
            var k = b.getAttribute('data-md');
            if (k === 'mention') {
              try { window.IssueExtras.mention(ta, full); } catch (e) {
    try{window.__diagJs&&window.__diagJs("page-detail.js",e)}catch(__diagIgnored){} }
              return;
            }
            if (k === 'attach') {
              // 图片按钮：选图片/视频 → 传上去 → 把 Markdown 链接贴到光标处
              doUpload(b, 'image/*,video/*', window.I18n.t("请选择图片或视频"));
              return;
            }
            if (k === 'link') {
              // 链条按钮：上传任意附件（不再是插入空的 [](链接) 语法）
              doUpload(b, '*/*', window.I18n.t("请选择要上传的文件"));
              return;
            }
            if (k === 'preview') {
              var pv = root.querySelector('#prev');
              /* 评论预览保持原来的渲染参数（不带 preview:true），只补上
                 「展开时删字/清空，卡片跟着变」这一层同步 */
              if (window.LivePreview) window.LivePreview.toggle(pv, ta, full);
              else {
                pv.hidden = !pv.hidden;
                if (!pv.hidden) window.MD.mount(pv, ta.value || window.I18n.t("（无内容）"), { repo: full });
              }
              return;
            }
            window.wrapSelection(ta, k);
          };
        });
        root.querySelector('[data-yes]').onclick = function () {
          var v = ta.value.trim();
          if (!v) return UI.toast(window.I18n.t('请输入内容'));
          UI.loading(true);
          window.API.post('/repos/' + full + '/issues/' + n + '/comments', { body: v }).then(function () {
            UI.loading(false); UI.closeSheet(); UI.toast(window.I18n.t("评论已发布")); window.Router.reload();
          }).catch(function (e) { UI.loading(false); UI.toast(window.I18n.t('发布失败：') + e.message); });
        };
        root.querySelector('[data-no]').onclick = function () { UI.closeSheet(); };
      }
    });
  }
  window.commentBox = commentBox;

  /* ---- PR 各 Tab ---- */
  function renderPRTab(tab, full, n, it, box) {
    if (tab === 'conversation') return renderConversation(full, n, it, box);
    if (tab === 'files') {
      box.innerHTML = '<div id="fl">' + UI.skeleton(4) + '</div>';
      return window.API.get('/repos/' + full + '/pulls/' + n + '/files', { per_page: 100 }).then(function (r) {
        var files = r.data || [];
        var b = UI.$('#fl', box); if (!b) return;
        var reviewable = window.Session.isLogin && !!it.head && !!it.head.sha;
        var pc = pendingCount(full, n);
        b.innerHTML =
          (reviewable ? '<div class="fnote">' + window.icon('comment', 12) +
            window.I18n.t("点任意一行可写行内评论") + (pc ? window.I18n.t("，已攒 <b>") + pc + window.I18n.t("</b> 条") : '') +
            (pc ? '　<button class="btn sm" id="sub-rv">去提交评审</button>' : '') + '</div>' : '') +
          (files.length ? files.map(function (f) { return diffFile(f, { reviewable: reviewable }); }).join('')
            : UI.empty('file-diff', window.I18n.t("没有文件改动"), ''));
        if (!reviewable) return;
        UI.$$('.diff-body [data-cl]', b).forEach(function (row) {
          row.onclick = function () { inlineComment(full, n, row); };
        });
        var sb = UI.$('#sub-rv', b);
        if (sb) sb.onclick = function () { reviewPR(full, n, it); };
      }).catch(function (e) { UI.$('#fl', box).innerHTML = UI.errorBox(e); });
    }
    if (tab === 'commits') {
      box.innerHTML = '<div id="cl">' + UI.skeleton(4) + '</div>';
      return window.API.get('/repos/' + full + '/pulls/' + n + '/commits', { per_page: 100 }).then(function (r) {
        var cs = r.data || [];
        var b = UI.$('#cl', box); if (!b) return;
        b.innerHTML = cs.length ? '<div class="list">' + cs.map(function (c) {
          return '<button class="list-row" data-go="/' + U.esc(full) + '/commit/' + c.sha + '">' +
            (c.author && c.author.avatar_url ? UI.avatar(c.author.login, c.author.avatar_url, 24) : '') +
            '<span class="row-main"><span class="row-title">' + U.esc((c.commit.message || '').split('\n')[0]) + '</span>' +
            '<span class="row-desc">' + U.esc(c.commit.author.name) + ' · ' + U.timeAgo(c.commit.author.date) + '</span></span>' +
            '<span class="row-side mono tiny">' + U.esc(c.sha.substring(0, 7)) + '</span></button>';
        }).join('') + '</div>' : UI.empty('git-commit', window.I18n.t('暂无提交'), '');
        window.bindRepoCards(b);
      }).catch(function (e) { UI.$('#cl', box).innerHTML = UI.errorBox(e); });
    }
    if (tab === 'checks') {
      box.innerHTML = '<div id="ck">' + UI.skeleton(3) + '</div>';
      return window.API.get('/repos/' + full + '/pulls/' + n).then(function (r) {
        /* head 在极少数情况下会缺（PR 来自已删除的 fork），
         * 以前直接 r.data.head.sha 会把整个 checks 页带崩。 */
        var head = r.data && r.data.head;
        var sha = head && head.sha;
        if (!sha) throw new Error(window.I18n.t("取不到这次提交的校验值，可能分支已被删除"));
        return Promise.all([
          window.API.get('/repos/' + full + '/commits/' + sha + '/check-runs', { per_page: 100 }).catch(function () { return { data: { check_runs: [] } }; }),
          window.API.get('/repos/' + full + '/commits/' + sha + '/status', {}).catch(function () { return { data: { statuses: [] } }; })
        ]).then(function (rs) {
          var runs = (rs[0].data && rs[0].data.check_runs) || [];
          var sts = (rs[1].data && rs[1].data.statuses) || [];
          var b = UI.$('#ck', box); if (!b) return;
          var html = '';
          if (sts.length) {
            html += '<div class="section-title">' + window.icon('check-circle-fill', 14) + ' 状态</div><div class="list">' +
              sts.map(function (s) {
                var ok = s.state === 'success';
                return '<div class="list-row static"><span style="color:' + (ok ? 'var(--success)' : s.state === 'pending' ? 'var(--attention)' : 'var(--danger)') + '">' +
                  window.icon(ok ? 'check-circle-fill' : s.state === 'pending' ? 'dot-fill' : 'x-circle-fill', 16) + '</span>' +
                  '<span class="row-main"><span class="row-title tiny">' + U.esc(s.context) + '</span>' +
                  '<span class="row-desc">' + U.esc(s.description || s.state) + '</span></span></div>';
              }).join('') + '</div>';
          }
          html += runs.length ? '<div class="section-title">' + window.icon('workflow', 14) + ' 检查（' + runs.length + '）</div><div class="list">' +
            runs.map(function (r2) {
              var c = r2.conclusion || r2.status;
              var ok = c === 'success';
              return '<div class="list-row static"><span style="color:' + (ok ? 'var(--success)' : c === 'failure' ? 'var(--danger)' : 'var(--attention)') + '">' +
                window.icon(ok ? 'check-circle-fill' : c === 'failure' ? 'x-circle-fill' : 'dot-fill', 16) + '</span>' +
                '<span class="row-main"><span class="row-title tiny">' + U.esc(r2.name) + '</span>' +
                '<span class="row-desc">' + U.esc((r2.output && r2.output.title) || c) + '</span></span>' +
                (r2.html_url ? '<button class="btn sm" data-web="' + U.esc(r2.html_url || '') + '">查看</button>' : '') + '</div>';
            }).join('') + '</div>' : (html ? '' : UI.empty('check', window.I18n.t("没有检查记录"), window.I18n.t("该提交未触发任何 CI 检查")));
          b.innerHTML = html;
          UI.$$('[data-web]', b).forEach(function (x) {
            x.onclick = function () { NativeBridge.openExternal ? NativeBridge.openExternal(x.getAttribute('data-web')) : window.open(x.getAttribute('data-web'), '_blank'); };
          });
        });
      }).catch(function (e) { UI.$('#ck', box).innerHTML = UI.errorBox(e); });
    }
  }

  /**
   * 渲染单个文件的 diff。
   *
   * opts.reviewable = true 时给每一行标上「属于哪一侧、第几行」（data-p / data-l / data-s），
   * 供「点一行写评审意见」用。行号从 hunk 头 @@ -a,b +c,d @@ 推算：
   *   - 新增行和上下文行算新文件（RIGHT），删除行算旧文件（LEFT）
   *   - 上下文行两侧行号都要 +1，新增只加右侧，删除只加左侧
   * 算错行号评论就会挂到别的行上，所以这里宁可多写几行也不能想当然。
   */
  function diffFile(f, opts) {
    opts = opts || {};
    var reviewable = !!opts.reviewable;
    var patch = f.patch || '';
    var oldNo = 0, newNo = 0;
    var lines = patch.split('\n').map(function (l) {
      var cls = '', side = '', no = 0;
      if (/^@@/.test(l)) {
        var m = l.match(/^@@\s*-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s*@@/);
        if (m) { oldNo = +m[1]; newNo = +m[2]; }
        cls = 'hunk';
      } else if (/^\+/.test(l)) {
        cls = 'add'; side = 'RIGHT'; no = newNo++;
      } else if (/^-/.test(l)) {
        cls = 'del'; side = 'LEFT'; no = oldNo++;
      } else {
        side = 'RIGHT'; no = newNo++; oldNo++;
      }
      if (!reviewable || !no) return '<div class="' + cls + '">' + U.esc(l) + '</div>';
      // data-t 存该行原文，写评论时贴进去当引用，省得用户手动敲
      return '<div class="' + cls + '" data-cl="1" data-p="' + U.esc(f.filename) + '" data-l="' + no +
        '" data-s="' + side + '" data-t="' + U.esc(l.substring(0, 300)) + '">' + U.esc(l) + '</div>';
    }).join('');
    var ico = f.status === 'added' ? 'file-diff' : f.status === 'removed' ? 'trash' : f.status === 'renamed' ? 'pencil' : 'file-diff';
    var mine = reviewable ? pendingHere(f.filename).length : 0;
    return '<div class="diff-file" data-f="' + U.esc(f.filename) + '"><div class="diff-file-head">' + window.icon(ico, 14) +
      '<span class="mono" style="flex:1">' + U.esc(f.filename) + '</span>' +
      (mine ? '<span class="chip">' + window.icon('comment', 11) + mine + '</span>' : '') +
      '<span class="diff-stat"><span class="diff-add">+' + f.additions + '</span> <span class="diff-del">-' + f.deletions + '</span></span></div>' +
      (lines ? '<div class="diff-body">' + lines + '</div>' : '<div class="muted tiny" style="padding:10px">二进制文件或内容过大</div>') + '</div>';
  }

  /* =================== 评审：待提交的行内评论 ===================
   * 行内评论不能单独发出去 —— GitHub 要求它们挂在一次「评审」里提交。
   * 所以先在前端攒着，等用户在评审面板里点提交时一起带上。
   * 换了 PR（或退出登录）就清空，免得上个仓库的评论串到这个仓库。
   */
  var pending = { key: '', list: [] };
  function pendingKey(full, n) { return full + '#' + n; }
  function ensurePending(full, n) {
    var k = pendingKey(full, n);
    if (pending.key !== k) { pending.key = k; pending.list = []; }
    return pending.list;
  }
  function pendingHere(path) {
    return pending.list.filter(function (c) { return c.path === path; });
  }
  function pendingCount(full, n) { return ensurePending(full, n).length; }
  window.__pendingReviewCount = function (full, n) { return pendingCount(full, n); };

  /** 点某一行 → 写一条行内评论 */
  function inlineComment(full, n, row) {
    if (!window.Session.isLogin) return UI.toast(window.I18n.t('请先登录'));
    var path = row.getAttribute('data-p'), line = +row.getAttribute('data-l'), side = row.getAttribute('data-s');
    var text = row.getAttribute('data-t') || '';
    var list = ensurePending(full, n);
    var idx = -1;
    list.forEach(function (c, i) { if (c.path === path && c.line === line && c.side === side) idx = i; });
    var old = idx >= 0 ? list[idx].body : '';
    var root = document.getElementById('sheet-root');
    UI.sheet({
      title: window.I18n.t("评论 ") + path + window.I18n.t(" 第 ") + line + window.I18n.t(' 行'),
      body: '<div class="mono tiny" style="padding:6px 8px;background:var(--diff-hunk-bg);border-radius:6px;white-space:pre-wrap;word-break:break-all">' +
        U.esc(text) + '</div>' +
        '<div class="field"><textarea class="textarea" id="ic" style="min-height:110px" placeholder="' + window.I18n.t("写下你的意见") + '">' + U.esc(old) + '</textarea></div>' +
        '<div class="muted tiny">提交后会随本次评审一起发出（现在还不会发给对方）。</div>' +
        (idx >= 0 ? '<button class="btn danger" id="icdel" style="margin-top:8px">删除这条评论</button>' : ''),
      foot: '<button class="btn" data-no>取消</button><button class="btn primary" data-yes>加入评审</button>',
      onMount: function () {
        var ta = root.querySelector('#ic');
        setTimeout(function () { ta.focus(); }, 150);
        if (root.querySelector('#icdel')) root.querySelector('#icdel').onclick = function () {
          list.splice(idx, 1); UI.closeSheet(); UI.toast(window.I18n.t('已删除')); window.Router.reload();
        };
        root.querySelector('[data-yes]').onclick = function () {
          var v = ta.value.trim();
          if (!v) return UI.toast(window.I18n.t('请输入内容'));
          var item = { path: path, line: line, side: side, body: v };
          if (idx >= 0) list[idx] = item; else list.push(item);
          UI.closeSheet();
          UI.toast(window.I18n.t("已加入评审，共 ") + list.length + window.I18n.t(' 条'));
          window.Router.reload();
        };
        root.querySelector('[data-no]').onclick = function () { UI.closeSheet(); };
      }
    });
  }

  /** 列出已有评审（谁批准了、谁要求改） */
  function reviewSummary(full, n) {
    return window.API.get('/repos/' + full + '/pulls/' + n + '/reviews', { per_page: 100 })
      .then(function (r) {
        var rs = (r.data || []).filter(function (v) { return v.state !== 'COMMENTED' || v.body; });
        if (!rs.length) return '';
        // 同一个人多次评审只留最后一次（GitHub 也是这么展示的）
        var last = Object.create(null);
        rs.forEach(function (v) { if (v.user) last[v.user.login] = v; });
        var arr = [];
        for (var k in last) arr.push(last[k]);
        arr.sort(function (a, b) { return Date.parse(a.submitted_at || 0) - Date.parse(b.submitted_at || 0); });
        return '<div class="card"><div class="section-title">' + window.icon('eye', 14) + ' 评审</div><div class="list">' +
          arr.map(function (v) {
            var st = v.state;
            var ico = st === 'APPROVED' ? 'check-circle-fill' : st === 'CHANGES_REQUESTED' ? 'x-circle-fill' : 'comment';
            var col = st === 'APPROVED' ? 'var(--success)' : st === 'CHANGES_REQUESTED' ? 'var(--danger)' : 'var(--fg-muted)';
            var txt = st === 'APPROVED' ? window.I18n.t('批准了这些改动') : st === 'CHANGES_REQUESTED' ? window.I18n.t('请求修改') : window.I18n.t('发表了评审意见');
            return '<div class="list-row static">' +
              (v.user ? UI.avatar(v.user.login, v.user.avatar_url, 24, false, true) : '') +
              '<span class="row-main"><span class="row-title tiny"><span style="color:' + col + '">' + window.icon(ico, 13) + '</span> ' +
              U.esc((v.user && v.user.login) || 'ghost') + ' ' + txt + '</span>' +
              (v.body ? '<span class="row-desc">' + U.esc(String(v.body).substring(0, 120)) + '</span>' : '') + '</span>' +
              '<span class="row-side muted tiny">' + U.timeAgo(v.submitted_at) + '</span></div>';
          }).join('') + '</div></div>';
      }).catch(function () { return ''; });
  }

  /** 评审面板：批准 / 请求修改 / 仅评论（可带行内评论一起提交） */
  function reviewPR(full, n, it) {
    if (!window.Session.isLogin) return UI.toast(window.I18n.t('请先登录'));
    var root = document.getElementById('sheet-root');
    var list = ensurePending(full, n);
    var ev = 'COMMENT';
    var body = '<div class="field"><label>评审结论</label>' +
      UI.seg('rseg', [
        { key: 'COMMENT', label: window.I18n.t("仅评论") },
        { key: 'APPROVE', label: window.I18n.t("批准") },
        { key: 'REQUEST_CHANGES', label: window.I18n.t('请求修改') }
      ], 'COMMENT') +
      '</div><div class="field"><label>总体说明</label><textarea class="textarea" id="rb" style="min-height:110px" placeholder="' + window.I18n.t("可选。仅评论时建议填写具体意见") + '"></textarea></div>' +
      (list.length ? '<div class="card"><div class="section-title">' + window.icon('comment', 14) + ' 随本次评审提交的 ' + list.length + ' 条行内评论</div>' +
        '<div class="list">' + list.map(function (c, i) {
          return '<div class="list-row static"><span class="row-main"><span class="row-title mono tiny">' +
            U.esc(c.path) + ':' + c.line + ' (' + (c.side === 'LEFT' ? window.I18n.t("旧") : window.I18n.t("新")) + ')</span>' +
            '<span class="row-desc">' + U.esc(String(c.body).substring(0, 100)) + '</span></span>' +
            '<button class="btn sm" data-rm="' + i + '">移除</button></div>';
        }).join('') + '</div></div>' : '<div class="muted tiny">没有行内评论。可在「文件改动」里点任意一行添加。</div>') +
      '<div class="muted tiny" style="margin-top:8px">' +
      (ev === 'COMMENT' ? window.I18n.t("仅评论不会改变该 PR 的评审状态。") : '') + '</div>';
    UI.sheet({
      title: window.I18n.t("评审拉取请求"), body: body,
      foot: '<button class="btn" data-no>取消</button><button class="btn primary" data-yes>提交评审</button>',
      onMount: function () {
        UI.$$('#rseg button', root).forEach(function (b) {
          b.onclick = function () {
            ev = b.getAttribute('data-v');
            UI.$$('#rseg button', root).forEach(function (x) { x.classList.remove('active'); });
            b.classList.add('active');
          };
        });
        UI.$$('[data-rm]', root).forEach(function (b) {
          b.onclick = function () {
            list.splice(+b.getAttribute('data-rm'), 1);
            UI.closeSheet();
            UI.toast(window.I18n.t("已移除，剩 ") + list.length + window.I18n.t(' 条'));
            reviewPR(full, n, it);   // 重开面板刷新列表
          };
        });
        root.querySelector('[data-yes]').onclick = function () {
          var txt = root.querySelector('#rb').value.trim();
          if (ev === 'COMMENT' && !txt && !list.length) return UI.toast(window.I18n.t("写点什么再提交，或先去文件改动里加行内评论"));
          UI.loading(true);
          // commit_id 必填：把意见钉在某个提交上，之后强制推送也不会错位
          var payload = { body: txt || '', event: ev };
          if (it.head && it.head.sha) payload.commit_id = it.head.sha;
          if (list.length) payload.comments = list.map(function (c) {
            return { path: c.path, line: c.line, side: c.side, body: c.body };
          });
          window.API.post('/repos/' + full + '/pulls/' + n + '/reviews', payload).then(function () {
            pending.list = [];
            UI.loading(false); UI.closeSheet();
            UI.toast(ev === 'APPROVE' ? window.I18n.t("已批准") : ev === 'REQUEST_CHANGES' ? window.I18n.t("已请求修改") : window.I18n.t("评审已提交"));
            window.Router.reload();
          }).catch(function (e) {
            UI.loading(false);
            // 行内评论最常见的坑：行号不在本次 diff 范围内
            if (list.length && /line|position|diff/i.test(e.message || '')) {
              UI.toast(window.I18n.t("行内评论提交失败（") + e.message + window.I18n.t("），可能该行已变更：请删掉后重新添加"));
            } else UI.toast(window.I18n.t('提交失败：') + e.message);
          });
        };
        root.querySelector('[data-no]').onclick = function () { UI.closeSheet(); };
      }
    });
  }
  window.reviewPR = reviewPR;

  /* =================== 提交详情 =================== */
  P.commit = {
    title: function (ctx) { return window.I18n.t('提交 ') + String(ctx.sha).substring(0, 7); },
    render: function (ctx, host) {
      var full = ctx.owner + '/' + ctx.repo;
      host.innerHTML = '<div class="card flat" style="border:0">' + UI.skeleton(4) + '</div>';
      // 渲染纪元：响应比返回键慢时页面已换人，整份丢弃（见 Router.render 注释）
      var epoch = window.Router.viewEpoch;
      return window.API.get('/repos/' + full + '/commits/' + ctx.sha).then(function (r) {
        if (epoch !== window.Router.viewEpoch) return;
        var c = r.data;
        host.innerHTML =
          '<div class="detail-head">' +
          '<div class="detail-title" style="font-size:17px">' + U.esc((c.commit.message || '').split('\n')[0]) + '</div>' +
          '<div class="detail-sub">' +
          (c.author && c.author.avatar_url ? UI.avatar(c.author.login, c.author.avatar_url, 20, false, true) : '') +
          '<span><b>' + U.esc((c.author && c.author.login) || c.commit.author.name) + window.I18n.t("</b> 提交于 ") + U.timeAgo(c.commit.author.date) + '</span>' +
          '<span class="mono">' + U.esc(c.sha) + '</span></div>' +
          '<div class="row-meta">' +
          '<span>' + window.icon('file-diff', 13) + (c.files ? c.files.length : 0) + window.I18n.t(" 个文件</span>") +
          '<span class="diff-add">+' + (c.stats ? c.stats.additions : 0) + '</span>' +
          '<span class="diff-del">-' + (c.stats ? c.stats.deletions : 0) + '</span>' +
          '<span>' + window.icon('git-commit', 13) + (c.parents ? c.parents.length : 0) + window.I18n.t(" 个父提交</span>") +
          '</div></div>' +
          ((c.commit.message || '').split('\n').length > 1 ? '<div class="card" style="margin:12px"><div class="md" style="padding:12px">' +
            U.esc((c.commit.message || '').split('\n').slice(1).join('\n').trim()) + '</div></div>' : '') +
          '<div id="cbody"></div>';
        var b = UI.$('#cbody', host);
        if (c.files && c.files.length) {
          b.innerHTML = '<div class="section-title">变更文件</div>' + c.files.map(diffFile).join('');
        } else b.innerHTML = UI.empty('file', window.I18n.t("没有文件变更"), '');
        window.App.setActions([{
          icon: 'kebab-horizontal', onClick: function () {
            UI.menu(window.I18n.t('操作'), [
              { icon: 'copy', label: window.I18n.t("复制 SHA"), key: 'sha' },
              { icon: 'link-external', label: window.I18n.t('在浏览器打开'), key: 'web' },
              { icon: 'git-commit', label: window.I18n.t("浏览此版本的文件"), key: 'tree' }
            ]).then(function (k) {
              if (k === 'sha') UI.copy(c.sha, window.I18n.t('已复制'));
              if (k === 'web') NativeBridge.openExternal ? NativeBridge.openExternal(c.html_url) : window.open(c.html_url, '_blank');
              if (k === 'tree') window.Router.go('/' + full + '/tree/' + c.sha);
            });
          }
        }]);
      }).catch(function (e) {
        if (epoch !== window.Router.viewEpoch) return;
        host.innerHTML = UI.errorBox(e);
      });
    }
  };

  /* =================== 发布详情 =================== */
  /* =================== 说明正文里的指纹表格 =================== */
  /*
   * 指纹由**发布者写在 Release 说明里**（用 Markdown 表格），App 原样渲染，
   * 不再自己从说明里抠哈希、再额外插一张「校验信息」卡片。
   *
   * 为什么去掉自动提取 ——
   *   那张卡片是 App 猜出来的：靠长度和附近关键词判断这是证书还是 commit，
   *   说明里没写的东西它编不出来，写的方式一变就可能标错。
   *   而指纹是给人拿去比对官方公布值的，容不得「猜」。
   *   说明里本来就有表格时，卡片反而成了第二份、且可能不一致的副本。
   *
   * 现在只做一件事：让说明正文里的 Markdown 表格在窄屏上也能看全 ——
   *   长哈希要能整段选中复制，不能被压成省略号（见 app.css 里 .md table 那段）。
   */

  /* ------------------------------------------------------------
   * 指纹表格渲染：「关于」页用这一套。
   *
   * 为什么还留着 ——
   *   「关于」页没有「说明正文」可渲染，它读的是包里烙的常量
   *   （api.js 的 SRC_SHA256 + 原生层读的安装包签名），
   *   这两条不来自任何 Markdown，只能自己画。
   *
   * 为什么用表格 ——
   *   指纹是「名称 / 值 / 操作」三元组，天生是表格。之前是每行
   *   一块 div，标签和值上下挤在一起、行与行之间对不齐；
   *   表格三列对齐后一眼能扫完，也与说明正文里的表格同形。
   * ------------------------------------------------------------ */
  window.Fingerprints = {

    /**
     * "源码指纹（源码快照 SHA-256）" → { name:'源码指纹', algo:'源码快照 SHA-256' }
     * 表格里名称列要短，算法那半截挪到名称下方的小字，整表才不挤。
     */
    splitKind: function (kind) {
      var m = /^(.+?)[（(](.+?)[)）]\s*$/.exec(String(kind || ''));
      if (m) return { name: m[1], algo: m[2] };
      return { name: String(kind || ''), algo: '' };
    },

    /** @param items [{kind, val}] @param note 表下方那句提示（可空） */
    cardHtml: function (items, note) {
      var self = this;
      return '<div class="fp-head">' + window.icon('shield', 14) + '<span>校验信息</span></div>' +
        '<div class="fp-scroll"><table class="fp-table">' +
        '<thead><tr><th>项目</th><th>指纹（完整值）</th><th class="fp-act-h"></th></tr></thead>' +
        '<tbody>' +
        items.map(function (it) {
          var k = self.splitKind(it.kind);
          return '<tr>' +
            '<td class="fp-kind"><span class="fp-name">' + U.esc(k.name) + '</span>' +
              (k.algo ? '<span class="fp-algo">' + U.esc(k.algo) + '</span>' : '') + '</td>' +
            '<td class="fp-val"><code>' + U.esc(it.val) + '</code></td>' +
            '<td class="fp-act">' +
              '<button class="fp-copy" data-fp="' + U.esc(it.val) + '" ' +
              'title="' + window.I18n.t("复制这枚指纹") + '" aria-label="复制' + U.esc(k.name) + '">' +
              window.icon('copy', 14) + '</button>' +
            '</td>' +
            '</tr>';
        }).join('') +
        '</tbody></table></div>' +
        (note ? '<div class="fp-hint">' + note + '</div>' : '');
    },

    /** 给容器内的复制按钮挂事件 */
    bind: function (root) {
      if (!root) return;
      UI.$$('.fp-copy', root).forEach(function (b) {
        b.onclick = function (e) {
          if (e && e.stopPropagation) e.stopPropagation();
          UI.copy(b.getAttribute('data-fp'), window.I18n.t('指纹已复制'));
        };
      });
    }
  };

  P.release = {
    title: window.I18n.t("发布详情"),
    render: function (ctx, host) {
      var full = ctx.owner + '/' + ctx.repo;
      /* tag 可能来自 ?tag=（解析 GitHub 链接那条路走这个），也可能来自路径第 4 段。
         两种都认，前者优先 —— 只有 ?tag= 能承载带斜杠的标签名。 */
      var tag = (ctx.query && ctx.query.tag) ? ctx.query.tag : ctx.tag;
      host.innerHTML = '<div class="card flat" style="border:0">' + UI.skeleton(4) + '</div>';
      // 渲染纪元：响应比返回键慢时页面已换人，整份丢弃（见 Router.render 注释）
      var epoch = window.Router.viewEpoch;
      /* latest 是「最新版」的意思，不是某个名叫 latest 的标签 ——
         /releases/tag/latest 查下去只有 404，得换成另一条端点。 */
      var req = tag === 'latest'
        ? window.API.get('/repos/' + full + '/releases/latest')
        : window.API.get('/repos/' + full + '/releases/tags/' + encodeURIComponent(tag));
      return req.then(function (r) {
        if (epoch !== window.Router.viewEpoch) return;
        var rel = r.data;
        host.innerHTML =
          '<div class="detail-head">' +
          '<div class="detail-title">' + U.esc(rel.name || rel.tag_name) + '</div>' +
          '<div class="detail-sub">' +
          (rel.author ? UI.avatar(rel.author.login, rel.author.avatar_url, 20, false, true) + '<span>' + U.esc(rel.author.login) + '</span>' : '') +
          window.I18n.t("<span>发布于 ") + U.date(rel.published_at) + '</span>' +
          '<span class="chip mono">' + window.icon('tag', 12) + U.esc(rel.tag_name) + '</span>' +
          (rel.prerelease ? '<span class="chip">预览版</span>' : '') + '</div></div>' +
          '<div class="card"><div class="md" style="padding:14px" id="rbody"></div></div>' +
          (rel.assets && rel.assets.length ? '<div class="section-title">' + window.icon('package', 14) + ' 附件（' + rel.assets.length + '）</div><div class="list">' +
            rel.assets.map(function (a) {
              /* data-repo：来源钉死在这一行上，点它就只会绑这个仓库 */
              return '<button class="list-row" data-dl="' + U.esc(a.browser_download_url) + '" data-n="' + U.esc(a.name) + '" data-repo="' + U.esc(full) + '">' +
                window.icon('package', 16) +
                '<span class="row-main"><span class="row-title mono tiny">' + U.esc(a.name) + '</span>' +
                '<span class="row-desc">' + U.bytes(a.size) + ' · 下载 ' + U.num(a.download_count) + ' 次</span></span></button>';
            }).join('') + '</div>' : '');
        window.MD.mount(UI.$('#rbody', host), rel.body || '', { repo: full });
        if (window.UI) UI.noticeRefresh(UI.$('#rbody', host));
        /* 指纹由发布者写进说明正文（Markdown 表格），这里原样渲染即可 ——
           不再额外插一张 App 猜出来的「校验信息」卡片。 */
        UI.$$('[data-dl]', host).forEach(function (b) {
          b.onclick = function () {
            var url = b.getAttribute('data-dl'), name = b.getAttribute('data-n');
            /* APK 附件：装，并把来源记下来自动进应用库。
               来源从这一行自己带的 data-repo 读 —— 不是全局变量，
               所以不存在「看完 A 仓库再下 B 的软件却绑成 A」这种串味。
               其它类型（zip / tar.gz / 校验文件）照旧只下载。 */
            if (/\.apk$/i.test(name || '')) {
              if (installTracked(url, name, rel.tag_name, name,
                    b.getAttribute('data-repo'))) {
                UI.toast(window.I18n.t('开始下载 ') + name + window.I18n.t("，装完自动加入应用库"));
                return;
              }
            }
            // 带认证头：私有仓库的资产、以及 API 返回的下载链接都需要 Authorization
            // Release 附件统一落 githup/release
            var ok = window.Native.download(url, name, window.Native.authHeaders(), 'release');
            if (ok) UI.toast(window.I18n.t('开始下载 ') + name);
          };
        });
        window.App.setActions([{
          icon: 'download', onClick: function () {
            if (!rel.tarball_url) return;
            // 源码包同样来自 Release → githup/release
            var ok = window.Native.download(rel.tarball_url, rel.tag_name + '.tar.gz',
                  window.Native.authHeaders(), 'release');
            if (!ok) window.open(rel.tarball_url, '_blank');
          }
        }]);
      }).catch(function (e) {
        if (epoch !== window.Router.viewEpoch) return;
        host.innerHTML = UI.errorBox(e);
      });
    }
  };

  /* =================== Actions 运行详情 =================== */
  P.run = {
    title: window.I18n.t("运行详情"),
    render: function (ctx, host) {
      var full = ctx.owner + '/' + ctx.repo;
      host.innerHTML = '<div class="card flat" style="border:0">' + UI.skeleton(4) + '</div>';
      // 渲染纪元：响应比返回键慢时页面已换人，整份丢弃（见 Router.render 注释）
      var epoch = window.Router.viewEpoch;
      Promise.all([
        window.API.get('/repos/' + full + '/actions/runs/' + ctx.id),
        window.API.get('/repos/' + full + '/actions/runs/' + ctx.id + '/jobs', { per_page: 100 }).catch(function () { return { data: { jobs: [] } }; }),
        // 构建产物（APK 等）——官网在这个区域提供下载
        // 失败时不静默变空数组，而是记一个标记：
        // 「没有产物」和「没查到」是两件事，用户看到的提示必须不一样，
        // 否则会在其实只是请求失败时，误以为这次运行没产出 APK。
        window.API.get('/repos/' + full + '/actions/runs/' + ctx.id + '/artifacts', { per_page: 100 })
          .catch(function (e) { return { data: { artifacts: [] }, __artFail: true }; })
      ]).then(function (rs) {
        if (epoch !== window.Router.viewEpoch) return;
        var run = rs[0].data, jobs = (rs[1].data && rs[1].data.jobs) || [];
        var artifacts = (rs[2].data && rs[2].data.artifacts) || [];
        var artFail = !!(rs[2] && rs[2].__artFail);
        var st = run.conclusion || run.status;
        var color = st === 'success' ? 'var(--success)' : st === 'failure' ? 'var(--danger)' : 'var(--attention)';
        host.innerHTML =
          '<div class="detail-head">' +
          '<div class="detail-title" style="font-size:17px">' + U.esc(run.display_title || run.name) + '</div>' +
          '<div class="detail-sub"><span style="color:' + color + '">' + window.icon(st === 'success' ? 'check-circle-fill' : st === 'failure' ? 'x-circle-fill' : 'play', 15) + '</span>' +
          '<span>' + U.esc(st) + '</span><span>' + U.esc(run.name) + '</span>' +
          '<span class="mono">' + U.esc((run.head_sha || '').substring(0, 7)) + '</span></div>' +
          '<div class="row-meta"><span>' + window.icon('git-branch', 13) + U.esc(run.head_branch) + '</span>' +
          '<span>' + window.icon('clock', 13) + U.timeAgo(run.created_at) + '</span>' +
          '<span>#' + run.run_number + '</span></div></div>' +
          '<div class="rowflex mt8" style="gap:6px">' +
          '<button class="btn sm primary" data-runlogs="1">' + window.icon('terminal', 13) + ' 查看完整日志</button>' +
          '<button class="btn sm" data-runweb="' + U.esc(run.html_url || '') + '">' + window.icon('link-external', 13) + ' 网页</button>' +
          '</div>' +
          (jobs.length ? '<div class="section-title">' + window.icon('workflow', 14) + ' 作业</div><div class="list">' +
            jobs.map(function (j) {
              var s = j.conclusion || j.status;
              var c = s === 'success' ? 'var(--success)' : s === 'failure' ? 'var(--danger)' : 'var(--attention)';
              return '<div class="list-row static" style="flex-direction:column;align-items:stretch">' +
                '<div class="rowflex"><span style="color:' + c + '">' + window.icon(s === 'success' ? 'check-circle-fill' : s === 'failure' ? 'x-circle-fill' : 'play', 15) + '</span>' +
                '<span class="grow" style="font-weight:600">' + U.esc(j.name) + '</span>' +
                '<span class="muted tiny">' + U.esc(dur(j.started_at, j.completed_at)) + '</span></div>' +
                ((j.steps || []).length ? '<div class="rs-steps" style="margin-top:8px">' +
                  '<div class="rs-cap">' + window.I18n.t('步骤') + ' (' + j.steps.length + ')' +
                  '<span class="muted tiny">' + window.I18n.t('点步骤展开日志') + '</span></div>' +
                  j.steps.map(function (s2, si) {
                  var sc = s2.conclusion || s2.status;
                  var cc = sc === 'success' ? 'var(--success)' : sc === 'failure' ? 'var(--danger)' : sc === 'skipped' ? 'var(--fg-subtle)' : 'var(--attention)';
                  var key = U.esc(j.id) + ':' + si;
                  return '<div class="rs-step" data-rsstep="' + key + '">' +
                    '<button class="lg2-gh rs-head" data-rsopen="' + key + '">' +
                      '<span class="lg2-caret">▸</span>' +
                      '<span style="color:' + cc + '">' + window.icon(sc === 'success' ? 'check' : sc === 'failure' ? 'x' : 'dot-fill', 13) + '</span>' +
                      '<span class="lg2-gname">' + U.esc(s2.name) + '</span>' +
                      '<span class="lg2-gtime">' + U.esc(dur(s2.started_at, s2.completed_at)) + '</span>' +
                      '<span class="lg2-gtime">' + U.esc(s2.number ? '#' + s2.number : '') + '</span>' +
                    '</button>' +
                    '<div class="rs-body lg2-lines" data-rsbody="' + key + '" style="display:none"></div>' +
                  '</div>';
                }).join('') + '</div>' : '') +
                '<div class="rowflex mt8" style="gap:6px">' +
                '<button class="btn sm" data-log="' + U.esc(j.id) + '">' + window.icon('terminal', 13) + ' 查看日志</button>' +
                '<button class="btn sm" data-rsall="' + U.esc(j.id) + '">' + window.icon('unfold', 13) + ' 展开步骤日志</button>' +
                (s === 'failure' || s === 'in_progress' ? '<button class="btn sm" data-rerun="' + j.id + '">重新运行</button>' : '') +
                '<button class="btn sm" data-web="' + U.esc(j.html_url || run.html_url) + '">' + window.icon('link-external', 13) + ' 网页</button>' +
                '</div>' +
                '<div class="rs-allbox" data-rsallbox="' + U.esc(j.id) + '" style="display:none"></div>' +
                '</div>';
            }).join('') + '</div>' : UI.empty('workflow', window.I18n.t("暂无作业"), '')) +

          /* ---- 构建产物（artifacts）：APK 就是从这里下载的 ---- */
          artifactsBlock(artifacts, artFail);
        bindArtifacts(host, full);
        UI.$$('[data-runlogs]', host).forEach(function (b) {
          b.onclick = function () {
            window.openRunLogs(full, 'run', ctx.id,
              run.display_title || run.name || window.I18n.t('运行日志'), run.html_url,
              { name: run.display_title || run.name,
                conclusion: run.conclusion || run.status,
                created_at: run.created_at, updated_at: run.updated_at,
                started_at: run.run_started_at || run.created_at,
                completed_at: run.updated_at, steps: (jobs[0] && jobs[0].steps) || null });
          };
        });
        UI.$$('[data-web]', host).forEach(function (b) {
          b.onclick = function () { var u = b.getAttribute('data-web'); NativeBridge.openExternal ? NativeBridge.openExternal(u) : window.open(u, '_blank'); };
        });
        UI.$$('[data-log]', host).forEach(function (b) {
          b.onclick = function () {
            var jid = b.getAttribute('data-log');
            var j = jobs.filter(function (x) { return String(x.id) === jid; })[0];
            window.openRunLogs(full, 'job', jid,
              (j && j.name) || (window.I18n.t("作业 ") + String(jid)),
              (j && j.html_url) || run.html_url, j || {});
          };
        });
        /* ================= 详情页步骤就地展开（AJ25） =================
         * 和官网一样：点某个步骤 → 就地展开它那段带行号的日志；
         * 「展开步骤日志」→ 整份 job 日志按 ##[group] 渲染成可再折叠的块，
         * 默认全部展开，等于用户要的「整体查看」。
         * 日志只取一次（按 job 缓存），多个步骤共用同一份。
         * ============================================================== */
        ensureLgStyle();
        var rsCache = Object.create(null);
        var rsDark = document.documentElement.getAttribute('data-theme') === 'dark';

        function rsLoad(jid, cb) {
          var c = rsCache[jid];
          if (c && c.groups) { cb(c.groups, null); return; }
          if (c && c.loading) { c.wait.push(cb); return; }
          c = rsCache[jid] = { loading: true, groups: null, err: '', wait: [cb] };
          var u = 'https://api.github.com/repos/' + full + '/actions/jobs/'
            + encodeURIComponent(jid) + '/logs';
          var fail = function (e) {
            c.err = (e && e.message) || '读取日志失败'; c.loading = false;
            c.wait.forEach(function (fn) { fn(null, c.err); }); c.wait = [];
          };
          try {
            window.Native.fetchRunLogs(u).then(function (d) {
              var gs = [];
              ((d && d.files) || []).forEach(function (f) {
                gs = gs.concat(lgParseGroups(f.text || ''));
              });
              if (!gs.length) { fail(new Error('日志是空的（可能已过期或被清理）')); return; }
              c.groups = gs; c.loading = false;
              c.wait.forEach(function (fn) { fn(gs, null); }); c.wait = [];
            }).catch(fail);
          } catch (e) { fail(e); }
        }

        function rsMatch(gs, name, idx) {
          var n = String(name || '').toLowerCase(), exact = null, sub = null;
          gs.forEach(function (g) {
            if (g.auto) return;
            var gn = String(g.name || '').toLowerCase();
            if (!gn) return;
            /* 先记精确同名，再记包含匹配 —— 否则「Runner Image」会被
               「Runner Image Provisioner」抢走，定位到错的那一组 */
            if (gn === n && !exact) exact = g;
            else if (!sub && (gn.indexOf(n) >= 0 || n.indexOf(gn) >= 0)) sub = g;
          });
          var hit = exact || sub;
          /* 名称对不上就按顺序兜底：官网里一个 step 常对应多个 ##[group]，
             硬按名字找会大面积落空。再不行就给整份日志，绝不显示空白。 */
          if (!hit) {
            var named = gs.filter(function (g) { return !g.auto; });
            hit = named[Math.min(idx, named.length - 1)] || gs[0] || null;
          }
          return hit;
        }

        function rsLinesHtml(g) {
          if (!g) return '<div class="lg2-empty">' + window.I18n.t('这个步骤没有可显示的日志。') + '</div>';
          return g.lines.map(function (ln) {
            return '<div class="lg2-line"><span class="lg2-no">' + ln.no + '</span>' +
              '<span class="lg2-tx">' + logAnsiHtml(ln.text, rsDark) + '</span></div>';
          }).join('');
        }

        function rsGroupHtml(gs) {
          return gs.map(function (g, gi) {
            return '<div class="lg2-g" data-rsg="' + gi + '">' +
              '<button class="lg2-gh" data-rsgopen="' + gi + '">' +
                '<span class="lg2-caret">▾</span>' +
                '<span class="lg2-gname">' + U.esc(g.name) + '</span>' +
                '<span class="lg2-gtime">' + g.lines.length + ' ' + window.I18n.t('行') + '</span>' +
              '</button>' +
              '<div class="lg2-lines" data-rsglines="' + gi + '">' + rsLinesHtml(g) + '</div>' +
            '</div>';
          }).join('');
        }

        UI.$$('[data-rsopen]', host).forEach(function (b) {
          b.onclick = function () {
            var key = b.getAttribute('data-rsopen');
            var parts = key.split(':'), jid = parts[0], si = parseInt(parts[1], 10) || 0;
            var j = jobs.filter(function (x) { return String(x.id) === jid; })[0] || {};
            var s2 = (j.steps || [])[si] || {};
            var body = UI.$('[data-rsbody="' + key + '"]', host);
            var caret = UI.$('.lg2-caret', b);
            if (!body) return;
            if (body.style.display !== 'none') {
              body.style.display = 'none';
              if (caret) caret.textContent = '▸';
              return;
            }
            body.style.display = 'block';
            if (caret) caret.textContent = '▾';
            body.innerHTML = '<div class="lg2-empty">' + window.I18n.t('正在读取日志…') + '</div>';
            rsLoad(jid, function (gs, err) {
              if (err) {
                body.innerHTML = '<div class="lg2-empty">' + U.esc(err) +
                  '　<button class="btn sm" data-rsretry="' + key + '">重试</button></div>';
                var rt = UI.$('[data-rsretry="' + key + '"]', body);
                if (rt) rt.onclick = function () { b.onclick(); };
                return;
              }
              body.innerHTML = rsLinesHtml(rsMatch(gs, s2.name, si));
            });
          };
        });

        UI.$$('[data-rsall]', host).forEach(function (b) {
          b.onclick = function () {
            var jid = b.getAttribute('data-rsall');
            var box = UI.$('[data-rsallbox="' + jid + '"]', host);
            if (!box) return;
            if (box.style.display !== 'none') {
              box.style.display = 'none';
              b.innerHTML = window.icon('unfold', 13) + ' 展开步骤日志';
              return;
            }
            box.style.display = 'block';
            b.innerHTML = window.icon('fold', 13) + ' 收起步骤日志';
            box.innerHTML = '<div class="rs-cap" style="margin-top:8px">' +
              window.I18n.t('完整日志（按组折叠，默认全部展开）') + '</div>' +
              '<div class="lg2-empty">' + window.I18n.t('正在读取日志…') + '</div>';
            rsLoad(jid, function (gs, err) {
              if (err) { box.innerHTML = '<div class="lg2-empty">' + U.esc(err) + '</div>'; return; }
              box.innerHTML = '<div class="rs-cap" style="margin-top:8px">' +
                window.I18n.t('完整日志') + ' · ' + gs.length + ' ' + window.I18n.t('组') + '</div>' +
                '<div class="rs-groups">' + rsGroupHtml(gs) + '</div>';
              UI.$$('[data-rsgopen]', box).forEach(function (h) {
                h.onclick = function () {
                  var gi = parseInt(h.getAttribute('data-rsgopen'), 10);
                  var l = UI.$('[data-rsglines="' + gi + '"]', box);
                  var ca = UI.$('.lg2-caret', h);
                  if (!l) return;
                  var open = l.style.display !== 'none';
                  l.style.display = open ? 'none' : 'block';
                  if (ca) ca.textContent = open ? '▸' : '▾';
                };
              });
            });
          };
        });

        UI.$$('[data-rerun]', host).forEach(function (b) {
          b.onclick = function () {
            window.API.post('/repos/' + full + '/actions/jobs/' + b.getAttribute('data-rerun') + '/rerun', {}).then(function () {
              UI.toast(window.I18n.t("已触发重新运行"));
            }).catch(function (e) { UI.toast(window.I18n.t('操作失败：') + e.message); });
          };
        });
        window.App.setActions([{
          icon: 'kebab-horizontal', onClick: function () {
            UI.menu(window.I18n.t('操作'), [
              { icon: 'terminal', label: window.I18n.t("查看完整日志"), key: 'logs' },
              { icon: 'sync', label: window.I18n.t("重新运行全部作业"), key: 'rerun' },
              { icon: 'stop', label: window.I18n.t("取消运行"), key: 'cancel' },
              { icon: 'link-external', label: window.I18n.t('在浏览器打开'), key: 'web' },
              '-',
              { icon: 'trash', label: window.I18n.t('删除运行记录'), key: 'del' }
            ]).then(function (k) {
              if (k === 'logs') window.openRunLogs(full, 'run', ctx.id,
                run.display_title || run.name || window.I18n.t('运行日志'), run.html_url,
                { name: run.display_title || run.name,
                  conclusion: run.conclusion || run.status,
                  created_at: run.created_at, updated_at: run.updated_at,
                  started_at: run.run_started_at || run.created_at,
                  completed_at: run.updated_at, steps: (jobs[0] && jobs[0].steps) || null });
              if (k === 'rerun') window.API.post('/repos/' + full + '/actions/runs/' + ctx.id + '/rerun', {}).then(function () { UI.toast(window.I18n.t("已触发")); }).catch(function (e) { UI.toast(e.message); });
              if (k === 'cancel') window.API.post('/repos/' + full + '/actions/runs/' + ctx.id + '/cancel', {}).then(function () { UI.toast(window.I18n.t('已取消')); window.Router.reload(); }).catch(function (e) { UI.toast(e.message); });
              if (k === 'web') NativeBridge.openExternal ? NativeBridge.openExternal(run.html_url) : window.open(run.html_url, '_blank');
              if (k === 'del') {
                /* 删除逻辑写在 page-repo.js 里（那边行尾的 ⋮ 也要用同一个函数）。
                   正常两个文件是一起加载的，这里防御的是window.I18n.t("详情页先于仓库页就绪")
                   这类极端情况——不判断的话点了就是毫无反应，看起来像卡死。 */
                if (typeof window.actionsDeleteRun !== 'function') {
                  UI.toast(window.I18n.t("删除功能暂不可用，请回到仓库的 Actions 页再试"));
                  return;
                }
                window.actionsDeleteRun(full, ctx.id, function () { window.Router.go('/' + full + '/actions'); });
              }
            });
          }
        }]);
      }).catch(function (e) {
        if (epoch !== window.Router.viewEpoch) return;
        host.innerHTML = UI.errorBox(e);
      });
    }
  };

  /* =================== Actions 日志：App 内查看 =================== */
  /*
   * 官网的日志是「点开就是一整片等宽文本，带 ANSI 颜色」。
   * 以前我们做不到 —— /actions/runs/{id}/logs 会 302 跳到一段签名地址，
   * 前端既过不去跨域、又不能在跳转后把令牌摘掉（带了反而 403）。
   * 于是「查看日志」只能把人丢去浏览器，等于这个入口在 App 里是个假动作。
   *
   * 现在取日志这件事交给原生层（JsBridge.fetchRunLogs：带令牌去要 →
   * 跳走后摘令牌 → 解压），这里只负责呈现：
   *   · zip 里一个 txt 就是一个步骤，多个步骤给顶部切换
   *   · 还原 ANSI 颜色
   *   · 关键字过滤 + 命中高亮 + 命中计数
   *   · 复制全文 / 浏览器打开兜底
   */

  /** ANSI SGR 文本 → 带颜色的 HTML。只认前景色与加粗，其余序列一律丢掉。 */
  function logAnsiHtml(text, dark) {
    var FGL = ['#24292f', '#cf222e', '#1a7f37', '#9a6700', '#0969da', '#8250df', '#1b7c83', '#24292f'];
    var FGD = ['#f0f6fc', '#ff7b72', '#3fb950', '#d29922', '#79c0ff', '#d2a8ff', '#39c5cf', '#f0f6fc'];
    var BRL = ['#6e7781', '#a40e26', '#1a7f37', '#9a6700', '#0969da', '#8250df', '#1b7c83', '#6e7781'];
    var BRD = ['#9198a1', '#ff7b72', '#3fb950', '#d29922', '#79c0ff', '#d2a8ff', '#39c5cf', '#9198a1'];
    var fg = dark ? FGD : FGL, br = dark ? BRD : BRL;

    var parts = String(text == null ? '' : text).split(/\x1b\[([0-9;]*)m/);
    var html = '', open = false;
    var color = '', bold = false;

    function flush() { if (open) { html += '</span>'; open = false; } }
    function begin() {
      var s = '';
      if (color) s += 'color:' + color + ';';
      if (bold) s += 'font-weight:600;';
      if (!s) return;
      html += '<span style="' + s + '">';
      open = true;
    }
    function apply(spec) {
      var codes = String(spec || '').split(';');
      if (!spec) codes = ['0'];
      for (var i = 0; i < codes.length; i++) {
        var c = parseInt(codes[i], 10);
        if (isNaN(c)) continue;
        if (c === 0) { color = ''; bold = false; }
        else if (c === 1) bold = true;
        else if (c === 22) bold = false;
        else if (c === 39) color = '';
        else if (c >= 30 && c <= 37) color = fg[c - 30];
        else if (c >= 90 && c <= 97) color = br[c - 90];
      }
    }

    for (var i = 0; i < parts.length; i++) {
      if (i % 2 === 1) { flush(); apply(parts[i]); continue; }
      // 光标移动、清屏这类序列对阅读毫无意义，直接丢掉
      var seg = parts[i].replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
      if (!seg) continue;
      if (!open) begin();
      html += U.esc(seg);
    }
    flush();
    return html;
  }

  /** 搜索模式下用：纯文本 + <mark> 高亮（此时放弃 ANSI 颜色，换来高亮能安全命中） */
  function logSearchHtml(lines, q) {
    var low = q.toLowerCase();
    var esc = U.esc(q);
    return lines.map(function (ln) {
      var i = ln.toLowerCase().indexOf(low);
      if (i < 0) return U.esc(ln);
      return U.esc(ln.substring(0, i)) + '<mark>' + esc + '</mark>'
        + U.esc(ln.substring(i + q.length));
    }).join('\n');
  }

  /**
   * 打开日志面板。
   * @param kind 'job' 只看某个作业 | 'run' 看整次运行
   */
  /* =================== 官网式日志渲染（AJ24） ===================
   * 用户口径：不要「一整片裸文本」，要官网那种「一个步骤一行、带行号、
   * ✓ 状态、耗时、点开才展开」；同时还要能整体查看 —— 所以默认全部展开，
   * 另给「全部收起 / 全部展开」一键切换，搜索/复制/刷新/重试全保留。
   * ================================================================ */

  /** 剥掉 GitHub 日志每行前面的 ISO 时间戳（官网是不显示时间戳的） */
  function lgStripTs(s) {
    return String(s == null ? '' : s).replace(
      /^\s*\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z\s*/, '');
  }

  /**
   * 按 ##[group] / ##[endgroup] 把一份日志切成若干「步骤组」。
   * 每行保留**全局行号**（官网的行号就是原始日志行号，折叠时中间会跳号）。
   * group 之外的行归到一个 auto 组；没有 group 标记时整份就是一个 auto 组。
   */
  function lgParseGroups(text) {
    var raw = String(text == null ? '' : text).split('\n');
    var out = [], cur = null;
    for (var i = 0; i < raw.length; i++) {
      var no = i + 1;
      var line = lgStripTs(raw[i]);
      var g = /^\s*##\s*\[group\]\s*(.*)$/i.exec(line);
      if (g) {
        cur = { name: (g[1] || '').trim() || '日志', no: no,
                lines: [], auto: false, open: true };
        out.push(cur);
        continue;
      }
      if (/^\s*##\s*\[endgroup\]/i.test(line)) { cur = null; continue; }
      if (!cur) {
        /* 未分组的行：连续的散行归到同一个 auto 组，之后一直复用 */
        var last = out.length ? out[out.length - 1] : null;
        if (last && last.auto && last.__tail === true) {
          last.lines.push({ no: no, text: line });
          continue;
        }
        cur = { name: '开始', no: no, lines: [{ no: no, text: line }],
                auto: true, __tail: true, open: true };
        out.push(cur);
        continue;
      }
      cur.lines.push({ no: no, text: line });
    }
    return out;
  }

  /** 统计注解：::error:: / ::warning:: / ::notice:: / ##[error] */
  function lgAnnotations(text) {
    var t = String(text || ''), r = { error: [], warning: [], notice: [] };
    t.split('\n').forEach(function (ln, i) {
      var s = lgStripTs(ln), no = i + 1;
      var m = /::(error|warning|notice)::/.exec(s);
      if (m) { r[m[1]].push({ no: no, text: s }); return; }
      if (/^##\s*\[error\]/i.test(s)) r.error.push({ no: no, text: s });
    });
    return r;
  }

  function lgConclusionWord(c) {
    if (c === 'success') return window.I18n.t('成功');
    if (c === 'failure') return window.I18n.t('失败');
    if (c === 'cancelled') return window.I18n.t('已取消');
    if (c === 'skipped') return window.I18n.t('已跳过');
    if (c === 'in_progress' || c === 'queued') return window.I18n.t('运行中');
    return c || '';
  }

  /* 官网式日志的全部样式都收在 sheet 内，前缀 lg2-，不污染全局 */
  /* 详情页步骤就地展开补的几行，跟日志面板共用 lg2 前缀 */
  var RS_CSS =
    '.rs-cap{display:flex;align-items:center;justify-content:space-between;gap:8px;' +
      'font-size:11px;color:var(--fg-muted);margin-bottom:2px}' +
    '.rs-step{border-bottom:1px solid var(--border)}' +
    '.rs-head{padding:5px 4px !important;font-weight:400 !important;font-size:12px !important}' +
    '.rs-body{margin:0 0 6px 14px !important;padding:2px 0 6px !important;' +
      'border-left:2px solid var(--border);max-height:320px;overflow:auto}' +
    '.rs-allbox{margin-top:8px;border-top:1px solid var(--border);padding-top:2px}' +
    '.rs-groups .lg2-gh{padding:7px 8px !important;font-size:12px !important}' +
    '.rs-groups .lg2-lines{padding:2px 0 6px}';

  var LG_CSS =
    '.lg2-wrap{display:flex;flex-direction:column;height:100%;background:var(--bg)}' +
    '.lg2-head{flex:none;padding:10px 12px 6px;border-bottom:1px solid var(--border)}' +
    '.lg2-job{font-size:16px;font-weight:600;line-height:1.3}' +
    '.lg2-sub{font-size:12px;color:var(--fg-muted);margin-top:3px}' +
    '.lg2-ann{margin-top:8px;padding:7px 10px;border-radius:8px;font-size:12px;' +
      'background:rgba(207,34,46,.10);color:var(--danger);cursor:pointer;display:none}' +
    '.lg2-annlist{margin-top:6px;font-size:12px;color:var(--fg-muted);' +
      'max-height:150px;overflow:auto;display:none}' +
    '.lg2-annlist div{padding:3px 0;cursor:pointer;word-break:break-word}' +
    '.lg2-tools{display:flex;gap:6px;align-items:center;margin-top:9px;flex-wrap:wrap}' +
    '.lg2-tools .input{flex:1;min-width:110px}' +
    '.lg2-tools .btn{flex:none}' +
    '.lg2-meta{font-size:11px;color:var(--fg-muted);padding:5px 12px 4px;flex:none;min-height:17px}' +
    '.lg2-steps{flex:none;padding:6px 12px;border-bottom:1px solid var(--border);' +
      'max-height:190px;overflow:auto;display:none}' +
    '.lg2-stepcap{font-size:11px;color:var(--fg-muted);margin-bottom:3px}' +
    '.lg2-step{display:flex;align-items:center;gap:8px;padding:6px 4px;cursor:pointer;font-size:13px}' +
    '.lg2-step:hover{background:var(--bg-subtle)}' +
    '.lg2-body{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:0 0 24px}' +
    '.lg2-g{border-bottom:1px solid var(--border)}' +
    '.lg2-gh{display:flex;align-items:center;gap:8px;width:100%;text-align:left;' +
      'padding:9px 12px;background:transparent;border:0;color:var(--fg);font-size:13px;' +
      'font-weight:600;cursor:pointer}' +
    '.lg2-gh:hover{background:var(--bg-subtle)}' +
    '.lg2-caret{width:12px;flex:none;display:inline-block;color:var(--fg-muted);font-size:11px}' +
    '.lg2-ico{flex:none;display:inline-flex;width:15px}' +
    '.lg2-ico.ok{color:var(--success)}.lg2-ico.bad{color:var(--danger)}' +
    '.lg2-ico.run{color:var(--attention)}.lg2-ico.skip{color:var(--fg-subtle)}' +
    '.lg2-gname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.lg2-gtime{flex:none;font-size:11px;color:var(--fg-muted);font-weight:400}' +
    '.lg2-lines{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;' +
      'font-size:var(--code-font, 12px);line-height:1.6;padding:2px 0 8px;overflow-x:auto}' +
    '.lg2-line{display:flex;align-items:flex-start;min-width:max-content}' +
    '.lg2-line:hover{background:var(--bg-subtle)}' +
    '.lg2-line.hit{background:rgba(9,105,218,.13)}' +
    '.lg2-no{flex:none;width:48px;padding:0 10px 0 6px;text-align:right;' +
      'color:var(--fg-subtle);user-select:none;border-right:1px solid var(--border);margin-right:10px}' +
    '.lg2-tx{white-space:pre-wrap;word-break:break-word;padding-right:12px;flex:1}' +
    '.lg2-empty{padding:16px 12px;color:var(--fg-muted);font-size:13px}' +
    '.lg2-hits{padding:8px 12px;font-size:12px}' +
    '.lg2-hititem{display:flex;gap:8px;padding:5px 0;cursor:pointer;align-items:baseline}' +
    '.lg2-hitwhere{flex:none;color:var(--fg-muted);font-size:11px;max-width:38%;' +
      'overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.lg2-hittx{flex:1;word-break:break-word;font-family:ui-monospace,Menlo,Consolas,monospace;' +
      'font-size:var(--code-font, 12px)}' +
    RS_CSS;

  /** lg2 样式全局注入一次：日志面板与运行详情页共用。
   * 以前 CSS 只塞在 sheet .innerHTML 里，详情页根本用不上。 */
  function ensureLgStyle() {
    try {
      if (document.getElementById('lg2-global-style')) return;
      var st = document.createElement('style');
      st.id = 'lg2-global-style';
      st.textContent = LG_CSS;
      (document.head || document.documentElement).appendChild(st);
    } catch (e) { }
  }

  window.openRunLogs = function (full, kind, id, titleText, webUrl, meta) {
    meta = meta || {};
    var BASE = 'https://api.github.com/repos/' + full + '/actions/';
    var primary = BASE + (kind === 'job' ? 'jobs/' : 'runs/')
      + encodeURIComponent(id) + '/logs';
    var mRun = /\/actions\/runs\/(\d+)/.exec(webUrl || '');
    var runId = mRun ? mRun[1] : (kind === 'run' ? String(id) : '');
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var state = { groups: [], raw: [], q: '', allOpen: true, ann: null };

    var shell =
      '<div class="lg2-wrap">' +
      '<div class="lg2-head">' +
      '<div class="lg2-job">' + U.esc(meta.name || titleText || window.I18n.t('运行日志')) + '</div>' +
      '<div class="lg2-sub" id="lg2-sub"></div>' +
      '<div class="lg2-ann" id="lg2-ann"></div>' +
      '<div class="lg2-annlist" id="lg2-annlist"></div>' +
      '<div class="lg2-tools">' +
      '<input class="input" id="lg2-q" placeholder="' + window.I18n.t("搜索日志内容") + '" autocomplete="off" ' +
      'autocapitalize="none" spellcheck="false">' +
      '<button class="btn sm" id="lg2-toggle">' + window.I18n.t('全部收起') + '</button>' +
      '<button class="btn sm" id="lg2-refresh">' + window.icon('sync', 13) + ' ' + window.I18n.t('刷新') + '</button>' +
      '<button class="btn sm" id="lg2-copy">' + window.icon('copy', 13) + ' ' + window.I18n.t('复制') + '</button>' +
      '</div></div>' +
      '<div class="lg2-steps" id="lg2-steps"></div>' +
      '<div class="lg2-meta" id="lg2-meta"></div>' +
      '<div class="lg2-body" id="lg2-out"></div>' +
      '</div>';

    UI.sheet({
      title: titleText || window.I18n.t('运行日志'),
      icon: 'terminal',
      full: true,
      body: shell,
      onMount: function (box, close) {
        ensureLgStyle();
        var out = UI.$('#lg2-out', box);
        var metaBox = UI.$('#lg2-meta', box);
        var qInput = UI.$('#lg2-q', box);
        var toggleBtn = UI.$('#lg2-toggle', box);
        var annBox = UI.$('#lg2-ann', box);
        var annList = UI.$('#lg2-annlist', box);
        var stepsBox = UI.$('#lg2-steps', box);

        /* 顶部那行：失败 · 2 周前 · 用时 7s —— 与官网同构 */
        (function () {
          var bits = [];
          var c = lgConclusionWord(meta.conclusion || meta.status);
          if (c) bits.push(c);
          var when = meta.created_at || meta.started_at || meta.updated_at;
          if (when) { try { bits.push(U.timeAgo(when)); } catch (e) {} }
          var d = dur(meta.started_at, meta.completed_at);
          if (d) bits.push(window.I18n.t('用时 ') + d);
          UI.$('#lg2-sub', box).textContent = bits.join(' · ');
        })();

        function ico(status) {
          if (status === 'success') return '<span class="lg2-ico ok">' + window.icon('check-circle-fill', 14) + '</span>';
          if (status === 'failure') return '<span class="lg2-ico bad">' + window.icon('x-circle-fill', 14) + '</span>';
          if (status === 'in_progress' || status === 'queued') return '<span class="lg2-ico run">' + window.icon('play', 14) + '</span>';
          if (status === 'skipped' || status === 'cancelled') return '<span class="lg2-ico skip">' + window.icon('skip', 14) + '</span>';
          return '<span class="lg2-ico skip">' + window.icon('dot-fill', 14) + '</span>';
        }

        /** 官网式：一个步骤一块，默认全展开 → 仍能整体查看 */
        function paintGroups() {
          if (!state.groups.length) {
            out.innerHTML = '<div class="lg2-empty">' + window.I18n.t('这次运行没有可显示的日志。') + '</div>';
            return;
          }
          out.innerHTML = state.groups.map(function (g, gi) {
            var lines = g.lines.map(function (ln) {
              return '<div class="lg2-line" data-lno="' + ln.no + '">' +
                '<span class="lg2-no">' + ln.no + '</span>' +
                '<span class="lg2-tx">' + logAnsiHtml(ln.text, dark) + '</span></div>';
            }).join('');
            return '<div class="lg2-g" data-g="' + gi + '">' +
              '<button class="lg2-gh" data-open="' + gi + '">' +
              '<span class="lg2-caret">' + (g.open ? '▾' : '▸') + '</span>' +
              ico(g.status) +
              '<span class="lg2-gname">' + U.esc(g.name) + '</span>' +
              (g.dur ? '<span class="lg2-gtime">' + U.esc(g.dur) + '</span>' : '') +
              '</button>' +
              '<div class="lg2-lines" data-lines="' + gi + '"' +
              (g.open ? '' : ' style="display:none"') + '>' + lines + '</div>' +
              '</div>';
          }).join('');
          UI.$$('[data-open]', out).forEach(function (b) {
            b.onclick = function () {
              var i = parseInt(b.getAttribute('data-open'), 10);
              state.groups[i].open = !state.groups[i].open;
              var l = UI.$('[data-lines="' + i + '"]', out);
              if (l) l.style.display = state.groups[i].open ? '' : 'none';
              var c = UI.$('.lg2-caret', b);
              if (c) c.textContent = state.groups[i].open ? '▾' : '▸';
              syncToggle();
            };
          });
          syncToggle();
        }

        function syncToggle() {
          var anyClosed = state.groups.some(function (g) { return !g.open; });
          toggleBtn.textContent = anyClosed ? window.I18n.t('全部展开') : window.I18n.t('全部收起');
        }

        /** 官网第二层：步骤清单（✓ / 名称 / 耗时），点一下跳到对应日志块 */
        function paintSteps() {
          var ss = meta.steps || [];
          if (!ss.length) { stepsBox.style.display = 'none'; return; }
          stepsBox.style.display = 'block';
          stepsBox.innerHTML = '<div class="lg2-stepcap">' +
            window.I18n.t('步骤') + ' (' + ss.length + ')</div>' +
            ss.map(function (st, i) {
              return '<div class="lg2-step" data-step="' + i + '">' +
                '<span class="lg2-caret">▸</span>' +
                ico(st.conclusion || st.status) +
                '<span class="lg2-gname">' + U.esc(st.name || '') + '</span>' +
                '<span class="lg2-gtime">' + U.esc(dur(st.started_at, st.completed_at)) + '</span>' +
                '</div>';
            }).join('');
          UI.$$('[data-step]', stepsBox).forEach(function (el) {
            el.onclick = function () {
              var i = parseInt(el.getAttribute('data-step'), 10);
              var st = ss[i] || {}, gi = -1;
              state.groups.forEach(function (g, k) {
                if (gi < 0 && st.name && g.name &&
                    (g.name.indexOf(st.name) >= 0 || st.name.indexOf(g.name) >= 0)) gi = k;
              });
              if (gi < 0) gi = Math.min(i, state.groups.length - 1);
              if (gi < 0) return;
              state.q = ''; qInput.value = '';
              state.groups[gi].open = true;
              paint();
              var row = UI.$('.lg2-g[data-g="' + gi + '"]', out);
              if (row && row.scrollIntoView) row.scrollIntoView({ block: 'start' });
            };
          });
        }

        /** 搜索：跨所有步骤，命中行集中显示，点一下跳回原位置 */
        function paintSearch(q) {
          var low = q.toLowerCase(), hits = [];
          state.groups.forEach(function (g, gi) {
            g.lines.forEach(function (ln) {
              if (ln.text.toLowerCase().indexOf(low) >= 0) hits.push({ gi: gi, ln: ln });
            });
          });
          metaBox.textContent = window.I18n.t('命中 ') + hits.length + window.I18n.t(' 行');
          if (!hits.length) {
            out.innerHTML = '<div class="lg2-empty">' +
              window.I18n.t('没有匹配「') + U.esc(q) + window.I18n.t('」的行') + '</div>';
            return;
          }
          out.innerHTML = '<div class="lg2-hits">' + hits.slice(0, 500).map(function (h, i) {
            return '<div class="lg2-hititem" data-hit="' + i + '">' +
              '<span class="lg2-hitwhere">' + U.esc(state.groups[h.gi].name) + ' · ' + h.ln.no + '</span>' +
              '<span class="lg2-hittx">' + logSearchHtml([h.ln.text], q) + '</span></div>';
          }).join('') + '</div>';
          UI.$$('[data-hit]', out).forEach(function (el) {
            el.onclick = function () {
              var h = hits[parseInt(el.getAttribute('data-hit'), 10)];
              state.groups[h.gi].open = true;
              qInput.value = ''; state.q = '';
              paintGroups();
              var row = UI.$('.lg2-g[data-g="' + h.gi + '"] [data-lno="' + h.ln.no + '"]', out);
              if (row) {
                row.classList.add('hit');
                if (row.scrollIntoView) row.scrollIntoView({ block: 'center' });
              }
              metaBox.textContent = state.groups[h.gi].name + ' · ' + h.ln.no;
            };
          });
        }

        function paint() {
          if (state.q) paintSearch(state.q);
          else {
            paintGroups();
            var n = state.groups.reduce(function (a, g) { return a + g.lines.length; }, 0);
            metaBox.textContent = state.groups.length + window.I18n.t(' 个步骤 · ') +
              n + window.I18n.t(' 行') +
              (state.truncated ? ' · ' + window.I18n.t('日志过长，已截断显示') : '');
          }
        }

        function paintAnn() {
          var a = state.ann;
          if (!a) return;
          var n = a.error.length + a.warning.length + a.notice.length;
          if (!n) { annBox.style.display = 'none'; return; }
          var parts = [];
          if (a.error.length) parts.push(a.error.length + ' ' + window.I18n.t('个错误'));
          if (a.warning.length) parts.push(a.warning.length + ' ' + window.I18n.t('个警告'));
          if (a.notice.length) parts.push(a.notice.length + ' ' + window.I18n.t('条提示'));
          annBox.style.display = 'block';
          annBox.textContent = parts.join('，') + ' ▾';
          var all = [].concat(a.error, a.warning, a.notice);
          annList.innerHTML = all.slice(0, 50).map(function (x, i) {
            return '<div data-ann="' + i + '">#' + x.no + ' ' + U.esc(x.text) + '</div>';
          }).join('');
          UI.$$('[data-ann]', annList).forEach(function (el) {
            el.onclick = function () {
              var x = all[parseInt(el.getAttribute('data-ann'), 10)];
              qInput.value = x.text.replace(/^::(error|warning|notice)::/, '').slice(0, 20);
              state.q = qInput.value; paint();
            };
          });
        }
        annBox.onclick = function () {
          annList.style.display = annList.style.display === 'none' ? 'block' : 'none';
        };

        /* ── 数据装填：把 files 变成官网式步骤组 ───────────────────── */
        function applyData(d) {
          var files = (d && d.files) || [];
          state.raw = files;
          state.truncated = !!(d && d.truncated);
          state.groups = [];
          var steps = (meta && meta.steps) || [];
          files.forEach(function (f, fi) {
            var label = String(f.name || '').replace(/\.txt$/i, '').replace(/^\d+_/, '')
              || window.I18n.t('日志');
            var gs = lgParseGroups(f.text || '');
            var fmeta = f.meta || meta;
            var fsteps = (fmeta && fmeta.steps) || (files.length === 1 ? steps : []);
            gs.forEach(function (g, k) {
              if (gs.length === 1 && g.auto) g.name = label;
              else if (files.length > 1 && !g.auto) g.name = label + ' · ' + g.name;
              else if (gs.length === 1) g.name = label;
              var st = fsteps[k] || fsteps[0];
              g.status = (st && (st.conclusion || st.status))
                || (/##\s*\[error\]|Process completed with exit code [^0]/.test(
                     g.lines.map(function (x) { return x.text; }).join('\n'))
                     ? 'failure' : (fmeta && (fmeta.conclusion || fmeta.status)) || 'success');
              g.dur = st ? dur(st.started_at, st.completed_at) : '';
              g.open = true;
              delete g.__tail;
              state.groups.push(g);
            });
          });
          /* 注解汇总用全文扫，不依赖分组 */
          var ann = { error: [], warning: [], notice: [] };
          files.forEach(function (f) {
            var a = lgAnnotations(f.text || '');
            ['error', 'warning', 'notice'].forEach(function (k) {
              ann[k] = ann[k].concat(a[k]);
            });
          });
          state.ann = ann;
          paintAnn();
          paintSteps();
          paint();
        }

        /* ── 多通道取日志（AJ23 的回退链，原样保留） ────────────────── */
        function attempt(u) { return window.Native.fetchRunLogs(u); }

        function fromJobs() {
          if (!runId) return Promise.reject(new Error('拿不到运行 ID'));
          return window.API.get('/repos/' + full + '/actions/runs/'
            + encodeURIComponent(runId) + '/jobs', { per_page: 100 }).then(function (r) {
            var jobs = (r.data && r.data.jobs) || [];
            if (!jobs.length) throw new Error('这次运行没有作业');
            return Promise.all(jobs.map(function (j) {
              return attempt(BASE + 'jobs/' + j.id + '/logs').then(function (d) {
                var fs = (d && d.files) || [];
                return fs.map(function (f, i) {
                  return {
                    name: j.name + (fs.length > 1 ? ' / ' + (f.name || ('步骤' + (i + 1))) : ''),
                    text: f.text || '', meta: j
                  };
                });
              }, function () { return []; });
            })).then(function (groups2) {
              var files = [];
              groups2.forEach(function (g) { files = files.concat(g); });
              if (!files.length) throw new Error('作业日志也全都取不到');
              return { files: files, truncated: false };
            });
          });
        }

        function fallback(firstErr) {
          var alt = kind === 'run' ? fromJobs()
            : (kind === 'job' && runId
              ? attempt(BASE + 'runs/' + encodeURIComponent(runId) + '/logs')
              : Promise.reject(new Error('没有可用的备用日志地址')));
          return alt.catch(function (e2) {
            throw new Error((firstErr && firstErr.message ? firstErr.message : '读取日志失败')
              + '；已自动改从' + (kind === 'run' ? '作业日志' : '整包日志')
              + '重试，仍失败：' + (e2 && e2.message ? e2.message : '未知原因'));
          });
        }

        function showError(e) {
          out.innerHTML = '<div class="empty">' + window.icon('alert', 32) +
            '<div class="t">' + U.esc(e && e.message ? e.message : '读取日志失败') + '</div>' +
            '<div class="d">日志是 GitHub 给的临时签名链接（约 1 分钟过期），部分网络会拦它；' +
            '日志也只在 GitHub 上保留一段时间。可点「刷新」重试，或去网页版看。</div>' +
            '<button class="btn mt8" id="lg2-retry">' + window.icon('sync', 13) + ' 重试</button>' +
            (webUrl ? '<button class="btn mt8" id="lg2-web">在浏览器查看</button>' : '') +
            '</div>';
          var rt = UI.$('#lg2-retry', out);
          if (rt) rt.onclick = function () { load(); };
          var w = UI.$('#lg2-web', out);
          if (w) w.onclick = function () {
            if (window.NativeBridge && window.NativeBridge.openExternal) window.NativeBridge.openExternal(webUrl);
            else window.open(webUrl, '_blank');
          };
          metaBox.textContent = '';
        }

        function load() {
          out.innerHTML = '<div class="lg2-empty">' + window.I18n.t('正在读取日志…') + '</div>';
          metaBox.textContent = '';
          attempt(primary)
            .catch(function (e1) { return fallback(e1); })
            .then(applyData)
            .catch(showError);
        }

        qInput.oninput = window.Util.debounce(function () {
          state.q = qInput.value.trim();
          paint();
        }, 200);

        toggleBtn.onclick = function () {
          state.allOpen = !state.groups.every(function (g) { return g.open; });
          state.groups.forEach(function (g) { g.open = state.allOpen; });
          paint();
        };
        UI.$('#lg2-copy', box).onclick = function () {
          var txt = state.raw.map(function (f) {
            return '===== ' + (f.name || '') + ' =====\n' + (f.text || '');
          }).join('\n\n');
          if (txt) UI.copy(txt, window.I18n.t('日志已复制'));
          else UI.toast(window.I18n.t('没有可复制的日志'));
        };
        UI.$('#lg2-refresh', box).onclick = function () { load(); };

        load();
      }
    });
  };

  /* =================== 构建产物（Artifacts） =================== */

  /**
   * 构建产物区块。Actions 跑完后产出的 APK / AAB / ZIP 都列在这里，
   * 与官网 workflow 运行页底部的 Artifacts 区域一致。
   *
   * 注意：archive_download_url 必须带 Authorization 才能下载（否则 403），
   * 所以走 Native.download 带认证头，而不是简单地丢给浏览器。
   */
  /*
    构建产物区块。

    以前没有产物时整块 `return ''` —— 页面上一片空白，看的人只会以为
    「加载坏了」，根本想不到是这次运行压根没上传产物。

    为什么会没有产物：GitHub 只在**工作流里用了 upload-artifact** 时才
    生成。把文件提交到分支（像 fetchv4 那样 commit 到 apk-out）、或者
    只发到 Release，都不会出现在这里。这一句说明就是把这个差别讲清楚。
  */
  function artifactsBlock(artifacts, artFail) {
    var head = '<div class="section-title">' +
      window.icon('package', 14) + window.I18n.t(" 构建产物</div>");
    if (artFail) {
      return head + '<div class="set-note" style="padding:8px 12px">' +
        window.I18n.t("没查到产物列表（请求失败）。可能是没登录、权限不够，或网络问题。</div>");
    }
    if (!artifacts.length) {
      return head + '<div class="set-note" style="padding:8px 12px">' +
        window.I18n.t("这次运行没有构建产物。<br>") +
        window.I18n.t("只有工作流里用了 <code>actions/upload-artifact</code> 才会出现在这里；") +
        window.I18n.t("把文件提交到分支或发到 Release 是不会显示的。</div>");
    }
    head = '<div class="section-title">' + window.icon('package', 14) +
      window.I18n.t(' 构建产物（') + artifacts.length + '）</div>';
    return '<div class="section-title">' + window.icon('package', 14) + window.I18n.t(' 构建产物（') + artifacts.length + '）</div>' +
      '<div class="list">' + artifacts.map(function (a) {
        var expired = !!a.expired;
        var name = (a.name || 'artifact') + '.zip';
        var size = a.size_in_bytes ? U.bytes(a.size_in_bytes) : '';
        // 点整行 = 解压并安装（用户点这里就是要装 APK）；右侧图标可只下 ZIP
        return '<button class="list-row" data-art="' + U.esc(a.archive_download_url || '') + '"' +
          ' data-n="' + U.esc(name) + '" data-mode="install"' + (expired ? ' disabled' : '') + '>' +
          '<span style="color:' + (expired ? 'var(--fg-subtle)' : 'var(--accent)') + '">' +
          window.icon('package', 16) + '</span>' +
          '<span class="row-main"><span class="row-title mono tiny">' + U.esc(name) + '</span>' +
          '<span class="row-desc">' + U.esc(size) + (expired ? ' · 已过期' : '') + '</span></span>' +
          (expired ? '' : '<span class="row-acts">' +
            '<span class="row-act" data-art="' + U.esc(a.archive_download_url || '') + '"' +
            ' data-n="' + U.esc(name) + '" data-mode="install" title="解压并安装 APK">' +
            window.icon('device-desktop', 16) + '</span>' +
            '<span class="row-act" data-art="' + U.esc(a.archive_download_url || '') + '"' +
            ' data-n="' + U.esc(name) + '" data-mode="zip" title="下载 ZIP">' +
            window.icon('download', 16) + '</span></span>') + '</button>';
      }).join('') + '</div>' +
      '<div class="set-note" style="padding:8px 12px">' +
      window.I18n.t("点整行或第一个图标：下载后自动解压出 APK 并直接安装；") +
      window.I18n.t("点第二个图标：只下载 ZIP 原包。</div>");
  }

  /** 绑定构建产物的下载事件。repoFull 是本页的 owner/repo，挂到按钮上 */
  function bindArtifacts(host, repoFull) {
    UI.$$('[data-art]', host).forEach(function (b) {
      if (repoFull && !b.getAttribute('data-repo')) b.setAttribute('data-repo', repoFull);
      b.onclick = function (e) {
        e.stopPropagation();
        var url = b.getAttribute('data-art');
        var name = b.getAttribute('data-n') || 'artifact.zip';
        var mode = b.getAttribute('data-mode') || 'zip';
        if (!url) return UI.toast(window.I18n.t("该产物已过期，无法下载"));
        if (!window.Session.isLogin) return UI.toast(window.I18n.t("下载构建产物需要登录"));
        if (mode === 'install') {
          /* 来源同样从按钮自己带的 data-repo 读 */
          if (installTracked(url, name, '', '', b.getAttribute('data-repo'))) {
            UI.toast(window.I18n.t('开始下载，完成后会自动解压安装'));
          } else {
            window.Native.installApk(url, name, window.Native.authHeaders());
            UI.toast(window.I18n.t('开始下载，完成后会自动解压安装'));
          }
        } else {
          window.Native.download(url, name, window.Native.authHeaders());
          UI.toast(window.I18n.t('开始下载 ') + name);
        }
      };
    });
  }

  function dur(a, b) {
    if (!a) return '';
    var s = Math.round(((b ? Date.parse(b) : Date.now()) - Date.parse(a)) / 1000);
    if (s < 60) return s + 's';
    return Math.floor(s / 60) + 'm' + (s % 60) + 's';
  }
})();
