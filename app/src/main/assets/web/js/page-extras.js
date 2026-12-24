/* ============================================================
 * page-extras.js — 官网协作区 / 数据区 / 安全区 / 高级设置 的补齐
 *
 * 设计口径：
 *   1. 只走 api.js（令牌注入、加速通道、限流兜底一处没动）；
 *      GraphQL 走 API.graphql（原生通道，绕开 file:// 的 CORS）。
 *   2. 每个接口都可能 403/404/GraphQL 报错：一律给「为什么 + 怎么办」的
 *      中文说明卡，不白屏、不装成"成功了"。
 *   3. GitHub 没开放公开接口的（Copilot Chat、远程登出会话、真推送），
 *      只做说明 + 官网入口，不摆点了必然失败的假按钮。
 *   4. 页面注册到 window.Pages，路由由 app.js 分发；仓库级入口挂在
 *      page-repo.js 的「更多」菜单与设置页，PR 入口挂 page-detail.js。
 *   5. 归类：只有「跟着某个仓库走」的功能才进仓库入口。账号级的
 *      Copilot / 通知推送 / 安全与会话 / Codespaces 改挂「我的 → 设置」，
 *      走 app.js 的顶层路由，不再出现在任何仓库的「更多」菜单里。
 * ============================================================ */
(function () {
  'use strict';
  var P = (window.Pages = window.Pages || {});
  var U = window.Util, UI = window.UI;
  var t = function (k) { return window.I18n.t(k); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function errText(e) { return String((e && e.message) || e || '未知错误'); }
  function full(ctx) { return ctx.owner + '/' + ctx.repo; }
  function openWeb(u) {
    try { if (window.NativeBridge && window.NativeBridge.openExternal) { window.NativeBridge.openExternal(u); return; } } catch (x) {}
    try { window.open(u, '_blank'); } catch (x) {}
  }
  function repoWeb(ctx, tail) { return 'https://github.com/' + full(ctx) + (tail || ''); }
  function head(title, sub) {
    return '<div class="card" style="padding:14px;margin-bottom:12px">' +
      '<div style="font-weight:600;font-size:16px">' + esc(title) + '</div>' +
      (sub ? '<div class="tiny muted" style="margin-top:6px;line-height:1.6">' + esc(sub) + '</div>' : '') + '</div>';
  }
  function note(msg) {
    return '<div class="card" style="padding:12px 14px;margin-bottom:12px"><div class="tiny muted" style="line-height:1.7">' + esc(msg) + '</div></div>';
  }
  /* 出错时不把 GraphQL / REST 的英文原文摊在用户脸上。
     主卡只说「怎么了 + 怎么办」，原文收进可折叠的技术细节里给排查用。 */
  function fail(box, e, why) {
    var raw = errText(e);
    var hint = /403|FORBIDDEN|INSUFFICIENT/i.test(raw)
      ? t('这个操作需要相应权限，检查令牌权限范围后重试。')
      : /404|NOT_FOUND/i.test(raw)
        ? t('这个仓库可能没开启该功能，或该功能不适用。')
        : /429|RATE_LIMIT|限流/i.test(raw)
          ? t('请求太频繁了，稍等一会儿再试。')
          : t('网络或接口暂时没响应，稍后下拉刷新重试。');
    box.innerHTML = head(why || t('打不开')) +
      '<div class="card" style="padding:14px"><div style="line-height:1.7">' + esc(hint) + '</div>' +
      '<div class="tiny muted" style="margin-top:8px;line-height:1.6">' +
      esc(t('403 = 没有权限或没登录；404 = 仓库没开这个功能或接口不适用；429 = 限流。')) + '</div>' +
      '<details style="margin-top:10px"><summary class="tiny muted">' + esc(t('技术细节')) + '</summary>' +
      '<div class="tiny muted" style="margin-top:6px;word-break:break-all;font-family:monospace">' + esc(raw) + '</div></details></div>';
  }
  function goRepo(ctx, tab) { window.Router.go('/' + full(ctx) + (tab ? '/' + tab : '')); }
  /* 纯 JS 的 UTF-8 编解码：不依赖 TextEncoder / TextDecoder，
     老 WebView 与 jsdom 里都没有这两个构造器，而 btoa/atob 只吃 Latin-1。 */
  function utf8Bytes(s) {
    var out = [], i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
        var c2 = s.charCodeAt(i + 1);
        if (c2 >= 0xDC00 && c2 <= 0xDFFF) { c = 0x10000 + (c - 0xD800) * 0x400 + (c2 - 0xDC00); i++; }
      }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  function fromUtf8(a) {
    var s = '', i = 0, b, c;
    while (i < a.length) {
      b = a[i++];
      if (b < 0x80) c = b;
      else if (b < 0xE0) c = ((b & 31) << 6) | (a[i++] & 63);
      else if (b < 0xF0) c = ((b & 15) << 12) | ((a[i++] & 63) << 6) | (a[i++] & 63);
      else c = ((b & 7) << 18) | ((a[i++] & 63) << 12) | ((a[i++] & 63) << 6) | (a[i++] & 63);
      if (c > 0xFFFF) { c -= 0x10000; s += String.fromCharCode(0xD800 + (c >> 10), 0xDC00 + (c & 1023)); }
      else s += String.fromCharCode(c);
    }
    return s;
  }
  function b64utf8(s) {
    var a = utf8Bytes(s), o = '';
    for (var i = 0; i < a.length; i++) o += String.fromCharCode(a[i]);
    return btoa(o);
  }
  function unb64(s) {
    try {
      var bin = atob(String(s).replace(/\s/g, '')), a = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      return fromUtf8(a);
    } catch (e) { return ''; }
  }
  function shortDate(s) { return String(s || '').slice(0, 10) || '—'; }
  function segBar(id, items, cur) {
    return UI.seg(id, items.map(function (x) { return { key: x.key, label: x.label }; }), cur);
  }
  function bindSeg(host, id, fn) {
    var el = UI.$( '#' + id, host);
    if (!el) return;
    el.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-v]') : null;
      if (!b || !el.contains(b)) return;
      Array.prototype.forEach.call(el.querySelectorAll('button'), function (x) { x.classList.toggle('active', x === b); });
      fn(b.getAttribute('data-v'));
    });
  }
  function rows(list, renderOne, emptyText) {
    if (!list || !list.length) return '<div class="card" style="padding:20px;text-align:center" class="muted tiny">' + esc(emptyText || '这里还没有内容') + '</div>';
    return '<div class="list">' + list.map(renderOne).join('') + '</div>';
  }
  function row(title, sub, attrs) {
    return '<button class="list-row set-row" ' + (attrs || '') + '>' +
      '<span class="grow" style="text-align:left"><b>' + title + '</b>' +
      (sub ? '<span class="set-sub">' + sub + '</span>' : '') + '</span></button>';
  }

  /* ==================================================================
   * 一、Discussions 讨论区（GraphQL）
   * ================================================================== */
  var DISC_LIST = 'query($o:String!,$r:String!){repository(owner:$o,name:$r){id hasDiscussionsEnabled discussionCategories(first:25){nodes{id name}} discussions(first:30,orderBy:{field:UPDATED_AT,direction:DESC}){nodes{number title bodyText upvoteCount isAnswered createdAt author{login} category{name} comments{totalCount}}}}}';
  var DISC_ONE = 'query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){discussion(number:$n){id number title body bodyText isAnswered createdAt author{login} category{name} answerChosenBy{login} comments(first:60){nodes{id bodyText createdAt author{login} isAnswer replies(first:5){totalCount}}}}}}';

  function discRow(d) {
    return row(esc(d.title || ('#' + d.number)),
      esc((d.category && d.category.name) || '') +
      (d.isAnswered ? ' · ' + esc(t('已解答')) : '') +
      ' · 👍 ' + (d.upvoteCount || 0) + ' · ' + (d.comments && d.comments.totalCount || 0) + ' ' + esc(t('条回复')) +
      ' · ' + esc((d.author && d.author.login) || '') + ' · ' + esc(shortDate(d.createdAt)),
      'data-disc="' + d.number + '"');
  }

  P.discussions = {
    title: function () { return t('讨论'); },
    render: function (ctx, host) {
      host.innerHTML = head(t('讨论'), full(ctx) + ' · ' + t('发帖、回复、点赞、把回复标为答案')) +
        '<div id="de-seg"></div><div id="de-list" style="margin-top:12px"><div class="muted tiny">' + esc(t('加载中…')) + '</div></div>' +
        '<div style="margin-top:12px"><button class="btn primary block" id="de-new">' + window.icon('plus', 14) + ' ' + esc(t('发起讨论')) + '</button></div>';
      var F = full(ctx), cats = [], repoId = '', all = [], curCat = '';
      var segHost = UI.$('#de-seg', host), listHost = UI.$('#de-list', host);

      function draw() {
        var list = curCat ? all.filter(function (d) { return d.category && d.category.name === curCat; }) : all;
        listHost.innerHTML = rows(list, discRow, '这个仓库还没有讨论');
        UI.$$('[data-disc]', listHost).forEach(function (b) {
          b.onclick = function () { discDetail(ctx, b.getAttribute('data-disc')); };
        });
      }
      function reload() {
        return window.API.graphql(DISC_LIST, { o: ctx.owner, r: ctx.repo }).then(function (d) {
          var rp = d.repository;
          if (!rp) throw new Error(t('仓库不存在或没有权限'));
          repoId = rp.id; all = (rp.discussions && rp.discussions.nodes) || [];
          cats = (rp.discussionCategories && rp.discussionCategories.nodes) || [];
          var items = [{ key: '', label: t('全部') }].concat(cats.map(function (c) { return { key: c.name, label: c.name }; }));
          segHost.innerHTML = cats.length ? segBar('de-cat', items, '') : (rp.hasDiscussionsEnabled === false ? note(t('这个仓库没有开启 Discussions，需要到网页端仓库设置里开启。')) : '');
          bindSeg(host, 'de-cat', function (v) { curCat = v; draw(); });
          draw();
        });
      }
      UI.$('#de-new', host).onclick = function () { discNew(ctx, repoId, cats, reload); };
      return reload().catch(function (e) { fail(listHost, e, t('讨论打不开')); });
    }
  };

  function discNew(ctx, repoId, cats, onDone) {
    if (!repoId) return UI.toast(t('仓库信息还没到，稍等一下'));
    if (!cats.length) return UI.toast(t('这个仓库没有配置讨论分类'));
    var body = '<div class="field"><label>' + esc(t('分类')) + '</label>' + segBar('dn-cat', cats.map(function (c) { return { key: c.id, label: c.name }; }), cats[0].id) + '</div>' +
      '<div class="field"><label>' + esc(t('标题')) + '</label><input class="input" id="dn-title"></div>' +
      '<div class="field"><label>' + esc(t('内容')) + '</label><textarea class="textarea" id="dn-body" style="min-height:180px"></textarea></div>';
    UI.sheet({ title: t('发起讨论'), body: body,
      foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('发布')) + '</button>',
      onMount: function (bodyEl, close) {
        var cat = cats[0].id, root = document.getElementById('sheet-root');
        bindSeg(bodyEl, 'dn-cat', function (v) { cat = v; });
        root.querySelector('[data-no]').onclick = close;
        root.querySelector('[data-yes]').onclick = function () {
          var ti = UI.$('#dn-title', bodyEl).value.trim(), bo = UI.$('#dn-body', bodyEl).value;
          if (!ti) return UI.toast(t('请填写标题'));
          UI.loading(true);
          var q = 'mutation($input:CreateDiscussionInput!){createDiscussion(input:$input){discussion{number}}}';
          window.API.graphql(q, { input: { repositoryId: repoId, categoryId: cat, title: ti, body: bo } }).then(function () {
            UI.loading(false); close(); UI.toast(t('已发布')); onDone();
          }).catch(function (e) { UI.loading(false); UI.toast(t('发布失败：') + errText(e)); });
        };
      } });
  }

  function discDetail(ctx, num) {
    var F = full(ctx);
    UI.sheet({ title: t('讨论') + ' #' + num, full: true,
      body: '<div id="dc-body"><div class="muted tiny">' + esc(t('加载中…')) + '</div></div>',
      foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button><button class="btn" data-react>👍 ' + esc(t('点赞')) + '</button><button class="btn primary" data-reply>' + esc(t('回复')) + '</button>',
      onMount: function (bodyEl, close) {
        var root = document.getElementById('sheet-root'), box = UI.$('#dc-body', bodyEl), did = '', comments = [];
        function draw(d) {
          did = d.id; comments = (d.comments && d.comments.nodes) || [];
          box.innerHTML = '<div class="card" style="padding:14px">' +
            '<div style="font-size:16px;font-weight:600">' + esc(d.title) + '</div>' +
            '<div class="tiny muted" style="margin:6px 0 12px">' + esc((d.author && d.author.login) || '') + ' · ' + esc(shortDate(d.createdAt)) +
            ' · ' + esc((d.category && d.category.name) || '') + (d.isAnswered ? ' · ' + esc(t('已解答')) : '') + '</div>' +
            '<div style="line-height:1.7;white-space:pre-wrap">' + esc(d.bodyText || d.body || '') + '</div></div>' +
            '<div class="set-group-title">' + esc(t('回复')) + ' (' + comments.length + ')</div>' +
            rows(comments, function (c) {
              return row(esc(c.bodyText || '').slice(0, 90), esc((c.author && c.author.login) || '') + ' · ' + esc(shortDate(c.createdAt)) +
                (c.isAnswer ? ' · ' + esc(t('答案')) : ''), 'data-cid="' + esc(c.id) + '"');
            }, '还没有回复');
          UI.$$('[data-cid]', box).forEach(function (b) {
            b.onclick = function () { markAnswer(did, b.getAttribute('data-cid'), reload); };
          });
        }
        function reload() {
          return window.API.graphql(DISC_ONE, { o: ctx.owner, r: ctx.repo, n: +num }).then(function (r) {
            var d = r.repository && r.repository.discussion;
            if (!d) throw new Error(t('讨论不存在'));
            draw(d);
          }).catch(function (e) { box.innerHTML = note(t('讨论打不开：') + errText(e)); });
        }
        root.querySelector('[data-no]').onclick = close;
        root.querySelector('[data-react]').onclick = function () {
          if (!did) return;
          var q = 'mutation($input:AddReactionInput!){addReaction(input:$input){reaction{content}}}';
          window.API.graphql(q, { input: { subjectId: did, content: 'THUMBS_UP' } })
            .then(function () { UI.toast(t('已点赞')); }).catch(function (e) { UI.toast(t('点赞失败：') + errText(e)); });
        };
        root.querySelector('[data-reply]').onclick = function () {
          if (!did) return;
          var b2 = '<div class="field"><label>' + esc(t('回复内容')) + '</label><textarea class="textarea" id="dr-body" style="min-height:160px"></textarea></div>';
          UI.sheet({ title: t('回复'), body: b2,
            foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('发送')) + '</button>',
            onMount: function (el, cl) {
              var r2 = document.getElementById('sheet-root');
              r2.querySelector('[data-no]').onclick = cl;
              r2.querySelector('[data-yes]').onclick = function () {
                var v = UI.$('#dr-body', el).value.trim();
                if (!v) return UI.toast(t('请填写内容'));
                var q = 'mutation($input:AddDiscussionCommentInput!){addDiscussionComment(input:$input){comment{id}}}';
                window.API.graphql(q, { input: { discussionId: did, body: v } }).then(function () {
                  cl(); UI.toast(t('已回复')); reload();
                }).catch(function (e) { UI.toast(t('回复失败：') + errText(e)); });
              };
            } });
        };
        reload();
      } });
  }

  function markAnswer(did, cid, onDone) {
    UI.confirm(t('标为答案'), t('把这条回复设为这个讨论的答案？需要仓库的写权限。'), t('设为答案')).then(function (yes) {
      if (!yes) return;
      var q = 'mutation($input:MarkDiscussionCommentAsAnswerInput!){markDiscussionCommentAsAnswer(input:$input){discussion{id}}}';
      window.API.graphql(q, { input: { id: cid } }).then(function () {
        UI.toast(t('已设为答案')); onDone();
      }).catch(function (e) { UI.toast(t('操作失败：') + errText(e)); });
    });
  }

  /* ==================================================================
   * 二、Insights 仓库数据（REST）
   * ================================================================== */
  P.insights = {
    title: function () { return t('仓库数据'); },
    render: function (ctx, host) {
      var F = full(ctx);
      host.innerHTML = head(t('仓库数据'), F) + '<div id="in-box"><div class="muted tiny">' + esc(t('加载中…')) + '</div></div>';
      var box = UI.$('#in-box', host);
      var paths = {
        views: '/repos/' + F + '/traffic/views', clones: '/repos/' + F + '/traffic/clones',
        participation: '/repos/' + F + '/stats/participation', activity: '/repos/' + F + '/stats/commit_activity',
        contributors: '/repos/' + F + '/stats/contributors', languages: '/repos/' + F + '/languages',
        sbom: '/repos/' + F + '/dependency-graph/sbom'
      };
      var keys = Object.keys(paths);
      return Promise.all(keys.map(function (k) {
        return window.API.get(paths[k]).then(function (r) { return r.data; }).catch(function () { return null; });
      })).then(function (vals) {
        var d = {}; keys.forEach(function (k, i) { d[k] = vals[i]; });
        var html = '';
        function bar(title, arr, field, color) {
          if (!arr || !arr.length) return '';
          var max = Math.max.apply(null, arr.map(function (x) { return +((field ? x[field] : x) || 0); })) || 1;
          var w = 100 / arr.length;
          return '<div class="card" style="padding:14px;margin-bottom:12px"><div style="font-weight:600;margin-bottom:10px">' + esc(title) + '</div>' +
            '<div style="display:flex;align-items:flex-end;height:90px;gap:2px">' + arr.slice(-30).map(function (x) {
              var v = +(field ? x[field] : x) || 0, h = Math.max(2, Math.round(v / max * 84));
              return '<div title="' + esc(v) + '" style="flex:1;height:' + h + 'px;background:' + (color || 'var(--accent)') + ';border-radius:3px 3px 0 0;opacity:.85"></div>';
            }).join('') + '</div><div class="tiny muted" style="margin-top:8px">' + esc(t('最近 ')) + Math.min(arr.length, 30) + esc(t(' 个采样 · 峰值 ')) + esc(max) + '</div></div>';
        }
        var v = d.views, c = d.clones;
        html += '<div class="set-group-title">' + esc(t('流量')) + '</div>';
        html += v ? '<div class="set-group">' +
          '<div class="card" style="padding:14px"><b>' + esc(t('近 14 天浏览')) + '</b><div style="font-size:24px;margin-top:6px">' + esc(v.count) + '</div>' +
          '<div class="tiny muted">' + esc(t('独立访客 ')) + esc(v.uniques) + '</div>' +
          bar(esc(t('每日浏览')), v.views, 'count', '#3482ff') + '</div></div>'
          : note(t('浏览量 / 克隆数只有仓库管理员能看（需要 push 权限），公开访客看不到。'));
        if (c) html += '<div class="card" style="padding:14px;margin-bottom:12px"><b>' + esc(t('近 14 天克隆')) + '</b>' +
          '<div style="font-size:24px;margin-top:6px">' + esc(c.count) + '</div><div class="tiny muted">' + esc(t('独立访客 ')) + esc(c.uniques) + '</div>' +
          bar(esc(t('每日克隆')), c.clones, 'count', '#34c759') + '</div>';
        html += '<div class="set-group-title">' + esc(t('提交活跃度')) + '</div>';
        if (d.participation) html += bar(t('近 52 周提交数'), d.participation.all, null, '#8b5cf6');
        if (d.activity) html += bar(t('近 52 周每周提交'), d.activity, 'total', '#ff7a1a');
        if (!d.participation && !d.activity) html += note(t('提交统计暂时取不到（GitHub 首次计算会返回 202，稍后重试即可）。'));
        html += '<div class="set-group-title">' + esc(t('贡献者 / 语言 / 依赖')) + '</div>';
        if (d.contributors && d.contributors.length) {
          html += '<div class="set-group">' + d.contributors.slice(0, 15).map(function (x) {
            var weeks = (x.weeks || []).reduce(function (a, w) { return a + (w.c || 0); }, 0);
            return row(esc((x.author && x.author.login) || '?'), esc(t('提交 ')) + esc(x.total) + ' · ' + esc(t('近一年 ')) + esc(weeks), '');
          }).join('') + '</div>';
        }
        if (d.languages) {
          var tot = Object.keys(d.languages).reduce(function (a, k) { return a + d.languages[k]; }, 0) || 1;
          html += '<div class="card" style="padding:14px;margin-bottom:12px"><b>' + esc(t('语言占比')) + '</b>' +
            Object.keys(d.languages).sort(function (a, b) { return d.languages[b] - d.languages[a]; }).slice(0, 8).map(function (k) {
              var pc = Math.round(d.languages[k] / tot * 100);
              return '<div style="margin-top:10px"><div class="tiny">' + esc(k) + ' · ' + pc + '%</div>' +
                '<div style="height:6px;background:var(--border-muted);border-radius:6px;margin-top:4px"><div style="width:' + pc + '%;height:6px;background:var(--accent);border-radius:6px"></div></div></div>';
            }).join('') + '</div>';
        }
        if (d.sbom) html += note(t('依赖图（SBOM）已取到：') + (d.sbom.name || '') + ' · ' + ((d.sbom.packages || []).length) + ' ' + t('个依赖包'));
        else html += note(t('依赖图 SBOM 需要仓库开启 Dependency graph 且有权限。'));
        html += '<div class="card" style="margin-top:12px"><button class="btn block" id="in-web">' + window.icon('link-external', 14) + ' ' + esc(t('在浏览器打开 Insights')) + '</button></div>';
        box.innerHTML = html;
        UI.$('#in-web', box).onclick = function () { openWeb(repoWeb(ctx, '/graphs/traffic')); };
      }).catch(function (e) { fail(box, e, t('仓库数据打不开')); });
    }
  };

  /* ==================================================================
   * 三、Security 安全告警（REST）
   * ================================================================== */
  P.security = {
    title: function () { return t('安全告警'); },
    render: function (ctx, host) {
      var F = full(ctx);
      host.innerHTML = head(t('安全告警'), F + ' · ' + t('漏洞 / 代码扫描 / 密钥泄露')) +
        segBar('se-seg', [{ key: 'dependabot', label: 'Dependabot' }, { key: 'code', label: t('代码扫描') }, { key: 'secret', label: t('密钥扫描') }], 'dependabot') +
        '<div id="se-list" style="margin-top:12px"></div>';
      var box = UI.$('#se-list', host), cur = 'dependabot';
      var EP = { dependabot: '/repos/' + F + '/dependabot/alerts', code: '/repos/' + F + '/code-scanning/alerts', secret: '/repos/' + F + '/secret-scanning/alerts' };
      function load() {
        box.innerHTML = '<div class="muted tiny">' + esc(t('加载中…')) + '</div>';
        return window.API.get(EP[cur], { per_page: 100, state: 'open' }).then(function (r) {
          var list = r.data || [];
          var one = function (a) {
            var title = a.security_advisory && a.security_advisory.summary ||
              (a.rule && (a.rule.description || a.rule.id)) ||
              (a.secret_type_display_name || a.secret_type) || ('#' + a.number);
            var sub = (a.state || '') + ' · ' + esc(shortDate(a.created_at)) +
              (a.severity ? ' · ' + esc(a.severity) : '') +
              (a.html_url ? ' · ' + esc(t('点开看详情')) : '');
            return row(esc(title), sub, 'data-al="' + esc(a.number) + '"');
          };
          box.innerHTML = rows(list, one, '当前没有未处理的' + ({ dependabot: 'Dependabot', code: '', secret: '' }[cur] || '') + '告警') +
            (list.length ? note(t('点一条可以把它标记为已忽略 / 已解决；公开仓库的部分告警接口只给管理员。')) : '');
          UI.$$('[data-al]', box).forEach(function (b) {
            b.onclick = function () { alertSheet(ctx, cur, b.getAttribute('data-al'), load); };
          });
        }).catch(function (e) { fail(box, e, t('告警取不到')); });
      }
      bindSeg(host, 'se-seg', function (v) { cur = v; load(); });
      return load();
    }
  };
  function alertSheet(ctx, kind, num, onDone) {
    var F = full(ctx), EP = { dependabot: '/repos/' + F + '/dependabot/alerts/', code: '/repos/' + F + '/code-scanning/alerts/', secret: '/repos/' + F + '/secret-scanning/alerts/' }[kind];
    UI.confirm(t('处理告警 #') + num, t('把这条告警标记为已忽略？不放心的话点取消，去网页端看完整详情。'), t('标记忽略'), true).then(function (yes) {
      if (!yes) return;
      var payload = kind === 'dependabot' ? { state: 'dismissed', dismissed_reason: 'no_bandwidth' }
        : kind === 'code' ? { state: 'dismissed', dismissed_reason: 'won_t_fix' }
        : { state: 'resolved', resolution: 'wont_fix' };
      window.API.patch(EP + num, payload).then(function () {
        UI.toast(t('已更新')); onDone();
      }).catch(function (e) { UI.toast(t('操作失败：') + errText(e) + t('（多半是没有管理员权限）')); });
    });
  }

  /* ==================================================================
   * 四、Projects 看板（GraphQL，只读）
   * ================================================================== */
  var PROJ_Q = 'query($o:String!,$r:String!){repository(owner:$o,name:$r){projectsV2(first:20){nodes{id number title shortDescription closed items(first:50){nodes{id content{__typename ... on Issue {title number state} ... on PullRequest {title number state} ... on DraftIssue {title}}}}}}}}';
  P.projects = {
    title: function () { return t('项目看板'); },
    render: function (ctx, host) {
      host.innerHTML = head(t('项目看板'), full(ctx) + ' · ' + t('只读浏览，完整拖拽到网页端')) + '<div id="pj-box"><div class="muted tiny">' + esc(t('加载中…')) + '</div></div>';
      var box = UI.$('#pj-box', host);
      return window.API.graphql(PROJ_Q, { o: ctx.owner, r: ctx.repo }).then(function (d) {
        var ps = (d.repository && d.repository.projectsV2 && d.repository.projectsV2.nodes) || [];
        box.innerHTML = rows(ps, function (p) {
          return row(esc(p.title || ('#' + p.number)), esc(t('条目 ')) + ((p.items && p.items.nodes) || []).length + (p.closed ? ' · ' + esc(t('已关闭')) : ''), 'data-pj="' + esc(p.number) + '"');
        }, '这个仓库还没有 Projects 看板');
        UI.$$('[data-pj]', box).forEach(function (b) {
          b.onclick = function () {
            var p = ps.filter(function (x) { return String(x.number) === b.getAttribute('data-pj'); })[0];
            if (!p) return;
            var items = (p.items && p.items.nodes) || [];
            UI.sheet({ title: p.title, body: rows(items, function (i) {
              var c = i.content || {}, ty = c.__typename || '';
              return row(esc(c.title || t('(无标题)')), esc(ty) + (c.number ? ' #' + esc(c.number) : '') + (c.state ? ' · ' + esc(c.state) : ''), '');
            }, '看板里还没有条目') + note(t('Projects 的字段、拖拽、自动化，GitHub 只在 GraphQL 里开放了有限读写；复杂操作建议去网页端。')),
            foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button><button class="btn primary" data-web>' + esc(t('在浏览器打开')) + '</button>',
            onMount: function () {
              var r = document.getElementById('sheet-root');
              r.querySelector('[data-no]').onclick = function () { UI.closeSheet(); };
              r.querySelector('[data-web]').onclick = function () { openWeb(repoWeb(ctx, '/projects/' + p.number)); };
            } });
          };
        });
      }).catch(function (e) { fail(box, e, t('看板打不开')); });
    }
  };

  /* ==================================================================
   * 五、仓库高级设置（分支保护 / Webhooks / Pages / Deploy keys / 变量）
   * ================================================================== */
  P.advanced = {
    title: function () { return t('高级设置'); },
    render: function (ctx, host) {
      var F = full(ctx);
      host.innerHTML = head(t('高级设置'), F) +
        segBar('ad-seg', [
          { key: 'branch', label: t('分支保护') }, { key: 'hooks', label: 'Webhooks' },
          { key: 'pages', label: 'Pages' }, { key: 'keys', label: t('部署密钥') }, { key: 'vars', label: t('变量与密钥') }
        ], 'branch') + '<div id="ad-box" style="margin-top:12px"></div>';
      var box = UI.$('#ad-box', host), cur = 'branch';
      var api = '/repos/' + F;
      function load() {
        box.innerHTML = '<div class="muted tiny">' + esc(t('加载中…')) + '</div>';
        if (cur === 'branch') return loadBranch(ctx, api, box);
        if (cur === 'hooks') return loadHooks(ctx, api, box, load);
        if (cur === 'pages') return loadPages(ctx, api, box, load);
        if (cur === 'keys') return loadKeys(ctx, api, box, load);
        return loadVars(ctx, api, box, load);
      }
      bindSeg(host, 'ad-seg', function (v) { cur = v; load(); });
      return load();
    }
  };
  function webBtn(box, label, url) {
    var b = UI.$('#ad-web', box);
    if (b) b.onclick = function () { openWeb(url); };
    return '<div class="card" style="margin-top:12px"><button class="btn block" id="ad-web">' + window.icon('link-external', 14) + ' ' + esc(label) + '</button></div>';
  }
  function loadBranch(ctx, api, box) {
    return window.API.get(api + '/branches/' + encodeURIComponent((ctx.query && ctx.query.b) || 'main')).catch(function () {
      return window.API.get(api);
    }).then(function (r) {
      var d = r.data || {}, name = d.name || ((ctx.query && ctx.query.b) || 'main'), prot = d.protected;
      return (prot ? window.API.get(api + '/branches/' + encodeURIComponent(name) + '/protection').then(function (x) { return x.data; }).catch(function () { return null; }) : Promise.resolve(null))
        .then(function (p) {
          var html = '<div class="set-group">' + row(esc(name), esc(prot ? t('已开启保护') : t('未开启保护')), '') + '</div>';
          if (p) {
            html += '<div class="set-group">' +
              row(t('合并前需要 PR 评审'), esc((p.required_pull_request_reviews && p.required_pull_request_reviews.required_approving_review_count) || 0) + ' ' + t('人'), '') +
              row(t('需要通过状态检查'), esc(p.required_status_checks ? t('是') : t('否')), '') +
              row(t('限制谁可以推送'), esc(p.restrictions ? t('是') : t('否')), '') +
              row(t('强制线性历史 / 禁止强推'), esc((p.required_linear_history || (p.allow_force_pushes && !p.allow_force_pushes.enabled)) ? t('是') : t('否')), '') + '</div>';
          }
          html += note(t('分支保护的完整规则（谁可以绕过、需要哪些检查）GitHub REST 只开放了部分读写，改规则建议去网页端，避免误把仓库锁死。'));
          html += webBtn(box, t('在浏览器打开分支保护'), repoWeb(ctx, '/settings/branches'));
          box.innerHTML = html;
          if (UI.$('#ad-web', box)) UI.$('#ad-web', box).onclick = function () { openWeb(repoWeb(ctx, '/settings/branches')); };
        });
    }).catch(function (e) { fail(box, e, t('分支信息取不到')); });
  }
  function loadHooks(ctx, api, box, reload) {
    return window.API.get(api + '/hooks', { per_page: 100 }).then(function (r) {
      var list = r.data || [];
      box.innerHTML = rows(list, function (h) {
        return row(esc((h.config && h.config.url) || ('#' + h.id)), esc(h.name) + ' · ' + esc((h.events || []).join(',')) + ' · ' + esc(h.active ? t('启用') : t('停用')), 'data-hk="' + esc(h.id) + '"');
      }, '还没有 Webhook') +
        '<button class="btn primary block mt12" id="hk-new">' + esc(t('添加 Webhook')) + '</button>' +
        note(t('点一条可以测试投递（ping）或删除。')) +
        webBtn(box, t('在浏览器打开 Webhooks'), repoWeb(ctx, '/settings/hooks'));
      UI.$$('[data-hk]', box).forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-hk');
          UI.menu(t('Webhook'), [{ icon: 'pulse', label: t('测试投递'), key: 'ping' }, { icon: 'trash', label: t('删除'), key: 'del' }]).then(function (k) {
            if (!k) return;
            if (k === 'ping') return window.API.post(api + '/hooks/' + id + '/pings', {}).then(function () { UI.toast(t('已发起测试投递')); }).catch(function (e) { UI.toast(t('失败：') + errText(e)); });
            UI.confirm(t('删除 Webhook'), t('删除后这个地址就不再收到推送事件。'), t('删除'), true).then(function (y) {
              if (!y) return;
              window.API.del(api + '/hooks/' + id).then(function () { UI.toast(t('已删除')); reload(); }).catch(function (e) { UI.toast(t('失败：') + errText(e)); });
            });
          });
        };
      });
      UI.$('#hk-new', box).onclick = function () {
        UI.sheet({ title: t('添加 Webhook'),
          body: '<div class="field"><label>' + esc(t('投递地址')) + '</label><input class="input" id="hk-url" placeholder="https://example.com/hook"></div>' +
            '<div class="field"><label>' + esc(t('事件')) + '</label>' + segBar('hk-ev', [{ key: 'push', label: 'push' }, { key: '*', label: t('全部') }], 'push') + '</div>',
          foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('添加')) + '</button>',
          onMount: function (el, close) {
            var r = document.getElementById('sheet-root'), ev = 'push';
            bindSeg(el, 'hk-ev', function (v) { ev = v; });
            r.querySelector('[data-no]').onclick = close;
            r.querySelector('[data-yes]').onclick = function () {
              var u = UI.$('#hk-url', el).value.trim();
              if (!/^https?:\/\//.test(u)) return UI.toast(t('请填完整的 http(s) 地址'));
              window.API.post(api + '/hooks', { name: 'web', active: true, events: ev === '*' ? ['*'] : [ev], config: { url: u, content_type: 'json', insecure_ssl: '0' } })
                .then(function () { close(); UI.toast(t('已添加')); reload(); })
                .catch(function (e) { UI.toast(t('添加失败：') + errText(e)); });
            };
          } });
      };
      if (UI.$('#ad-web', box)) UI.$('#ad-web', box).onclick = function () { openWeb(repoWeb(ctx, '/settings/hooks')); };
    }).catch(function (e) { fail(box, e, t('Webhooks 取不到')); });
  }
  function loadPages(ctx, api, box, reload) {
    return window.API.get(api + '/pages').then(function (r) {
      var d = r.data || {};
      box.innerHTML = '<div class="set-group">' +
        row(esc(d.html_url || t('未启用')), esc(d.status || '') + ' · ' + esc((d.source && (d.source.branch + '/' + (d.source.path || '/'))) || ''), '') + '</div>' +
        '<button class="btn block mt12" id="pg-del">' + esc(t('停用 Pages')) + '</button>' + webBtn(box, t('在浏览器打开 Pages'), repoWeb(ctx, '/settings/pages'));
      UI.$('#pg-del', box).onclick = function () {
        UI.confirm(t('停用 Pages'), t('站点会下线，仓库文件不受影响。'), t('停用'), true).then(function (y) {
          if (!y) return;
          window.API.del(api + '/pages').then(function () { UI.toast(t('已停用')); reload(); }).catch(function (e) { UI.toast(t('失败：') + errText(e)); });
        });
      };
      if (UI.$('#ad-web', box)) UI.$('#ad-web', box).onclick = function () { openWeb(repoWeb(ctx, '/settings/pages')); };
    }).catch(function () {
      box.innerHTML = note(t('这个仓库还没启用 GitHub Pages。')) +
        '<button class="btn primary block" id="pg-new">' + esc(t('启用 Pages')) + '</button>' + webBtn(box, t('在浏览器打开 Pages'), repoWeb(ctx, '/settings/pages'));
      UI.$('#pg-new', box).onclick = function () {
        window.API.post(api + '/pages', { source: { branch: (ctx.query && ctx.query.b) || 'main', path: '/' } })
          .then(function () { UI.toast(t('已启用')); reload(); }).catch(function (e) { UI.toast(t('启用失败：') + errText(e)); });
      };
      if (UI.$('#ad-web', box)) UI.$('#ad-web', box).onclick = function () { openWeb(repoWeb(ctx, '/settings/pages')); };
    });
  }
  function loadKeys(ctx, api, box, reload) {
    return window.API.get(api + '/keys', { per_page: 100 }).then(function (r) {
      var list = r.data || [];
      box.innerHTML = rows(list, function (k) {
        return row(esc(k.title || ('#' + k.id)), esc(k.read_only ? t('只读') : t('可写')) + ' · ' + esc(shortDate(k.created_at)), 'data-ky="' + esc(k.id) + '"');
      }, '还没有部署密钥') + '<button class="btn primary block mt12" id="ky-new">' + esc(t('添加部署密钥')) + '</button>' +
        note(t('点一条可以删除。公钥粘贴进来，私钥永远留在你自己机器上。')) + webBtn(box, t('在浏览器打开部署密钥'), repoWeb(ctx, '/settings/keys'));
      UI.$$('[data-ky]', box).forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-ky');
          UI.confirm(t('删除部署密钥'), t('删掉后用它拉取/推送的机器会立刻失效。'), t('删除'), true).then(function (y) {
            if (!y) return;
            window.API.del(api + '/keys/' + id).then(function () { UI.toast(t('已删除')); reload(); }).catch(function (e) { UI.toast(t('失败：') + errText(e)); });
          });
        };
      });
      UI.$('#ky-new', box).onclick = function () {
        UI.sheet({ title: t('添加部署密钥'),
          body: '<div class="field"><label>' + esc(t('名称')) + '</label><input class="input" id="ky-title"></div>' +
            '<div class="field"><label>' + esc(t('公钥')) + '</label><textarea class="textarea" id="ky-key" placeholder="ssh-ed25519 AAAA..."></textarea></div>',
          foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('添加')) + '</button>',
          onMount: function (el, close) {
            var r = document.getElementById('sheet-root');
            r.querySelector('[data-no]').onclick = close;
            r.querySelector('[data-yes]').onclick = function () {
              var ti = UI.$('#ky-title', el).value.trim(), kk = UI.$('#ky-key', el).value.trim();
              if (!ti || !kk) return UI.toast(t('名称和公钥都要填'));
              window.API.post(api + '/keys', { title: ti, key: kk, read_only: true })
                .then(function () { close(); UI.toast(t('已添加')); reload(); }).catch(function (e) { UI.toast(t('添加失败：') + errText(e)); });
            };
          } });
      };
      if (UI.$('#ad-web', box)) UI.$('#ad-web', box).onclick = function () { openWeb(repoWeb(ctx, '/settings/keys')); };
    }).catch(function (e) { fail(box, e, t('部署密钥取不到')); });
  }
  function loadVars(ctx, api, box, reload) {
    return Promise.all([
      window.API.get(api + '/actions/variables', { per_page: 100 }).then(function (r) { return r.data; }).catch(function () { return null; }),
      window.API.get(api + '/actions/secrets', { per_page: 100 }).then(function (r) { return r.data; }).catch(function () { return null; })
    ]).then(function (v) {
      var vars = (v[0] && v[0].variables) || v[0] || [], secs = (v[1] && v[1].secrets) || v[1] || [];
      var html = '<div class="set-group-title">' + esc(t('变量')) + ' (' + vars.length + ')</div>' +
        rows(vars, function (x) { return row(esc(x.name), esc(x.value || ''), 'data-vr="' + esc(x.name) + '"'); }, '还没有变量') +
        '<button class="btn primary block mt12" id="vr-new">' + esc(t('新建变量')) + '</button>' +
        '<div class="set-group-title" style="margin-top:16px">' + esc(t('密钥')) + ' (' + secs.length + ')</div>' +
        rows(secs, function (x) { return row(esc(x.name), esc(t('值不可读 · ')) + esc(shortDate(x.updated_at || x.created_at)), ''); }, '还没有密钥') +
        note(t('变量是明文，可以直接在 App 里增删改；密钥写入前要用仓库公钥加密（libsodium sealed box），WebView 里没有这个加密库，所以只给只读列表，去网页端改更安全。')) +
        webBtn(box, t('在浏览器打开 Secrets 与 Variables'), repoWeb(ctx, '/settings/secrets/actions'));
      box.innerHTML = html;
      UI.$$('[data-vr]', box).forEach(function (b) {
        b.onclick = function () {
          var n = b.getAttribute('data-vr');
          UI.menu(t('变量 ') + n, [{ icon: 'pencil', label: t('改值'), key: 'edit' }, { icon: 'trash', label: t('删除'), key: 'del' }]).then(function (k) {
            if (k === 'del') return UI.confirm(t('删除变量'), n, t('删除'), true).then(function (y) {
              if (!y) return;
              window.API.del(api + '/actions/variables/' + encodeURIComponent(n)).then(function () { UI.toast(t('已删除')); reload(); }).catch(function (e) { UI.toast(t('失败：') + errText(e)); });
            });
            if (k === 'edit') UI.sheet({ title: t('改变量'), body: '<div class="field"><label>' + esc(t('值')) + '</label><input class="input" id="vr-val"></div>',
              foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('保存')) + '</button>',
              onMount: function (el, close) {
                var r = document.getElementById('sheet-root');
                r.querySelector('[data-no]').onclick = close;
                r.querySelector('[data-yes]').onclick = function () {
                  window.API.patch(api + '/actions/variables/' + encodeURIComponent(n), { name: n, value: UI.$('#vr-val', el).value })
                    .then(function () { close(); UI.toast(t('已保存')); reload(); }).catch(function (e) { UI.toast(t('失败：') + errText(e)); });
                };
              } });
          });
        };
      });
      UI.$('#vr-new', box).onclick = function () {
        UI.sheet({ title: t('新建变量'),
          body: '<div class="field"><label>' + esc(t('名称')) + '</label><input class="input" id="vn-name"></div><div class="field"><label>' + esc(t('值')) + '</label><input class="input" id="vn-val"></div>',
          foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('添加')) + '</button>',
          onMount: function (el, close) {
            var r = document.getElementById('sheet-root');
            r.querySelector('[data-no]').onclick = close;
            r.querySelector('[data-yes]').onclick = function () {
              var n = UI.$('#vn-name', el).value.trim(), v = UI.$('#vn-val', el).value;
              if (!n) return UI.toast(t('请填名称'));
              window.API.post(api + '/actions/variables', { name: n, value: v })
                .then(function () { close(); UI.toast(t('已添加')); reload(); }).catch(function (e) { UI.toast(t('失败：') + errText(e)); });
            };
          } });
      };
      if (UI.$('#ad-web', box)) UI.$('#ad-web', box).onclick = function () { openWeb(repoWeb(ctx, '/settings/secrets/actions')); };
    });
  }

  /* ==================================================================
   * 六、仓库内代码搜索（REST）
   * ================================================================== */
  P.codesearch = {
    title: function () { return t('代码搜索'); },
    render: function (ctx, host) {
      var F = full(ctx);
      host.innerHTML = head(t('代码搜索'), F + ' · ' + t('走 GitHub 官方 /search/code，需要登录')) +
        '<div class="card" style="padding:12px"><div class="rowflex" style="gap:6px"><input class="input grow" id="cs-q" placeholder="' + esc(t('要找的代码，如 versionCode')) + '"><button class="btn primary" id="cs-go">' + window.icon('search', 14) + '</button></div></div>' +
        '<div id="cs-list" style="margin-top:12px"></div>';
      var box = UI.$('#cs-list', host);
      function search(q) {
        if (!q) return;
        box.innerHTML = '<div class="muted tiny">' + esc(t('搜索中…')) + '</div>';
        return window.API.get('/search/code', { q: q + ' repo:' + F, per_page: 50 }).then(function (r) {
          var items = (r.data && r.data.items) || [];
          box.innerHTML = note(t('共 ') + ((r.data && r.data.total_count) || 0) + t(' 条结果（代码搜索最多给前 1000 条）')) +
            rows(items, function (x) {
              return row(esc(x.name), esc(x.path) + ' · ' + esc((x.repository && x.repository.full_name) || F), 'data-cs="' + esc(x.path) + '"');
            }, '没找到匹配的代码');
          UI.$$('[data-cs]', box).forEach(function (b) {
            b.onclick = function () {
              var p = b.getAttribute('data-cs');
              window.Router.go('/' + F + '/blob/' + p.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent((ctx.query && ctx.query.b) || 'main'));
            };
          });
        }).catch(function (e) { fail(box, e, t('搜索失败')); });
      }
      UI.$('#cs-go', host).onclick = function () { search(UI.$('#cs-q', host).value.trim()); };
      UI.$('#cs-q', host).onkeydown = function (e) { if (e.key === 'Enter') search(this.value.trim()); };
      if (ctx.query && ctx.query.q) { UI.$('#cs-q', host).value = ctx.query.q; return search(ctx.query.q); }
      return Promise.resolve();
    }
  };

  /* ==================================================================
   * 七、Codespaces（REST）
   * ================================================================== */
  P.codespaces = {
    title: function () { return 'Codespaces'; },
    render: function (ctx, host) {
      var F = full(ctx);
      host.innerHTML = head('Codespaces', F + ' · ' + t('云端开发环境')) + '<div id="cp-box"><div class="muted tiny">' + esc(t('加载中…')) + '</div></div>';
      var box = UI.$('#cp-box', host);
      function load() {
        return window.API.get('/user/codespaces', { per_page: 100 }).then(function (r) {
          var all = r.data && r.data.codespaces || [];
          var list = all.filter(function (c) { return c.repository && c.repository.full_name === F; });
          box.innerHTML = rows(list, function (c) {
            return row(esc(c.display_name || c.name), esc(c.state || '') + ' · ' + esc((c.machine && c.machine.display_name) || '') + ' · ' + esc((c.git_status && c.git_status.ref) || ''), 'data-cp="' + esc(c.name) + '"');
          }, '这个仓库还没有 Codespace（显示的是当前账号的）') +
            '<button class="btn primary block mt12" id="cp-new">' + esc(t('新建 Codespace')) + '</button>' +
            note(t('Codespaces 是按分钟计费的付费功能，免费额度用完后会产生费用；创建前请确认自己账号的额度。')) +
            webBtn(box, t('在浏览器打开 Codespaces'), 'https://github.com/codespaces');
          UI.$$('[data-cp]', box).forEach(function (b) {
            b.onclick = function () {
              var n = b.getAttribute('data-cp');
              UI.menu(t('Codespace'), [
                { icon: 'play', label: t('启动'), key: 'start' }, { icon: 'square', label: t('停止'), key: 'stop' },
                { icon: 'link-external', label: t('在浏览器打开'), key: 'web' }, { icon: 'trash', label: t('删除'), key: 'del' }
              ]).then(function (k) {
                if (!k) return;
                if (k === 'web') return openWeb('https://github.com/codespaces');
                if (k === 'del') return UI.confirm(t('删除 Codespace'), n, t('删除'), true).then(function (y) {
                  if (!y) return;
                  window.API.del('/user/codespaces/' + encodeURIComponent(n)).then(function () { UI.toast(t('已删除')); load(); }).catch(function (e) { UI.toast(t('失败：') + errText(e)); });
                });
                window.API.post('/user/codespaces/' + encodeURIComponent(n) + '/' + k, {}).then(function () { UI.toast(k === 'start' ? t('已启动') : t('已停止')); load(); })
                  .catch(function (e) { UI.toast(t('失败：') + errText(e)); });
              });
            };
          });
          UI.$('#cp-new', box).onclick = function () {
            UI.sheet({ title: t('新建 Codespace'),
              body: '<div class="field"><label>' + esc(t('分支 / 标签')) + '</label><input class="input" id="cp-ref" value="' + esc((ctx.query && ctx.query.b) || 'main') + '"></div>' +
                '<div class="field"><label>' + esc(t('机器规格')) + '</label><input class="input" id="cp-mach" placeholder="' + esc(t('留空用默认')) + '"></div>',
              foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('创建')) + '</button>',
              onMount: function (el, close) {
                var r = document.getElementById('sheet-root');
                r.querySelector('[data-no]').onclick = close;
                r.querySelector('[data-yes]').onclick = function () {
                  UI.loading(true);
                  window.API.get('/repos/' + F).then(function (rr) {
                    var payload = { repository_id: rr.data.id, ref: UI.$('#cp-ref', el).value.trim() || undefined };
                    var m = UI.$('#cp-mach', el).value.trim(); if (m) payload.machine = m;
                    return window.API.post('/user/codespaces', payload);
                  }).then(function () { UI.loading(false); close(); UI.toast(t('已创建')); load(); })
                    .catch(function (e) { UI.loading(false); UI.toast(t('创建失败：') + errText(e)); });
                };
              } });
          };
          if (UI.$('#ad-web', box)) UI.$('#ad-web', box).onclick = function () { openWeb('https://github.com/codespaces'); };
        }).catch(function (e) { fail(box, e, 'Codespaces 取不到'); });
      }
      return load();
    }
  };

  /* ==================================================================
   * 八、Copilot / 会话 / 通知推送：没公开接口的，把话说清楚
   * ================================================================== */
  function infoPage(cfg) {
    return { title: function () { return t(cfg.title); }, render: function (ctx, host) {
      host.innerHTML = head(cfg.title, cfg.sub) +
        cfg.blocks.map(function (b) {
          return '<div class="card" style="padding:14px;margin-bottom:12px"><div style="font-weight:600">' + esc(b[0]) + '</div>' +
            '<div class="tiny muted" style="margin-top:6px;line-height:1.7">' + esc(b[1]) + '</div></div>';
        }).join('') +
        '<div id="if-foot"></div>' +
        '<div class="card" style="margin-top:12px"><button class="btn block" id="if-web">' + window.icon('link-external', 14) + ' ' + esc(cfg.webLabel) + '</button></div>';
      UI.$('#if-web', host).onclick = function () { openWeb(cfg.web(ctx)); };
      if (cfg.mount) cfg.mount(ctx, host);
    } };
  }
  P.copilot = infoPage({
    title: 'Copilot', sub: t('官方 App 主打的 AI 能力'), webLabel: t('在浏览器打开 Copilot'), web: function () { return 'https://github.com/copilot'; },
    blocks: [
      ['Copilot Chat', t('在官方 App 里用自然语言问代码、解释陌生仓库、直接开 PR。GitHub 没有给第三方客户端开放这套对话接口，所以这里不做假按钮。')],
      ['把 Issue 指派给 Copilot', t('官方 App 能把一个 Issue 交给 Copilot 自动写出 PR。这走的是 GitHub 内部接口，需要 Copilot 订阅，公开 API 里没有。')],
      ['Copilot 代码评审', t('让 Copilot 先审一遍 PR 再给人看，同样是官方 App / 官网侧的能力。')],
      [t('能做的是什么'), t('你的软件已经有 TOTP 两步验证、设备码登录、整页翻译、应用库自动感知新版；这些不依赖 Copilot，照常能用。')]
    ]
  });
  P.sessions = infoPage({
    title: t('安全与会话'), sub: t('设备锁 / 会话管理'), webLabel: t('在浏览器打开会话管理'), web: function () { return 'https://github.com/settings/sessions'; },
    blocks: [
      [t('官方 App 的指纹 / 人脸解锁'), t('现在用系统 BiometricPrompt：对话框叠在 githup 自己身上，图标是本 App，不会在最近任务里多一张「设置」卡。允许系统开放给第三方的指纹 / 人脸（BIOMETRIC_WEAK），也支持 PIN / 图案 / 密码兜底。App 碰不到也存不了任何生物特征。')],
      [t('小米 / 红米 / 一加 / OPPO / 真我 / 红魔 / 魅族 的人脸怎么用'), t('这几家的 2D 人脸几乎都只注册给「系统锁屏」，不进第三方 App 的 BiometricPrompt 列表 —— 这是厂商框架策略，需要厂商签名权限或私有 SDK，App 强开不了，反射隐藏接口也做不到稳定。所以锁屏遮罩上常驻第二颗「用系统锁屏验证（人脸）」按钮：它拉起系统自己的锁屏验证界面，厂商人脸 / 指纹 / 密码在那里全部可用。代价是图标显示「设置」、最近任务多一张卡，但遮罩加切回前台复查保证绕不过去。软件会先探测本机有没有给第三方开放的生物，没有就自动落到这条通道。')],
      [t('远程登出会话'), t('GitHub 没有公开管理已登录会话的 REST 接口（那是官网设置页的内部能力），所以这里只给网页端入口，不摆点了必然 404 的假按钮。')],
      [t('本机退出登录'), t('在「我的」里切账号 / 退出，令牌存在本机 AndroidKeyStore 加密区，不会留在这台设备之外。')]
    ],
    mount: function (ctx, host) {
      var nb = window.NativeBridge || {}, secure = false;
      try { secure = !!(nb.isDeviceSecure && nb.isDeviceSecure()); } catch (e) {}
      var on = window.Store.get('deviceLock') === 'on';
      var box = UI.$('#if-foot', host);
      if (!secure) { box.innerHTML = note(t('这台设备没设系统锁屏，先去系统设置里设一个 PIN / 图案 / 指纹，才能开设备锁。')); return; }
      box.innerHTML = '<div class="set-group"><button class="set-row" id="dl-row"><span class="k grow" style="text-align:left"><b>' + esc(t('打开 App 要先验证')) + '</b>' +
        '<span class="set-sub">' + esc(on ? t('已开启') : t('已关闭')) + '</span></span>' +
        '<span class="switch' + (on ? ' on' : '') + '"><span class="knob"></span></span></button></div>';
      UI.$('#dl-row', box).onclick = function () {
        var now = window.Store.get('deviceLock') !== 'on';
        window.Store.set('deviceLock', now ? 'on' : 'off');
        syncLock(now);   // 开则盖遮罩并立刻弹验证，关则撤遮罩
        UI.toast(now ? t('已开启，打开或切回来都要先验证') : t('已关闭'));
        window.Router.reload();
      };
    }
  });
  P.notifpush = infoPage({
    title: t('通知推送'), sub: t('有人 @ 你时怎么知道'), webLabel: t('在浏览器打开通知设置'), web: function () { return 'https://github.com/settings/notifications'; },
    blocks: [
      [t('官方 App 的真推送'), t('官方 App 靠 GitHub 自己的服务器 + 系统推送通道把消息推到手机。GitHub 不向第三方客户端推事件，Webhook 也要你有自己的服务器 —— 而你要求这套软件不能增添任何服务器，所以做不了"秒级真推送"。')],
      [t('你软件现在怎么做的'), t('已有的 15 分钟后台链：开机 / 覆盖安装 / 回前台自动续上，问一次 /notifications，发现新通知就写角标并发系统通知；应用库那边还带 ETag 条件请求，304 不耗配额。灭屏、锁屏时也会跑，只是 Doze 和部分 ROM 可能推迟。')],
      [t('想更及时'), t('给 App 通知权限、别把它加进省电白名单的反面（别冻结它），回前台会立刻补一次。要真·秒级就得自建服务器，跟"不加服务器"冲突。')]
    ]
  });

  /* ==================================================================
   * 九、PR 里直接改文件（REST）
   * ================================================================== */
  function editPRFiles(full, n, it) {
    var api = '/repos/' + full;
    UI.loading(true);
    window.API.get(api + '/pulls/' + n + '/files', { per_page: 100 }).then(function (r) {
      UI.loading(false);
      var files = r.data || [];
      UI.sheet({ title: t('编辑 PR 里的文件'), full: true,
        body: rows(files, function (f) {
          return row(esc(f.filename), esc(f.status) + ' · +' + esc(f.additions) + ' -' + esc(f.deletions), 'data-ef="' + esc(f.filename) + '"');
        }, '这个 PR 没有改动文件') + note(t('选一个文件改内容，会直接提交到 PR 的来源分支。没有写权限时 GitHub 会拒绝。')),
        foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button>',
        onMount: function (bodyEl, close) {
          var root = document.getElementById('sheet-root');
          root.querySelector('[data-no]').onclick = close;
          UI.$$('[data-ef]', bodyEl).forEach(function (b) {
            b.onclick = function () { editOne(full, it, b.getAttribute('data-ef')); };
          });
        } });
    }).catch(function (e) { UI.loading(false); UI.toast(t('取文件失败：') + errText(e)); });
  }
  function editOne(full, it, path) {
    var headRepo = (it && it.head && it.head.repo && it.head.repo.full_name) || full;
    var branch = (it && it.head && it.head.ref) || 'main';
    var ep = '/repos/' + headRepo + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
    UI.loading(true);
    window.API.get(ep, { ref: branch }).then(function (r) {
      UI.loading(false);
      var d = r.data || {}, text = unb64(d.content || '');
      UI.sheet({ title: path, full: true,
        body: '<div class="field"><label>' + esc(t('提交说明')) + '</label><input class="input" id="ef-msg" value="Update ' + esc(path) + '"></div>' +
          '<div class="field"><label>' + esc(t('文件内容')) + '</label><textarea class="textarea" id="ef-txt" style="min-height:340px;font-family:monospace;font-size:12px"></textarea></div>' +
          note(t('提交到 ') + headRepo + ':' + branch),
        foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('提交修改')) + '</button>',
        onMount: function (el, close) {
          var root = document.getElementById('sheet-root');
          UI.$('#ef-txt', el).value = text;
          root.querySelector('[data-no]').onclick = close;
          root.querySelector('[data-yes]').onclick = function () {
            var payload = { message: UI.$('#ef-msg', el).value.trim() || 'Update ' + path,
              content: b64utf8(UI.$('#ef-txt', el).value), sha: d.sha, branch: branch };
            UI.loading(true);
            window.API.put(ep, payload).then(function () {
              UI.loading(false); close(); UI.toast(t('已提交到 ') + branch);
            }).catch(function (e) { UI.loading(false); UI.toast(t('提交失败：') + errText(e)); });
          };
        } });
    }).catch(function (e) { UI.loading(false); UI.toast(t('读文件失败：') + errText(e)); });
  }

  /* ==================================================================
   * 十、设备锁（指纹 / 人脸 / 设备凭据 + 防绕过遮罩）
   *
   * 之前只在 JS 加载时调一次 confirmDeviceCredential()，切后台再回来
   * 就不验了；而且那是个系统「设置」Activity，最近任务里多一张白卡，
   * 点回 githup 那张卡就直接进来了。现在：
   *   · 开关/验证状态全在原生内存，MainActivity 每次 onResume 都复查；
   *   · 未验证时前端盖一层全屏遮罩，验证成功由原生回调 OnDeviceUnlocked 撤；
   *   · 取消/失败遮罩不撤，点「验证」可重来。
   * ================================================================== */
  function lockCapabilityText() {
    var cap = '';
    try { if (window.NativeBridge && window.NativeBridge.biometricCapability)
      cap = window.NativeBridge.biometricCapability(); } catch (e) {}
    if (cap === 'strong') return t('本机有可给应用使用的指纹 / 强生物识别');
    if (cap === 'weak') return t('本机有可给应用使用的生物识别');
    if (cap === 'none') return t('本机的指纹 / 人脸只给系统锁屏用，请点下面第二颗按钮');
    return t('点第二颗按钮可用系统锁屏的人脸 / 指纹');
  }
  function showLockMask() {
    if (document.getElementById('dl-mask')) return;
    var d = document.createElement('div');
    d.id = 'dl-mask';
    d.setAttribute('style', 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;' +
      'background:#000;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;padding:24px');
    d.innerHTML = '<div style="font-size:22px;font-weight:600">' + esc(t('githup')) + '</div>' +
      '<div class="tiny muted" style="text-align:center;line-height:1.6">' + esc(t('验证后继续使用该应用')) + '</div>' +
      '<div class="tiny muted" id="dl-cap" style="text-align:center;line-height:1.6;max-width:300px">' +
      esc(lockCapabilityText()) + '</div>' +
      '<button class="btn primary" id="dl-retry" style="margin-top:10px">' + esc(t('验证')) + '</button>' +
      '<button class="btn" id="dl-system">' + esc(t('用系统锁屏验证（人脸）')) + '</button>' +
      '<div class="tiny muted" style="text-align:center;line-height:1.6;max-width:300px;margin-top:4px">' +
      esc(t('小米 / 红米 / 一加 / OPPO / 真我 / 红魔 / 魅族 的人脸通常只在系统锁屏里可用，点上面这颗就能用。')) +
      '</div>';
    document.body.appendChild(d);
    var rb = document.getElementById('dl-retry');
    if (rb) rb.onclick = function () {
      try { if (window.NativeBridge && window.NativeBridge.confirmDeviceCredential) window.NativeBridge.confirmDeviceCredential(); }
      catch (e) {}
    };
    var sb = document.getElementById('dl-system');
    if (sb) sb.onclick = function () {
      try { if (window.NativeBridge && window.NativeBridge.confirmSystemLock) window.NativeBridge.confirmSystemLock();
            else if (window.NativeBridge && window.NativeBridge.confirmDeviceCredential) window.NativeBridge.confirmDeviceCredential(); }
      catch (e) {}
    };
  }
  window.OnDeviceUnlocked = function () {
    var d = document.getElementById('dl-mask');
    if (d && d.parentNode) d.parentNode.removeChild(d);
  };
  function syncLock(on) {
    try { if (window.NativeBridge && window.NativeBridge.setDeviceLock) window.NativeBridge.setDeviceLock(on); }
    catch (e) {}
    if (on) showLockMask(); else window.OnDeviceUnlocked();
  }
  try {
    if (window.Store && window.Store.get('deviceLock') === 'on') syncLock(true);
  } catch (e) {}

  window.Extras = { editPRFiles: editPRFiles, openWeb: openWeb, fail: fail, note: note };
})();
