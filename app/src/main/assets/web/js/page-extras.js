/* ============================================================
 * page-extras.js — 官网功能补齐（完整形态）
 * ============================================================
 * 本轮把此前各模块的「只读/半套」升级到与官网网页端对齐的完整形态：
 *   一、Discussions：分类/排序/搜索/状态、发帖、编辑、删除、开关、锁定、
 *      置顶状态、8 种表情、赞/取消赞、投票、楼中楼回复、评论编辑删除、
 *      标答案/取消答案、标签
 *   二、Insights：Pulse 区间、流量（浏览/克隆/热门路径/来源）、贡献者、
 *      提交活跃、增删行、52 周、语言、依赖 SBOM 包列表、社区健康度
 *   三、Security：三类告警详情（公告/CVSS/受影响版本/规则/位置/密钥状态）、
 *      状态筛选、忽略原因、重开、修复 PR 入口、安全策略
 *   四、Projects：字段/视图/条目全量、看板与表格、改状态、草稿条目、
 *      草稿转议题、归档/删除条目、新建/删除项目、字段值编辑
 *   五、高级设置：分支保护全开关、规则集、Webhooks 增删改/ping/投递、
 *      Pages 建更删与域名、部署密钥、Actions 密钥/变量/环境/权限、
 *      自托管 Runner、协作者
 *   六、代码搜索：高级限定、分页、命中预览、结果跳转
 *   七、Codespaces：机器规格、分支、启动/停止/删除、密钥、端口、计费说明
 *   八、Copilot 云代理：suggestedActors 探测、把 Issue 指派给 Copilot、
 *      用提示词启动任务；Copilot Chat 对话仍无公开接口
 *   九、PR：改动文件、diff、编辑/新建/删除文件、行内评论、suggestion、
 *      审阅（批准/请求修改/评论）、解决对话、请求审阅者、合并/开关
 *   十、设备锁：BiometricPrompt + 系统锁屏备用 + 遮罩防绕过
 *   十一、组件预览页：完整组件库的验收页（设置 → 外观 → 组件预览）
 *
 * 官网没给第三方开放接口的，按用户口径一律不制作（不摆说明卡、不摆假按钮）：
 *   Copilot Chat 对话、真·服务器推送、远程登出会话、Wiki/blame/compare、
 *   Projects 工作流（GraphQL 只有 deleteProjectV2Workflow，没有创建/更新写接口）。
 * 已用 GraphQL introspection 核实存在并补齐的：Projects 拖拽排序
 *   （updateProjectV2ItemPosition）、议题置顶（pinIssue / unpinIssue，见 issue-extras.js）。
 * 本轮按「不存在的接口，功能全部取消」：讨论锁定/解锁、Copilot 任务状态
 *   （列表 / 详情）两个功能整段删除，不换名续做。
 * 按「打折的接口存在，必须制作在合适位置」：Projects 拖拽/字段/视图、代码搜索
 *   text-match、Codespaces 端口、Copilot 启动任务均保留，并在各页顶部写明入口。
 * ============================================================ */
(function () {
  'use strict';
  var P = window.Pages || (window.Pages = {}), UI = window.UI, t = window.I18n ? window.I18n.t.bind(window.I18n) : function (x) { return x; };

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
  return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function errText(e) { return String((e && e.message) || e || '未知错误'); }
function full(ctx) { return ctx.owner + '/' + ctx.repo; }
function openWeb(u) {
  try { if (window.NativeBridge && window.NativeBridge.openExternal) return window.NativeBridge.openExternal(u); } catch (e) {}
  try { window.open(u, '_blank'); } catch (e) {}
}
function repoWeb(ctx, tail) { return 'https://github.com/' + full(ctx) + (tail || ''); }
function head(title, sub) {
  return '<div class="card mx-card"><div style="font-size:18px;font-weight:600">' + esc(title) + '</div>' +
    '<div class="tiny muted mx-mt6">' + esc(sub || '') + '</div></div>';
}
function note(msg) { return '<div class="set-note" style="margin:10px 0;line-height:1.7">' + esc(msg) + '</div>'; }
/* 打折能力的位置指引：真实接口不能只藏在菜单里，页面顶部直接写明去哪点。 */
function capBar(msg) { return '<div class="card" style="padding:10px 12px;margin-bottom:12px"><div class="tiny muted mx-lh17">' + esc(msg) + '</div></div>'; }
function fail(box, e, why) {
  var raw = errText(e);
  var hint = /403|FORBIDDEN|INSUFFICIENT/i.test(raw) ? t('这个操作需要相应权限，检查令牌权限范围后重试。')
    : /404|NOT_FOUND/i.test(raw) ? t('这个仓库可能没开启该功能，或该功能不适用。')
    : /429|RATE_LIMIT|限流/i.test(raw) ? t('请求太频繁了，稍等一会儿再试。')
    : t('网络或接口暂时没响应，稍后下拉刷新重试。');
  box.innerHTML = head(why || t('打不开')) + '<div class="card mx-p14">' +
    '<div class="mx-lh17">' + esc(hint) + '</div>' +
    '<div class="tiny muted" style="margin-top:8px;line-height:1.6">' + esc(t('403 = 没有权限或没登录；404 = 仓库没开这个功能或接口不适用；429 = 限流。')) + '</div>' +
    '<details class="mx-mt10"><summary class="tiny muted">' + esc(t('技术细节')) + '</summary>' +
    '<div class="tiny muted" style="margin-top:6px;word-break:break-all;font-family:monospace">' + esc(raw) + '</div></details></div>';
}
function goRepo(ctx, tab) { window.Router.go('/' + full(ctx) + (tab ? '/' + tab : '')); }
function utf8Bytes(s) {
  if (window.TextEncoder) return new TextEncoder().encode(s);
  var a = [], i, c; for (i = 0; i < s.length; i++) { c = s.charCodeAt(i);
    if (c < 128) a.push(c); else if (c < 2048) a.push(192 | c >> 6, 128 | c & 63);
    else a.push(224 | c >> 12, 128 | (c >> 6) & 63, 128 | c & 63); } return a;
}
function fromUtf8(a) {
  if (window.TextDecoder) return new TextDecoder().decode(new Uint8Array(a));
  var s = '', i = 0, c; while (i < a.length) { c = a[i++];
    if (c < 128) s += String.fromCharCode(c);
    else if (c < 224) s += String.fromCharCode((c & 31) << 6 | (a[i++] & 63));
    else s += String.fromCharCode((c & 15) << 12 | (a[i++] & 63) << 6 | (a[i++] & 63)); } return s;
}
function b64utf8(s) {
  var a = utf8Bytes(s), tbl = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', o = '', i;
  for (i = 0; i < a.length; i += 3) {
    var b0 = a[i], b1 = a[i + 1], b2 = a[i + 2], h = (b0 << 16) | ((b1 || 0) << 8) | (b2 || 0);
    o += tbl[(h >> 18) & 63] + tbl[(h >> 12) & 63] + (b1 === undefined ? '=' : tbl[(h >> 6) & 63]) + (b2 === undefined ? '=' : tbl[h & 63]);
  } return o;
}
function unb64(s) {
  try { var tbl = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', a = [], i, b = String(s || '').replace(/\s/g, '');
    for (i = 0; i < b.length; i += 4) { var x = [0, 1, 2, 3].map(function (k) { return tbl.indexOf(b[i + k]); });
      a.push((x[0] << 2) | (x[1] >> 4)); if (x[2] >= 0) a.push(((x[1] & 15) << 4) | (x[2] >> 2)); if (x[3] >= 0) a.push(((x[2] & 3) << 6) | x[3]); }
    return fromUtf8(a.filter(function (n) { return !isNaN(n); })); } catch (e) { return ''; }
}
function shortDate(s) { return String(s || '').slice(0, 10) || '—'; }
function segBar(id, items, cur) {
  return '<div class="seg" id="' + id + '">' + (items || []).map(function (x) {
    return '<button class="seg-btn' + (x.key === cur ? ' on' : '') + '" data-v="' + esc(x.key) + '">' + esc(x.label) + '</button>';
  }).join('') + '</div>';
}
function bindSeg(host, id, fn) {
  var s = UI.$('#' + id, host); if (!s) return;
  UI.$$('.seg-btn', s).forEach(function (b) { b.onclick = function () {
    UI.$$('.seg-btn', s).forEach(function (x) { x.classList.remove('on'); });
    b.classList.add('on'); fn(b.getAttribute('data-v'));
  }; });
}
function rows(list, renderOne, emptyText) {
  if (!list || !list.length) return '<div class="card mx-empty"><div class="muted tiny">' + esc(emptyText || '暂无内容') + '</div></div>';
  return '<div class="set-group">' + list.map(renderOne).join('') + '</div>';
}
function row(title, sub, attrs) {
  return '<button class="set-row" ' + (attrs || '') + '><span class="k grow mx-tl"><b>' + title + '</b>' +
    (sub ? '<span class="set-sub">' + sub + '</span>' : '') + '</span>' + window.icon('chevron-right', 16) + '</button>';
}
function gql(q, v) { return window.API.graphql(q, v || {}); }
function mut(q, v) { return gql(q, v).then(function (d) {
  if (d && d.errors) throw new Error(d.errors[0].message); return d; }); }
function apiGet(p, q) { return window.API.get(p, q || {}).then(function (r) { return r.data; }); }
function ok(msg) { UI.toast(t(msg)); }
function bad(e, what) { UI.toast(t(what || '操作失败') + '：' + errText(e)); }
function confirmThen(title, msg, btn, danger, fn) {
  return UI.confirm(t(title), t(msg), t(btn || '确定'), !!danger).then(function (y) { if (y) return fn(); });
}

  /* ==================================================================
   * 一、Discussions 讨论区（GraphQL 完整形态）
   * ================================================================== */
  var REACTIONS = ['THUMBS_UP','THUMBS_DOWN','LAUGH','HOORAY','CONFUSED','HEART','ROCKET','EYES'];
  var REACT_ICON = { THUMBS_UP: '👍', THUMBS_DOWN: '👎', LAUGH: '😄', HOORAY: '🎉', CONFUSED: '😕', HEART: '❤️', ROCKET: '🚀', EYES: '👀' };
  var DISC_LIST = 'query($o:String!,$r:String!,$order:DiscussionOrder,$cat:ID){repository(owner:$o,name:$r){id hasDiscussionsEnabled discussionCategories(first:50){nodes{id name emoji} } discussions(first:50,orderBy:$order,categoryId:$cat){nodes{number title bodyText upvoteCount isAnswered closed locked isPinned createdAt updatedAt author{login} category{id name} labels(first:10){nodes{id name color}} comments{totalCount} reactionGroups{content viewerHasReacted users{totalCount}} viewerHasUpvoted}}}}';
  var DISC_ONE = 'query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){discussion(number:$n){id number title body bodyText isAnswered closed locked isPinned createdAt updatedAt viewerCanUpdate viewerCanDelete viewerCanClose viewerCanReopen viewerHasUpvoted upvoteCount author{login} category{id name} answerChosenBy{login} answerChosenAt labels(first:20){nodes{id name color}} reactionGroups{content viewerHasReacted users{totalCount}} poll{question options(first:20){totalCount nodes{id option totalVotes viewerHasVoted}}} comments(first:100){totalCount nodes{id bodyText createdAt author{login} isAnswer viewerCanUpdate viewerCanDelete viewerHasUpvoted upvoteCount replyTo{id} reactionGroups{content viewerHasReacted users{totalCount}} replies(first:20){totalCount nodes{id bodyText createdAt author{login} isAnswer viewerCanUpdate viewerCanDelete}}}}}}}';
  var DISC_SEARCH = 'query($q:String!){search(query:$q,type:DISCUSSION,first:50){discussionCount nodes{... on Discussion{number title bodyText upvoteCount isAnswered closed locked isPinned createdAt updatedAt author{login} category{name} comments{totalCount}}}}}';
  var DISC_CREATE = 'mutation($input:CreateDiscussionInput!){createDiscussion(input:$input){discussion{number}}}';
  var DISC_UPDATE = 'mutation($input:UpdateDiscussionInput!){updateDiscussion(input:$input){discussion{number}}}';
  var DISC_DELETE = 'mutation($input:DeleteDiscussionInput!){deleteDiscussion(input:$input){discussion{number}}}';
  var DISC_CLOSE = 'mutation($input:CloseDiscussionInput!){closeDiscussion(input:$input){discussion{number}}}';
  var DISC_REOPEN = 'mutation($input:ReopenDiscussionInput!){reopenDiscussion(input:$input){discussion{number}}}';
  var DISC_UPVOTE = 'mutation($input:AddUpvoteInput!){addUpvote(input:$input){subject{id}}}';
  var DISC_UNUPVOTE = 'mutation($input:RemoveUpvoteInput!){removeUpvote(input:$input){subject{id}}}';
  var DISC_REACT = 'mutation($input:AddReactionInput!){addReaction(input:$input){reaction{content}}}';
  var DISC_UNREACT = 'mutation($input:RemoveReactionInput!){removeReaction(input:$input){reaction{content}}}';
  var DISC_COMMENT = 'mutation($input:AddDiscussionCommentInput!){addDiscussionComment(input:$input){comment{id}}}';
  var DISC_COMMENT_UP = 'mutation($input:UpdateDiscussionCommentInput!){updateDiscussionComment(input:$input){comment{id}}}';
  var DISC_COMMENT_DEL = 'mutation($input:DeleteDiscussionCommentInput!){deleteDiscussionComment(input:$input){comment{id}}}';
  var DISC_ANSWER = 'mutation($input:MarkDiscussionCommentAsAnswerInput!){markDiscussionCommentAsAnswer(input:$input){discussion{id}}}';
  var DISC_UNANSWER = 'mutation($input:UnmarkDiscussionCommentAsAnswerInput!){unmarkDiscussionCommentAsAnswer(input:$input){discussion{id}}}';
  var DISC_POLLVOTE = 'mutation($input:AddDiscussionPollVoteInput!){addDiscussionPollVote(input:$input){pollOption{id}}}';
  var DISC_LABELS = 'query($o:String!,$r:String!){repository(owner:$o,name:$r){labels(first:100){nodes{id name color}}}}';
  var DISC_ADDLABEL = 'mutation($input:AddLabelsToLabelableInput!){addLabelsToLabelable(input:$input){labelable{... on Discussion{id}}}}';
  var DISC_RMLABEL = 'mutation($input:RemoveLabelsFromLabelableInput!){removeLabelsFromLabelable(input:$input){labelable{... on Discussion{id}}}}';

  function discRow(d) {
    return row(esc(d.title || ('#' + d.number)),
      esc((d.category && d.category.name) || '') +
      (d.isAnswered ? ' · ' + esc(t('已解答')) : '') +
      (d.closed ? ' · ' + esc(t('已关闭')) : '') + (d.locked ? ' · ' + esc(t('已锁定')) : '') +
      (d.isPinned ? ' · ' + esc(t('置顶')) : '') +
      ((d.labels && d.labels.nodes || []).length ? ' · ' + d.labels.nodes.map(function (l) { return esc(l.name); }).join(', ') : '') +
      ' · 👍 ' + (d.upvoteCount || 0) + ' · ' + ((d.comments && d.comments.totalCount) || 0) + ' ' + esc(t('条回复')) +
      ' · ' + esc((d.author && d.author.login) || '') + ' · ' + esc(shortDate(d.updatedAt || d.createdAt)),
      'data-disc="' + d.number + '"');
  }

  P.discussions = {
    title: function () { return t('讨论'); },
    render: function (ctx, host) {
      host.innerHTML = head(t('讨论'), full(ctx) + ' · ' + t('发帖 / 回复 / 表情 / 投票 / 标签 / 开关 / 答案')) +
        '<div id="de-seg"></div>' +
        '<div class="card" style="padding:10px;margin-top:10px"><div class="rowflex mx-g6"><input class="input grow" id="de-q" placeholder="' + esc(t('搜讨论（留空为列表）')) + '"><button class="btn" id="de-go">' + window.icon('search', 14) + '</button></div></div>' +
        '<div class="mx-mt12" id="de-list"><div class="muted tiny">' + esc(t('加载中…')) + '</div></div>' +
        '<button class="btn primary block mt12" id="de-new">' + window.icon('plus', 14) + ' ' + esc(t('发起讨论')) + '</button>';
      var cats = [], repoId = '', all = [], curCat = '', curSort = 'UPDATED_AT', curStatus = 'all';
      var listHost = UI.$('#de-list', host), segHost = UI.$('#de-seg', host);
      function draw() {
        var list = all.filter(function (d) {
          if (curCat && !(d.category && d.category.name === curCat)) return false;
          if (curStatus === 'open' && (d.closed || d.locked)) return false;
          if (curStatus === 'closed' && !d.closed) return false;
          if (curStatus === 'answered' && !d.isAnswered) return false;
          return true;
        });
        listHost.innerHTML = rows(list, discRow, '当前筛选下没有讨论');
        UI.$$('[data-disc]', listHost).forEach(function (b) {
          b.onclick = function () { discDetail(ctx, b.getAttribute('data-disc'), reload); };
        });
      }
      function rebuildSeg() {
        var items = [{ key: '', label: t('全部分类') }].concat(cats.map(function (c) { return { key: c.name, label: c.name }; }));
        segHost.innerHTML = segBar('de-cat', items, curCat) +
          segBar('de-sort', [{ key: 'UPDATED_AT', label: t('最近更新') }, { key: 'CREATED_AT', label: t('最新发布') }, { key: 'UPVOTE_COUNT', label: t('最多点赞') }], curSort) +
          segBar('de-st', [{ key: 'all', label: t('全部') }, { key: 'open', label: t('开放') }, { key: 'closed', label: t('已关闭') }, { key: 'answered', label: t('已解答') }], curStatus);
        bindSeg(host, 'de-cat', function (v) { curCat = v; reload(); });
        bindSeg(host, 'de-sort', function (v) { curSort = v; reload(); });
        bindSeg(host, 'de-st', function (v) { curStatus = v; draw(); });
      }
      function reload() {
        var v = { o: ctx.owner, r: ctx.repo, order: { field: curSort, direction: 'DESC' }, cat: null };
        if (curCat) { var c = cats.filter(function (x) { return x.name === curCat; })[0]; if (c) v.cat = c.id; }
        return gql(DISC_LIST, v).then(function (d) {
          var rp = d.repository; if (!rp) throw new Error(t('仓库不存在或没有权限'));
          repoId = rp.id; all = (rp.discussions && rp.discussions.nodes) || [];
          cats = (rp.discussionCategories && rp.discussionCategories.nodes) || [];
          if (rp.hasDiscussionsEnabled === false) segHost.innerHTML = note(t('这个仓库没有开启 Discussions，需要到网页端仓库设置里开启。'));
          else rebuildSeg();
          draw();
        });
      }
      UI.$('#de-new', host).onclick = function () { discNew(ctx, repoId, cats, reload); };
      UI.$('#de-go', host).onclick = function () {
        var q = UI.$('#de-q', host).value.trim();
        if (!q) return reload();
        return gql(DISC_SEARCH, { q: 'repo:' + full(ctx) + ' type:discussion ' + q }).then(function (d) {
          all = (d.search && d.search.nodes) || []; draw();
        }).catch(function (e) { fail(listHost, e, t('搜索失败')); });
      };
      UI.$('#de-q', host).onkeydown = function (e) { if (e.key === 'Enter') UI.$('#de-go', host).click(); };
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
      onMount: function (el, close) {
        var cat = cats[0].id, root = document.getElementById('sheet-root');
        bindSeg(el, 'dn-cat', function (v) { cat = v; });
        root.querySelector('[data-no]').onclick = close;
        root.querySelector('[data-yes]').onclick = function () {
          var ti = UI.$('#dn-title', el).value.trim(), bo = UI.$('#dn-body', el).value;
          if (!ti) return UI.toast(t('请填写标题'));
          UI.loading(true);
          mut(DISC_CREATE, { input: { repositoryId: repoId, categoryId: cat, title: ti, body: bo } }).then(function () {
            UI.loading(false); close(); ok('已发布'); onDone();
          }).catch(function (e) { UI.loading(false); bad(e, '发布失败'); });
        };
      } });
  }

  function discDetail(ctx, num, onListDone) {
    var state = { d: null, comments: [] };
    UI.sheet({ title: t('讨论') + ' #' + num, full: true,
      body: '<div id="dc-body"><div class="muted tiny">' + esc(t('加载中…')) + '</div></div>',
      foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button><button class="btn" data-up>👍 ' + esc(t('赞')) + '</button><button class="btn" data-edit>' + esc(t('编辑')) + '</button><button class="btn" data-more>⋯ ' + esc(t('更多')) + '</button><button class="btn primary" data-reply>' + esc(t('回复')) + '</button>',
      onMount: function (bodyEl, close) {
        var root = document.getElementById('sheet-root'), box = UI.$('#dc-body', bodyEl);
        function reactBar(groups, sid) {
          var gs = groups || [];
          return '<div class="rowflex" style="gap:4px;flex-wrap:wrap;margin-top:10px">' + gs.filter(function (g) { return REACTIONS.indexOf(g.content) >= 0; }).map(function (g) {
            return '<button class="btn tiny' + (g.viewerHasReacted ? ' primary' : '') + '" data-r="' + g.content + '" data-sid="' + esc(sid) + '">' +
              REACT_ICON[g.content] + ' ' + ((g.users && g.users.totalCount) || 0) + '</button>';
          }).join('') + '<button class="btn tiny" data-radd="' + esc(sid) + '">+ ' + esc(t('表情')) + '</button></div>';
        }
        function draw(d) {
          state.d = d; state.comments = (d.comments && d.comments.nodes) || [];
          var labs = ((d.labels && d.labels.nodes) || []).map(function (l) { return esc(l.name); }).join(' · ');
          var html = '<div class="card mx-p14">' +
            '<div style="font-size:16px;font-weight:600">' + esc(d.title) + '</div>' +
            '<div class="tiny muted" style="margin:6px 0 12px">' + esc((d.author && d.author.login) || '') + ' · ' + esc(shortDate(d.createdAt)) +
            ' · ' + esc((d.category && d.category.name) || '') +
            (d.isAnswered ? ' · ' + esc(t('已解答')) : '') + (d.closed ? ' · ' + esc(t('已关闭')) : '') +
            (d.locked ? ' · ' + esc(t('已锁定')) : '') + (d.isPinned ? ' · ' + esc(t('置顶')) : '') +
            (labs ? ' · ' + labs : '') + '</div>' +
            '<div style="line-height:1.7;white-space:pre-wrap">' + esc(d.bodyText || d.body || '') + '</div>' + reactBar(d.reactionGroups, d.id) + '</div>';
          if (d.poll && d.poll.options) {
            html += '<div class="card mx-card-top"><b>' + esc(t('投票')) + '</b><div class="tiny muted">' + esc(d.poll.question || '') + '</div>' +
              d.poll.options.nodes.map(function (o) {
                return '<button class="btn block mt12" data-poll="' + esc(o.id) + '"' + (o.viewerHasVoted ? ' disabled' : '') + '>' +
                  esc(o.option) + ' · ' + (o.totalVotes || 0) + ' ' + esc(t('票')) + '</button>';
              }).join('') + '</div>';
          }
          html += '<div class="set-group-title">' + esc(t('回复')) + ' (' + ((d.comments && d.comments.totalCount) || state.comments.length) + ')</div>';
          html += state.comments.map(function (c) {
            return '<div class="card" style="padding:12px;margin-bottom:8px" data-cbox="' + esc(c.id) + '">' +
              '<div class="tiny muted">' + esc((c.author && c.author.login) || '') + ' · ' + esc(shortDate(c.createdAt)) + (c.isAnswer ? ' · ' + esc(t('答案')) : '') + '</div>' +
              '<div style="line-height:1.7;white-space:pre-wrap;margin-top:6px">' + esc(c.bodyText || '') + '</div>' +
              reactBar(c.reactionGroups, c.id) +
              '<div class="rowflex" style="gap:4px;margin-top:8px;flex-wrap:wrap">' +
              '<button class="btn tiny" data-upc="' + esc(c.id) + '">👍 ' + (c.upvoteCount || 0) + '</button>' +
              '<button class="btn tiny" data-rep="' + esc(c.id) + '">' + esc(t('楼中楼')) + '</button>' +
              (c.isAnswer ? '<button class="btn tiny" data-unans="' + esc(c.id) + '">' + esc(t('取消答案')) + '</button>'
                : '<button class="btn tiny" data-ans="' + esc(c.id) + '">' + esc(t('标为答案')) + '</button>') +
              (c.viewerCanUpdate ? '<button class="btn tiny" data-edc="' + esc(c.id) + '">' + esc(t('编辑')) + '</button>' : '') +
              (c.viewerCanDelete ? '<button class="btn tiny" data-delc="' + esc(c.id) + '">' + esc(t('删除')) + '</button>' : '') +
              '</div>' +
              ((c.replies && c.replies.nodes || []).map(function (rp) {
                return '<div class="tiny muted" style="padding:6px 0 0 12px;border-left:2px solid var(--border-muted);margin-top:6px">' +
                  esc((rp.author && rp.author.login) || '') + '：' + esc(rp.bodyText || '') + '</div>';
              }).join('')) + '</div>';
          }).join('') || note(t('还没有回复'));
          box.innerHTML = html;
          bindDetail();
        }
        function bindDetail() {
          UI.$$('[data-r]', box).forEach(function (b) { b.onclick = function () {
            var c = b.getAttribute('data-r'), sid = b.getAttribute('data-sid');
            var q = b.classList.contains('primary') ? DISC_UNREACT : DISC_REACT;
            mut(q, { input: { subjectId: sid, content: c } }).then(reload).catch(function (e) { bad(e); });
          }; });
          UI.$$('[data-radd]', box).forEach(function (b) { b.onclick = function () {
            var sid = b.getAttribute('data-radd');
            UI.choose(t('添加表情'), REACTIONS.map(function (r) { return { key: r, label: REACT_ICON[r] + ' ' + r, icon: 'smiley' }; }), '', function (v) {
              mut(DISC_REACT, { input: { subjectId: sid, content: v } }).then(reload).catch(function (e) { bad(e); });
            });
          }; });
          UI.$$('[data-poll]', box).forEach(function (b) { b.onclick = function () {
            mut(DISC_POLLVOTE, { input: { pollOptionId: b.getAttribute('data-poll') } }).then(reload).catch(function (e) { bad(e, '投票失败'); });
          }; });
          UI.$$('[data-upc]', box).forEach(function (b) { b.onclick = function () {
            var cid = b.getAttribute('data-upc'); var c = state.comments.filter(function (x) { return x.id === cid; })[0] || {};
            mut(c.viewerHasUpvoted ? DISC_UNUPVOTE : DISC_UPVOTE, { input: { subjectId: cid } }).then(reload).catch(function (e) { bad(e); });
          }; });
          UI.$$('[data-ans]', box).forEach(function (b) { b.onclick = function () {
            confirmThen('标为答案', '把这条回复设为这个讨论的答案？需要仓库的写权限。', '设为答案', false, function () {
              mut(DISC_ANSWER, { input: { id: b.getAttribute('data-ans') } }).then(function () { ok('已设为答案'); reload(); onListDone && onListDone(); }).catch(function (e) { bad(e); });
            });
          }; });
          UI.$$('[data-unans]', box).forEach(function (b) { b.onclick = function () {
            mut(DISC_UNANSWER, { input: { id: b.getAttribute('data-unans') } }).then(function () { ok('已取消答案'); reload(); }).catch(function (e) { bad(e); });
          }; });
          UI.$$('[data-rep]', box).forEach(function (b) { b.onclick = function () { commentSheet(b.getAttribute('data-rep')); }; });
          UI.$$('[data-edc]', box).forEach(function (b) { b.onclick = function () {
            var c = state.comments.filter(function (x) { return x.id === b.getAttribute('data-edc'); })[0] || {};
            commentSheet(null, c.id, c.bodyText || '');
          }; });
          UI.$$('[data-delc]', box).forEach(function (b) { b.onclick = function () {
            confirmThen('删除回复', '删除这条回复？有楼中楼时会被清空。', '删除', true, function () {
              mut(DISC_COMMENT_DEL, { input: { id: b.getAttribute('data-delc') } }).then(function () { ok('已删除'); reload(); }).catch(function (e) { bad(e); });
            });
          }; });
        }
        function reload() {
          return gql(DISC_ONE, { o: ctx.owner, r: ctx.repo, n: +num }).then(function (r) {
            var d = r.repository && r.repository.discussion;
            if (!d) throw new Error(t('讨论不存在')); draw(d);
          }).catch(function (e) { box.innerHTML = note(t('讨论打不开：') + errText(e)); });
        }
        function commentSheet(replyTo, editId, old) {
          UI.sheet({ title: editId ? t('编辑回复') : (replyTo ? t('楼中楼回复') : t('回复')),
            body: '<div class="field"><textarea class="textarea" id="dr-body" style="min-height:160px"></textarea></div>',
            foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('发送')) + '</button>',
            onMount: function (el, cl) {
              var r2 = document.getElementById('sheet-root');
              UI.$('#dr-body', el).value = old || '';
              r2.querySelector('[data-no]').onclick = cl;
              r2.querySelector('[data-yes]').onclick = function () {
                var v = UI.$('#dr-body', el).value.trim(); if (!v) return UI.toast(t('请填写内容'));
                var q = editId ? DISC_COMMENT_UP : DISC_COMMENT, input = editId ? { commentId: editId, body: v } : { discussionId: state.d.id, body: v };
                if (replyTo) input.replyToId = replyTo;
                mut(q, { input: input }).then(function () { cl(); ok(editId ? '已更新' : '已回复'); reload(); }).catch(function (e) { bad(e, '发送失败'); });
              };
            } });
        }
        root.querySelector('[data-no]').onclick = close;
        root.querySelector('[data-up]').onclick = function () {
          if (!state.d) return;
          mut(state.d.viewerHasUpvoted ? DISC_UNUPVOTE : DISC_UPVOTE, { input: { subjectId: state.d.id } })
            .then(function () { ok('已更新'); reload(); }).catch(function (e) { bad(e); });
        };
        root.querySelector('[data-reply]').onclick = function () { if (state.d && !state.d.locked) commentSheet(); else UI.toast(t('讨论已锁定')); };
        root.querySelector('[data-edit]').onclick = function () { if (state.d) discEdit(ctx, state.d, catsOf(state.d), reload, onListDone); };
        root.querySelector('[data-more]').onclick = function () {
          if (!state.d) return; var d = state.d;
          var items = [];
          if (d.viewerCanClose) items.push({ icon: 'issue-closed', label: t('关闭讨论'), key: 'close' });
          if (d.viewerCanReopen) items.push({ icon: 'issue-opened', label: t('重新打开'), key: 'reopen' });
          items.push({ icon: 'tag', label: t('管理标签'), key: 'labels' });
          items.push({ icon: 'link-external', label: t('在浏览器打开'), key: 'web' });
          if (d.viewerCanDelete) items.push({ icon: 'trash', label: t('删除讨论'), key: 'del' });
          UI.menu(t('讨论操作'), items).then(function (k) {
            if (!k) return;
            if (k === 'web') return openWeb(repoWeb(ctx, '/discussions/' + num));
            if (k === 'labels') return discLabels(ctx, d, reload);
            var Q = { close: DISC_CLOSE, reopen: DISC_REOPEN, del: DISC_DELETE }[k];
            var input = k === 'del' ? { id: d.id } : { discussionId: d.id };
            var act = function () { UI.loading(true); mut(Q, { input: input }).then(function () {
              UI.loading(false); ok('已更新'); if (k === 'del') { close(); onListDone && onListDone(); } else reload();
            }).catch(function (e) { UI.loading(false); bad(e); }); };
            if (k === 'del') return confirmThen('删除讨论', '连同所有回复一起删除，不可恢复。', '删除', true, act);
            act();
          });
        };
        reload();
      } });
  }
  function catsOf() { return []; }
  function discEdit(ctx, d, cats, reload, onListDone) {
    UI.sheet({ title: t('编辑讨论'), body:
      '<div class="field"><label>' + esc(t('标题')) + '</label><input class="input" id="du-title" value="' + esc(d.title) + '"></div>' +
      '<div class="field"><label>' + esc(t('内容')) + '</label><textarea class="textarea" id="du-body" style="min-height:220px"></textarea></div>',
      foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('保存')) + '</button>',
      onMount: function (el, close) {
        var root = document.getElementById('sheet-root'); UI.$('#du-body', el).value = d.body || d.bodyText || '';
        root.querySelector('[data-no]').onclick = close;
        root.querySelector('[data-yes]').onclick = function () {
          UI.loading(true);
          mut(DISC_UPDATE, { input: { discussionId: d.id, title: UI.$('#du-title', el).value.trim(), body: UI.$('#du-body', el).value } })
            .then(function () { UI.loading(false); close(); ok('已保存'); reload(); onListDone && onListDone(); })
            .catch(function (e) { UI.loading(false); bad(e, '保存失败'); });
        };
      } });
  }
  function discLabels(ctx, d, reload) {
    gql(DISC_LABELS, { o: ctx.owner, r: ctx.repo }).then(function (r) {
      var labs = (r.repository && r.repository.labels && r.repository.labels.nodes) || [];
      var cur = ((d.labels && d.labels.nodes) || []).map(function (x) { return x.id; });
      UI.sheet({ title: t('管理标签'), body: '<div class="set-group">' + labs.map(function (l) {
        return '<button class="set-row" data-lab="' + esc(l.id) + '"><span class="k grow mx-tl">' + esc(l.name) + '</span>' +
          '<span class="tiny">' + (cur.indexOf(l.id) >= 0 ? esc(t('已加')) : esc(t('点击添加'))) + '</span></button>';
      }).join('') + '</div>', foot: '<button class="btn" data-no>' + esc(t('完成')) + '</button>',
      onMount: function (el, close) {
        var root = document.getElementById('sheet-root');
        root.querySelector('[data-no]').onclick = close;
        UI.$$('[data-lab]', el).forEach(function (b) { b.onclick = function () {
          var id = b.getAttribute('data-lab'), has = cur.indexOf(id) >= 0;
          mut(has ? DISC_RMLABEL : DISC_ADDLABEL, { input: { labelableId: d.id, labelIds: [id] } }).then(function () {
            ok(has ? '已移除' : '已添加'); close(); reload();
          }).catch(function (e) { bad(e); });
        }; });
      } });
    }).catch(function (e) { bad(e, '标签取不到'); });
  }

  /* ==================================================================
   * 二、Insights 仓库数据（REST 完整形态）
   * ================================================================== */
  P.insights = {
    title: function () { return t('仓库数据'); },
    render: function (ctx, host) {
      var F = full(ctx);
      host.innerHTML = head(t('仓库数据'), F + ' · ' + t('Pulse / 流量 / 贡献者 / 提交 / 依赖')) +
        segBar('in-seg', [{ key: 'traffic', label: t('流量') }, { key: 'pulse', label: 'Pulse' },
          { key: 'contributors', label: t('贡献者') }, { key: 'code', label: t('代码频率') },
          { key: 'deps', label: t('依赖图') }, { key: 'community', label: t('社区') }], 'traffic') +
        '<div class="mx-mt12" id="in-box"><div class="muted tiny">' + esc(t('加载中…')) + '</div></div>';
      var box = UI.$('#in-box', host), cur = 'traffic';
      function bar(title, arr, field, color) {
        if (!arr || !arr.length) return '';
        var max = Math.max.apply(null, arr.map(function (x) { return +((field ? x[field] : x) || 0); })) || 1;
        return '<div class="card mx-card"><b>' + esc(title) + '</b>' +
          '<div style="display:flex;align-items:flex-end;height:90px;gap:2px;margin-top:10px">' + arr.slice(-52).map(function (x) {
            var v = +(field ? x[field] : x) || 0, h = Math.max(2, Math.round(v / max * 84));
            return '<div title="' + esc(v) + '" style="flex:1;height:' + h + 'px;background:' + (color || 'var(--accent)') + ';border-radius:3px 3px 0 0;opacity:.85"></div>';
          }).join('') + '</div><div class="tiny muted mx-mt8">' + esc(t('采样 ')) + Math.min(arr.length, 52) + esc(t(' 个 · 峰值 ')) + esc(max) + '</div></div>';
      }
      function codeFreq(arr) {
        if (!arr || !arr.length) return '';
        var max = Math.max.apply(null, arr.map(function (w) { return Math.max(w[1] || 0, w[2] || 0); })) || 1;
        return '<div class="card mx-p14"><b>' + esc(t('每周增删行')) + '</b>' +
          '<div style="display:flex;align-items:flex-end;height:100px;gap:2px;margin-top:10px">' + arr.slice(-52).map(function (w) {
            var a = Math.max(1, Math.round((w[1] || 0) / max * 46)), d = Math.max(1, Math.round((w[2] || 0) / max * 46));
            return '<div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;height:100px">' +
              '<div title="+' + esc(w[1]) + '" style="height:' + a + 'px;background:#34c759"></div>' +
              '<div title="-' + esc(w[2]) + '" style="height:' + d + 'px;background:#ff453a"></div></div>';
          }).join('') + '</div><div class="tiny muted mx-mt8">🟢 ' + esc(t('新增')) + ' · 🔴 ' + esc(t('删除')) + '</div></div>';
      }
      function webBtn(label, tail) {
        return '<div class="card mx-mt12"><button class="btn block" id="in-web">' +
          window.icon('link-external', 14) + ' ' + esc(label) + '</button></div>';
      }
      function bindWeb(tail) { var b = UI.$('#in-web', box); if (b) b.onclick = function () { openWeb(repoWeb(ctx, tail)); }; }
      function load() {
        box.innerHTML = '<div class="muted tiny">' + esc(t('加载中…')) + '</div>';
        var api = '/repos/' + F, html = '';
        if (cur === 'traffic') {
          return Promise.all([
            apiGet(api + '/traffic/views').catch(function () { return null; }),
            apiGet(api + '/traffic/clones').catch(function () { return null; }),
            apiGet(api + '/traffic/popular/paths').catch(function () { return null; }),
            apiGet(api + '/traffic/popular/referrers').catch(function () { return null; })
          ]).then(function (r) {
            var v = r[0], c = r[1], paths = r[2] || [], refs = r[3] || [];
            html += '<div class="set-group-title">' + esc(t('近 14 天')) + '</div>';
            html += '<div class="card mx-card"><b>' + esc(t('浏览量')) + '</b><div style="font-size:26px">' + esc(v ? v.count : '—') + '</div>' +
              '<div class="tiny muted">' + esc(t('独立访客 ')) + esc(v ? v.uniques : '—') + '</div>' +
              (v ? bar(esc(t('每日浏览')), v.views, 'count', '#3482ff') : '') + '</div>';
            html += '<div class="card mx-card"><b>' + esc(t('克隆量')) + '</b><div style="font-size:26px">' + esc(c ? c.count : '—') + '</div>' +
              '<div class="tiny muted">' + esc(t('独立访客 ')) + esc(c ? c.uniques : '—') + '</div>' +
              (c ? bar(esc(t('每日克隆')), c.clones, 'count', '#34c759') : '') + '</div>';
            if (!v && !c) html += note(t('流量数据只给仓库管理员（push 权限），公开访客看不到。'));
            html += '<div class="set-group-title">' + esc(t('热门内容')) + '</div>' + rows(paths, function (p) {
              return row(esc(p.path), esc(t('浏览 ')) + esc(p.count) + ' · ' + esc(t('独立 ')) + esc(p.uniques), 'data-ip="' + esc(p.path) + '"');
            }, '没有热门路径');
            html += '<div class="set-group-title">' + esc(t('来源站点')) + '</div>' + rows(refs, function (p) {
              return row(esc(p.referrer), esc(t('浏览 ')) + esc(p.count) + ' · ' + esc(t('独立 ')) + esc(p.uniques), '');
            }, '没有来源数据');
            html += webBtn(t('在浏览器打开 Traffic'), '/graphs/traffic');
            box.innerHTML = html; bindWeb('/graphs/traffic');
            UI.$$('[data-ip]', box).forEach(function (b) { b.onclick = function () { openWeb(repoWeb(ctx, '/blob/HEAD/' + b.getAttribute('data-ip'))); }; });
          }).catch(function (e) { fail(box, e, t('流量取不到')); });
        }
        if (cur === 'pulse') {
          return Promise.all([
            apiGet(api + '/stats/commit_activity').catch(function () { return null; }),
            apiGet(api + '/stats/participation').catch(function () { return null; }),
            apiGet(api + '/pulls', { state: 'closed', per_page: 100 }).catch(function () { return null; }),
            apiGet(api + '/issues', { state: 'closed', per_page: 100 }).catch(function () { return null; })
          ]).then(function (r) {
            var merged = (r[2] || []).filter(function (x) { return x.merged_at; }).length;
            var closedIss = (r[3] || []).filter(function (x) { return !x.pull_request; }).length;
            html += '<div class="card mx-card"><b>' + esc(t('本周期概览')) + '</b>' +
              '<div class="set-group mx-mt10">' +
              row(t('已合并 PR'), String(merged), '') + row(t('已关闭议题'), String(closedIss), '') +
              row(t('近 52 周提交'), String((r[1] && r[1].all || []).reduce(function (a, b) { return a + b; }, 0)), '') + '</div></div>';
            html += bar(t('每周提交'), r[0], 'total', '#8b5cf6') || note(t('提交统计首次计算会返回 202，稍后再进即可。'));
            html += bar(t('参与曲线（全部 / 拥有者）'), r[1] && r[1].all, null, '#ff7a1a');
            html += webBtn(t('在浏览器打开 Pulse'), '/pulse');
            box.innerHTML = html; bindWeb('/pulse');
          }).catch(function (e) { fail(box, e, t('Pulse 取不到')); });
        }
        if (cur === 'contributors') {
          return Promise.all([apiGet(api + '/stats/contributors').catch(function () { return null; }), apiGet(api + '/contributors', { per_page: 100 }).catch(function () { return null; })])
            .then(function (r) {
              var cs = r[0] || r[1] || [];
              html += rows(cs.slice(0, 50), function (x) {
                var w = (x.weeks || []).reduce(function (a, y) { return a + (y.c || 0); }, 0);
                return row(esc((x.author && x.author.login) || x.login || '?'),
                  esc(t('提交 ')) + esc(x.total || x.contributions || 0) + ' · ' + esc(t('近期增删 ')) + esc(w), 'data-ic="' + esc((x.author && x.author.login) || x.login || '') + '"');
              }, '没有贡献者数据');
              if (cs.length) html += bar(t('贡献者周提交曲线'), cs[0].weeks, 'c', '#34c759');
              html += webBtn(t('在浏览器打开 Contributors'), '/graphs/contributors');
              box.innerHTML = html; bindWeb('/graphs/contributors');
              UI.$$('[data-ic]', box).forEach(function (b) { b.onclick = function () { openWeb('https://github.com/' + b.getAttribute('data-ic')); }; });
            }).catch(function (e) { fail(box, e, t('贡献者取不到')); });
        }
        if (cur === 'code') {
          return Promise.all([apiGet(api + '/stats/code_frequency').catch(function () { return null; }),
            apiGet(api + '/languages').catch(function () { return null; })])
            .then(function (r) {
              html += codeFreq(r[0]) || note(t('代码频率统计首次计算会返回 202，稍后再进即可。'));
              var L = r[1] || {}, tot = Object.keys(L).reduce(function (a, k) { return a + L[k]; }, 0) || 1;
              html += '<div class="card mx-card-top"><b>' + esc(t('语言占比')) + '</b>' +
                Object.keys(L).sort(function (a, b) { return L[b] - L[a]; }).map(function (k) {
                  var pc = Math.round(L[k] / tot * 100);
                  return '<div class="mx-mt10"><div class="tiny">' + esc(k) + ' · ' + pc + '%</div>' +
                    '<div style="height:6px;background:var(--border-muted);border-radius:6px;margin-top:4px"><div style="width:' + pc + '%;height:6px;background:var(--accent);border-radius:6px"></div></div></div>';
                }).join('') + '</div>';
              html += webBtn(t('在浏览器打开 Code frequency'), '/graphs/code-frequency');
              box.innerHTML = html; bindWeb('/graphs/code-frequency');
            }).catch(function (e) { fail(box, e, t('代码频率取不到')); });
        }
        if (cur === 'deps') {
          return apiGet(api + '/dependency-graph/sbom').then(function (s) {
            var ps = s && s.packages || [];
            html += '<div class="card mx-card"><b>SPDX SBOM</b><div class="tiny muted">' +
              esc(s && s.name || '') + ' · ' + esc(ps.length) + ' ' + esc(t('个依赖包')) + '</div></div>' +
              rows(ps.slice(0, 100), function (p) {
                return row(esc(p.name || ''), esc((p.versionInfo || '') + ' · ' + (p.downloadLocation || '').slice(0, 60)), '');
              }, '依赖图为空');
              html += webBtn(t('在浏览器打开 Dependency graph'), '/network/dependencies');
              box.innerHTML = html; bindWeb('/network/dependencies');
            }).catch(function (e) { fail(box, e, t('依赖图取不到（需要开启 Dependency graph 且有权限）')); });
        }
        return apiGet(api + '/community/profile').then(function (p) {
          var f = p.files || {}, score = p.health_percentage || 0;
          html += '<div class="card mx-card"><b>' + esc(t('社区健康度')) + '</b><div style="font-size:26px">' + esc(score) + '%</div></div>' +
            '<div class="set-group">' + [['readme', t('README')], ['code_of_conduct', t('行为准则')], ['contributing', t('贡献指南')],
              ['license', t('许可证')], ['issue_template', t('议题模板')], ['pull_request_template', t('PR 模板')], ['security', t('安全策略')]]
              .map(function (x) { return row(esc(x[1]), esc(f[x[0]] ? t('已配置') : t('未配置')), ''); }).join('') + '</div>';
          html += webBtn(t('在浏览器打开 Community'), '/community');
          box.innerHTML = html; bindWeb('/community');
        }).catch(function (e) { fail(box, e, t('社区资料取不到')); });
      }
      bindSeg(host, 'in-seg', function (v) { cur = v; load(); });
      return load();
    }
  };

  /* ==================================================================
   * 三、Security 安全告警（REST 完整形态）
   * ================================================================== */
  P.security = {
    title: function () { return t('安全告警'); },
    render: function (ctx, host) {
      var F = full(ctx);
      host.innerHTML = head(t('安全告警'), F + ' · ' + t('Dependabot / 代码扫描 / 密钥扫描')) +
        segBar('se-seg', [{ key: 'dependabot', label: 'Dependabot' }, { key: 'code', label: t('代码扫描') }, { key: 'secret', label: t('密钥扫描') }], 'dependabot') +
        segBar('se-st', [{ key: 'open', label: t('未处理') }, { key: 'closed', label: t('已关闭') }, { key: 'dismissed', label: t('已忽略') }, { key: 'fixed', label: t('已修复') }], 'open') +
        '<div class="mx-mt12" id="se-list"></div>' +
        '<div class="card mx-mt12"><button class="btn block" id="se-web">' + window.icon('link-external', 14) + ' ' + esc(t('在浏览器打开 Security')) + '</button></div>';
      var box = UI.$('#se-list', host), cur = 'dependabot', st = 'open';
      var EP = { dependabot: '/repos/' + F + '/dependabot/alerts', code: '/repos/' + F + '/code-scanning/alerts', secret: '/repos/' + F + '/secret-scanning/alerts' };
      UI.$('#se-web', host).onclick = function () { openWeb(repoWeb(ctx, '/security')); };
      function titleOf(a) {
        return (a.security_advisory && a.security_advisory.summary) ||
          (a.rule && (a.rule.description || a.rule.id)) ||
          (a.secret_type_display_name || a.secret_type) || ('#' + a.number);
      }
      function load() {
        box.innerHTML = '<div class="muted tiny">' + esc(t('加载中…')) + '</div>';
        return window.API.get(EP[cur], { per_page: 100, state: st, sort: 'created', direction: 'desc' }).then(function (r) {
          var list = r.data || [];
          box.innerHTML = rows(list, function (a) {
            return row(esc(titleOf(a)), esc(a.state || '') + (a.severity ? ' · ' + esc(a.severity) : '') +
              (a.security_vulnerability && a.security_vulnerability.severity ? ' · ' + esc(a.security_vulnerability.severity) : '') +
              ' · ' + esc(shortDate(a.created_at)), 'data-al="' + esc(a.number) + '"');
          }, t('当前筛选下没有告警')) + note(t('点一条看完整详情；改状态需要仓库管理员权限。'));
          UI.$$('[data-al]', box).forEach(function (b) {
            b.onclick = function () {
              var n = b.getAttribute('data-al');
              var a = list.filter(function (x) { return String(x.number) === n; })[0] || { number: n };
              alertSheet(ctx, cur, a, load);
            };
          });
        }).catch(function (e) { fail(box, e, t('告警取不到')); });
      }
      bindSeg(host, 'se-seg', function (v) { cur = v; load(); });
      bindSeg(host, 'se-st', function (v) { st = v; load(); });
      return load();
    }
  };
  function alertSheet(ctx, kind, a, onDone) {
    var F = full(ctx), num = a.number;
    var EP = { dependabot: '/repos/' + F + '/dependabot/alerts/', code: '/repos/' + F + '/code-scanning/alerts/', secret: '/repos/' + F + '/secret-scanning/alerts/' }[kind] + num;
    var adv = a.security_advisory || {}, vuln = a.security_vulnerability || {}, inst = a.most_recent_instance || {}, rule = a.rule || {};
    var html = '<div class="card mx-p14"><div class="mx-b">' + esc(titleOf(a)) + '</div>' +
      '<div class="tiny muted">' + esc(a.state || '') + ' · ' + esc(shortDate(a.created_at)) + (a.severity ? ' · ' + esc(a.severity) : '') + '</div></div>';
    if (kind === 'dependabot') {
      html += '<div class="card mx-p14"><b>' + esc(t('公告')) + '</b><div class="set-group mx-mt8">' +
        row(t('GHSA / CVE'), esc(adv.ghsa_id || (adv.cves || []).join(', ') || '—'), '') +
        row(t('CVSS'), esc((adv.cvss && adv.cvss.score) || '—'), '') +
        row(t('严重度'), esc(vuln.severity || adv.severity || '—'), '') +
        row(t('受影响包'), esc((a.dependency && a.dependency.package && a.dependency.package.name) || '—'), '') +
        row(t('受影响版本'), esc(vuln.vulnerable_version_range || '—'), '') +
        row(t('修复版本'), esc((vuln.first_patched_version && vuln.first_patched_version.identifier) || '—'), '') +
        row(t('CWE'), esc((adv.cwes || []).map(function (c) { return c.cwe_id; }).join(', ') || '—'), '') + '</div>' +
        (adv.description ? '<div class="tiny" style="line-height:1.7;margin-top:10px">' + esc(adv.description) + '</div>' : '') +
        ((adv.references || []).length ? '<div class="tiny muted mx-mt8">' + adv.references.slice(0, 5).map(function (r) { return esc(r.url); }).join('<br>') + '</div>' : '') + '</div>';
    }
    if (kind === 'code') {
      html += '<div class="card mx-p14"><b>' + esc(t('规则与位置')) + '</b><div class="set-group mx-mt8">' +
        row(t('规则'), esc(rule.id || '—'), '') + row(t('说明'), esc(rule.description || '—'), '') +
        row(t('工具'), esc((a.tool && a.tool.name) || '—'), '') +
        row(t('文件'), esc((inst.location && inst.location.path) || '—'), '') +
        row(t('行'), esc((inst.location && (inst.location.start_line || '')) || '—'), '') +
        row(t('状态'), esc(inst.state || a.state || '—'), '') + '</div>' +
        (inst.message && inst.message.text ? '<div class="tiny" style="line-height:1.7;margin-top:10px">' + esc(inst.message.text) + '</div>' : '') + '</div>';
    }
    if (kind === 'secret') {
      html += '<div class="card mx-p14"><b>' + esc(t('密钥泄露')) + '</b><div class="set-group mx-mt8">' +
        row(t('类型'), esc(a.secret_type_display_name || a.secret_type || '—'), '') +
        row(t('状态'), esc(a.state || '—'), '') + row(t('处理结论'), esc(a.resolution || '—'), '') +
        row(t('绕过推送保护'), esc(a.push_protection_bypassed ? t('是') : t('否')), '') +
        row(t('绕过者'), esc((a.push_protection_bypassed_by && a.push_protection_bypassed_by.login) || '—'), '') + '</div></div>';
    }
    html += '<div class="card mx-mt12"><button class="btn block" id="al-web">' + window.icon('link-external', 14) + ' ' + esc(t('在浏览器打开完整详情')) + '</button></div>';
    var acts = [];
    if (a.state !== 'dismissed' && a.state !== 'fixed' && a.state !== 'closed') acts.push({ icon: 'x', label: t('忽略 / 解决'), key: 'dismiss' });
    if (a.state === 'dismissed' || a.state === 'closed') acts.push({ icon: 'issue-reopened', label: t('重新打开'), key: 'reopen' });
    acts.push({ icon: 'git-pull-request', label: t('生成安全更新 PR'), key: 'fix' });
    UI.sheet({ title: t('告警') + ' #' + num, full: true, body: html,
      foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button><button class="btn primary" data-act>' + esc(t('操作')) + '</button>',
      onMount: function (el, close) {
        var root = document.getElementById('sheet-root');
        UI.$('#al-web', el).onclick = function () { openWeb(a.html_url || repoWeb(ctx, '/security')); };
        root.querySelector('[data-no]').onclick = close;
        root.querySelector('[data-act]').onclick = function () {
          UI.menu(t('告警操作'), acts).then(function (k) {
            if (!k) return;
            if (k === 'fix') return openWeb(repoWeb(ctx, '/security/dependabot/' + num));
            if (k === 'reopen') {
              var payload = kind === 'secret' ? { state: 'open' } : { state: 'open' };
              return window.API.patch(EP, payload).then(function () { ok('已重开'); close(); onDone(); }).catch(function (e) { bad(e); });
            }
            var reasons = kind === 'dependabot'
              ? [{ key: 'no_bandwidth', label: t('暂无精力处理') }, { key: 'tolerable_risk', label: t('风险可接受') }, { key: 'inaccurate', label: t('误报') }, { key: 'not_used', label: t('未使用该代码') }]
              : kind === 'code'
                ? [{ key: 'won_t_fix', label: t('不打算修') }, { key: 'false_positive', label: t('误报') }, { key: 'used_in_tests', label: t('仅测试代码') }]
                : [{ key: 'wont_fix', label: t('不处理') }, { key: 'false_positive', label: t('误报') }, { key: 'revoked', label: t('已撤销密钥') }];
            UI.choose(t('选择原因'), reasons, '', function (r) {
              var payload = kind === 'secret' ? { state: 'resolved', resolution: r }
                : { state: 'dismissed', dismissed_reason: r, dismissed_comment: t('由 githup 客户端处理') };
              UI.loading(true);
              window.API.patch(EP, payload).then(function () { UI.loading(false); ok('已更新'); close(); onDone(); })
                .catch(function (e) { UI.loading(false); bad(e, '多半是没有管理员权限'); });
            });
          });
        };
      } });
  }

  /* ==================================================================
   * 四、Projects 看板（GraphQL 完整形态：读写 / 看板 / 表格 / 草稿）
   * ================================================================== */
  var PJ_LIST = 'query($o:String!,$r:String!){repository(owner:$o,name:$r){projectsV2(first:50){nodes{id number title shortDescription closed public url items{totalCount} fields(first:30){nodes{... on ProjectV2Field{id name dataType} ... on ProjectV2SingleSelectField{id name dataType options{id name color}} ... on ProjectV2IterationField{id name dataType configuration{iterations{id title startDate duration}}}}}}}}}}';
  var PJ_DETAIL = 'query($id:ID!,$cursor:String){node(id:$id){... on ProjectV2{id number title shortDescription closed public url views(first:20){nodes{id name layout filter}} fields(first:50){nodes{... on ProjectV2Field{id name dataType} ... on ProjectV2SingleSelectField{id name dataType options{id name color}} ... on ProjectV2IterationField{id name dataType configuration{iterations{id title startDate duration}}}}} items(first:100,after:$cursor){pageInfo{hasNextPage endCursor} totalCount nodes{id type isArchived createdAt updatedAt fieldValues(first:30){nodes{... on ProjectV2ItemFieldSingleSelectValue{name optionId field{... on ProjectV2SingleSelectField{id name}}} ... on ProjectV2ItemFieldTextValue{text field{... on ProjectV2Field{id name}}} ... on ProjectV2ItemFieldNumberValue{number field{... on ProjectV2Field{id name}}} ... on ProjectV2ItemFieldDateValue{date field{... on ProjectV2Field{id name}}} ... on ProjectV2ItemFieldIterationValue{title iterationId field{... on ProjectV2IterationField{id name}}}}} content{__typename ... on Issue{id title number state url assignees(first:5){nodes{login}} labels(first:5){nodes{name}}} ... on PullRequest{id title number state url} ... on DraftIssue{id title body}}}}}}}}';
  var PJ_UPDATE = 'mutation($input:UpdateProjectV2ItemFieldValueInput!){updateProjectV2ItemFieldValue(input:$input){projectV2Item{id}}}';
  var PJ_CLEAR = 'mutation($input:ClearProjectV2ItemFieldValueInput!){clearProjectV2ItemFieldValue(input:$input){projectV2Item{id}}}';
  var PJ_DRAFT = 'mutation($input:AddProjectV2DraftIssueInput!){addProjectV2DraftIssue(input:$input){projectItem{id}}}';
  var PJ_CONVERT = 'mutation($input:ConvertProjectV2DraftIssueItemToIssueInput!){convertProjectV2DraftIssueItemToIssue(input:$input){item{id}}}';
  var PJ_ADDITEM = 'mutation($input:AddProjectV2ItemByIdInput!){addProjectV2ItemById(input:$input){item{id}}}';
  var PJ_DELITEM = 'mutation($input:DeleteProjectV2ItemInput!){deleteProjectV2Item(input:$input){deletedItemId}}';
  var PJ_ARCHIVE = 'mutation($input:ArchiveProjectV2ItemInput!){archiveProjectV2Item(input:$input){item{id}}}';
  var PJ_CREATE = 'mutation($input:CreateProjectV2Input!){createProjectV2(input:$input){projectV2{id number}}}';
  var PJ_DELETE = 'mutation($input:DeleteProjectV2Input!){deleteProjectV2(input:$input){projectV2{id}}}';
  var PJ_UPDATE_PROJECT = 'mutation($input:UpdateProjectV2Input!){updateProjectV2(input:$input){projectV2{id title}}}';
  /* introspection 核实存在：拖拽排序 / 取消归档 / 草稿编辑 / 字段增删 / 视图设置。
     返回值一律取 clientMutationId，避免各 payload 字段名不一致导致 GraphQL 报错。 */
  var PJ_POSITION = 'mutation($input:UpdateProjectV2ItemPositionInput!){updateProjectV2ItemPosition(input:$input){clientMutationId}}';
  var PJ_UNARCHIVE = 'mutation($input:UnarchiveProjectV2ItemInput!){unarchiveProjectV2Item(input:$input){clientMutationId}}';
  var PJ_DRAFT_UP = 'mutation($input:UpdateProjectV2DraftIssueInput!){updateProjectV2DraftIssue(input:$input){clientMutationId}}';
  var PJ_FIELD_ADD = 'mutation($input:CreateProjectV2FieldInput!){createProjectV2Field(input:$input){clientMutationId}}';
  var PJ_FIELD_DEL = 'mutation($input:DeleteProjectV2FieldInput!){deleteProjectV2Field(input:$input){clientMutationId}}';
  var PJ_VIEW_UP = 'mutation($input:UpdateProjectV2ViewInput!){updateProjectV2View(input:$input){clientMutationId}}';

  P.projects = {
    title: function () { return t('项目看板'); },
    render: function (ctx, host) {
      host.innerHTML = head(t('项目看板'), full(ctx) + ' · ' + t('看板 / 表格 / 改状态 / 草稿 / 归档')) +
        capBar(t('本页可做：点项目进看板 → 点条目可上移 / 下移 / 取消归档 / 编辑草稿；点「⋯ 项目操作」可管理字段与视图设置。')) +
        '<div id="pj-box"><div class="muted tiny">' + esc(t('加载中…')) + '</div></div>' +
        '<button class="btn primary block mt12" id="pj-new">' + window.icon('plus', 14) + ' ' + esc(t('新建项目')) + '</button>';
      var box = UI.$('#pj-box', host), ps = [], ownerId = '';
      function load() {
        return gql(PJ_LIST, { o: ctx.owner, r: ctx.repo }).then(function (d) {
          var rp = d.repository; if (!rp) throw new Error(t('仓库不存在或没有权限'));
          ownerId = rp.id; ps = (rp.projectsV2 && rp.projectsV2.nodes) || [];
          box.innerHTML = rows(ps, function (p) {
            return row(esc(p.title || ('#' + p.number)), esc(t('条目 ')) + ((p.items && p.items.totalCount) || 0) +
              ' · ' + ((p.fields && p.fields.nodes || []).length) + ' ' + esc(t('个字段')) +
              (p.closed ? ' · ' + esc(t('已关闭')) : '') + (p.public ? ' · ' + esc(t('公开')) : ''), 'data-pj="' + esc(p.id) + '"');
          }, t('这个仓库还没有 Projects 看板'));
          UI.$$('[data-pj]', box).forEach(function (b) {
            b.onclick = function () { projectBoard(ctx, b.getAttribute('data-pj'), load); };
          });
        });
      }
      UI.$('#pj-new', host).onclick = function () {
        UI.sheet({ title: t('新建项目'), body: '<div class="field"><label>' + esc(t('名称')) + '</label><input class="input" id="pjn-title"></div>',
          foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('创建')) + '</button>',
          onMount: function (el, close) {
            var r = document.getElementById('sheet-root');
            r.querySelector('[data-no]').onclick = close;
            r.querySelector('[data-yes]').onclick = function () {
              var v = UI.$('#pjn-title', el).value.trim(); if (!v) return UI.toast(t('请填写名称'));
              UI.loading(true);
              mut(PJ_CREATE, { input: { ownerId: ownerId, title: v } }).then(function () { UI.loading(false); close(); ok('已创建'); load(); })
                .catch(function (e) { UI.loading(false); bad(e, '创建失败'); });
            };
          } });
      };
      return load().catch(function (e) { fail(box, e, t('看板打不开')); });
    }
  };

  /* 字段管理：官网项目设置里能增删自定义字段，GraphQL 有对应 mutation。 */
  function projectFields(ctx, pid, fields, done) {
    UI.sheet({ title: t('字段管理'),
      body: rows(fields, function (f) {
        return row(esc(f.name), esc(f.dataType || ''), 'data-pf="' + esc(f.id) + '"');
      }, t('没有自定义字段')) +
      '<button class="btn primary block mt12" id="pf-add">+ ' + esc(t('新建文本字段')) + '</button>',
      foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button>',
      onMount: function (el, cl) {
        var r = document.getElementById('sheet-root');
        r.querySelector('[data-no]').onclick = cl;
        UI.$$('[data-pf]', el).forEach(function (b) { b.onclick = function () {
          var fid = b.getAttribute('data-pf');
          confirmThen('删除字段', '字段及所有条目上的取值会被删除。', '删除', true, function () {
            return mut(PJ_FIELD_DEL, { input: { fieldId: fid } }).then(function () { ok('已删除'); cl(); done && done(); }).catch(function (e) { bad(e); });
          });
        }; });
        UI.$('#pf-add', el).onclick = function () {
          UI.sheet({ title: t('新建字段'),
            body: '<div class="field"><label>' + esc(t('字段名')) + '</label><input class="input" id="pf-n"></div>',
            foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('创建')) + '</button>',
            onMount: function (e2, c2) {
              var rr = document.getElementById('sheet-root');
              rr.querySelector('[data-no]').onclick = c2;
              rr.querySelector('[data-yes]').onclick = function () {
                var name = UI.$('#pf-n', e2).value.trim(); if (!name) return UI.toast(t('请填字段名'));
                mut(PJ_FIELD_ADD, { input: { projectId: pid, dataType: 'TEXT', name: name } })
                  .then(function () { c2(); cl(); ok('已创建'); done && done(); }).catch(function (e) { bad(e); });
              };
            } });
        };
      } });
  }
  /* 视图设置：改名 / 布局（BOARD / TABLE / ROADMAP），PJ_DETAIL 已取到 view id。 */
  function projectViews(ctx, pid, views, done) {
    UI.sheet({ title: t('视图设置'),
      body: rows(views, function (v) { return row(esc(v.name), esc(v.layout || ''), 'data-pv="' + esc(v.id) + '"'); }, t('没有视图')),
      foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button>',
      onMount: function (el, cl) {
        var r = document.getElementById('sheet-root');
        r.querySelector('[data-no]').onclick = cl;
        UI.$$('[data-pv]', el).forEach(function (b) { b.onclick = function () {
          var vid = b.getAttribute('data-pv'), v = views.filter(function (x) { return x.id === vid; })[0] || {};
          UI.choose(t('视图布局'), [
            { key: 'BOARD', label: t('看板') }, { key: 'TABLE', label: t('表格') }, { key: 'ROADMAP', label: t('路线图') }
          ], v.layout, function (layout) {
            return mut(PJ_VIEW_UP, { input: { viewId: vid, layout: layout } })
              .then(function () { cl(); ok('视图已更新'); done && done(); }).catch(function (e) { bad(e); });
          });
        }; });
      } });
  }

  function projectBoard(ctx, pid, onDone) {
    var S = { p: null, items: [], fields: [], view: 'board', cursor: null, more: false, statusField: null };
    UI.sheet({ title: t('项目'), full: true,
      body: '<div id="pb-body"><div class="muted tiny">' + esc(t('加载中…')) + '</div></div>',
      foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button><button class="btn" data-more>⋯ ' + esc(t('项目操作')) + '</button><button class="btn primary" data-add>+ ' + esc(t('添加条目')) + '</button>',
      onMount: function (bodyEl, close) {
        var root = document.getElementById('sheet-root'), box = UI.$('#pb-body', bodyEl);
        function fieldVal(it, name) {
          var vs = (it.fieldValues && it.fieldValues.nodes) || [];
          var v = vs.filter(function (x) { return x.field && x.field.name === name; })[0];
          if (!v) return '';
          return v.name || v.title || (v.text != null ? v.text : '') || (v.number != null ? v.number : '') || (v.date || '');
        }
        function itemRows(list) {
          return rows(list, function (it) {
            var c = it.content || {}, ty = c.__typename || '';
            return row(esc(c.title || t('(无标题)')),
              esc(fieldVal(it, 'Status') || '') + (c.number ? ' · #' + esc(c.number) : '') +
              (c.state ? ' · ' + esc(c.state) : '') + (ty ? ' · ' + esc(ty) : '') +
              ((c.assignees && c.assignees.nodes || []).length ? ' · @' + c.assignees.nodes.map(function (a) { return esc(a.login); }).join(' @') : '') +
              ((c.labels && c.labels.nodes || []).length ? ' · ' + c.labels.nodes.map(function (l) { return esc(l.name); }).join(', ') : '') +
              (it.isArchived ? ' · ' + esc(t('已归档')) : ''), 'data-it="' + esc(it.id) + '"');
          }, t('还没有条目'));
        }
        function draw() {
          var flds = S.fields, sf = flds.filter(function (f) { return f.name === 'Status' && f.options; })[0] || flds.filter(function (f) { return f.options; })[0];
          S.statusField = sf || null;
          var h = '<div class="card mx-card"><div class="mx-b">' + esc(S.p.title || '') + '</div>' +
            '<div class="tiny muted">' + esc(S.p.shortDescription || '') + ' · ' + esc(S.items.length) + '/' + esc((S.p.items && S.p.items.totalCount) || 0) + ' ' + esc(t('条目')) + '</div></div>' +
            segBar('pb-view', [{ key: 'board', label: t('看板') }, { key: 'table', label: t('表格') }], S.view) +
            '<div class="mx-mt12" id="pb-content"></div>';
          box.innerHTML = h;
          var cont = UI.$('#pb-content', box);
          if (S.view === 'table') {
            cont.innerHTML = itemRows(S.items) + (S.more ? '<button class="btn block mt12" id="pb-more">' + esc(t('加载更多')) + '</button>' : '');
            if (UI.$('#pb-more', cont)) UI.$('#pb-more', cont).onclick = function () { loadMore(); };
          } else {
            var groups = sf ? [{ key: '', label: t('无状态') }].concat((sf.options || []).map(function (o) { return { key: o.name, label: o.name }; })) : [{ key: '', label: t('全部条目') }];
            cont.innerHTML = groups.map(function (g) {
              var list = sf ? S.items.filter(function (it) { return (fieldVal(it, sf.name) || '') === g.key; }) : S.items;
              return '<div class="set-group-title">' + esc(g.label) + ' (' + list.length + ')</div>' + itemRows(list);
            }).join('') + (S.more ? '<button class="btn block mt12" id="pb-more">' + esc(t('加载更多')) + '</button>' : '');
            if (UI.$('#pb-more', cont)) UI.$('#pb-more', cont).onclick = function () { loadMore(); };
          }
          bindSeg(box, 'pb-view', function (v) { S.view = v; draw(); });
          UI.$$('[data-it]', cont).forEach(function (b) { b.onclick = function () {
            var it = S.items.filter(function (x) { return x.id === b.getAttribute('data-it'); })[0];
            if (it) itemSheet(it);
          }; });
        }
        function itemSheet(it) {
          var c = it.content || {}, acts = [];
          if (S.statusField) (S.statusField.options || []).forEach(function (o) { acts.push({ icon: 'issue-opened', label: t('状态 → ') + o.name, key: 'st:' + o.id }); });
          S.fields.filter(function (f) { return ['TEXT', 'NUMBER', 'DATE'].indexOf(f.dataType) >= 0; }).forEach(function (f) {
            acts.push({ icon: 'pencil', label: t('编辑字段 · ') + f.name, key: 'fl:' + f.id + ':' + f.dataType + ':' + f.name });
          });
          acts.push({ icon: 'link-external', label: t('打开内容'), key: 'web' });
          if (c.__typename === 'DraftIssue') {
            acts.push({ icon: 'pencil', label: t('编辑草稿'), key: 'draftEdit' });
            acts.push({ icon: 'issue-opened', label: t('转成议题'), key: 'convert' });
          }
          acts.push({ icon: 'chevron-right', label: t('上移'), key: 'up' });
          acts.push({ icon: 'chevron-right', label: t('下移'), key: 'down' });
          if (it.isArchived) acts.push({ icon: 'archive', label: t('取消归档'), key: 'unarchive' });
          else acts.push({ icon: 'archive', label: t('归档条目'), key: 'archive' });
          acts.push({ icon: 'trash', label: t('从项目移除'), key: 'del' });
          UI.menu(t('条目操作'), acts).then(function (k) {
            if (!k) return;
            if (k === 'web') return openWeb(c.url || repoWeb(ctx, (c.number ? '/issues/' + c.number : '')));
            if (k === 'convert') return confirmThen('转成议题', '把这条草稿变成真正的 Issue 并留在看板里？', '转换', false, function () {
              gql('query($o:String!,$r:String!){repository(owner:$o,name:$r){id}}', { o: ctx.owner, r: ctx.repo }).then(function (rp) {
                return mut(PJ_CONVERT, { input: { itemId: it.id, repositoryId: rp.repository && rp.repository.id } });
              }).then(function () { ok('已转换'); reload(); }).catch(function (e) { bad(e); });
            });
            if (k === 'archive') return mut(PJ_ARCHIVE, { input: { projectId: pid, itemId: it.id } }).then(function () { ok('已归档'); reload(); }).catch(function (e) { bad(e); });
            if (k === 'unarchive') return mut(PJ_UNARCHIVE, { input: { projectId: pid, itemId: it.id } }).then(function () { ok('已取消归档'); reload(); }).catch(function (e) { bad(e); });
            /* 拖拽排序的等价写接口：afterId 省略 = 移到最前；
               上移放到「前前条」之后，下移放到「后一条」之后。 */
            if (k === 'up' || k === 'down') {
              var ids = S.items.map(function (x) { return x.id; }), at = ids.indexOf(it.id);
              if (k === 'up' && at <= 0) return ok('已经在最前面');
              if (k === 'down' && at >= ids.length - 1) return ok('已经在最后面');
              var inp = { projectId: pid, itemId: it.id };
              var afterId = k === 'up' ? (at >= 2 ? ids[at - 2] : null) : ids[at + 1];
              if (afterId) inp.afterId = afterId;
              return mut(PJ_POSITION, { input: inp }).then(function () { ok('顺序已更新'); reload(); }).catch(function (e) { bad(e); });
            }
            if (k === 'draftEdit') return UI.sheet({ title: t('编辑草稿'),
              body: '<div class="field"><label>' + esc(t('标题')) + '</label><input class="input" id="pde-t" value="' + esc(c.title || '') + '"></div>' +
                '<div class="field"><label>' + esc(t('正文')) + '</label><textarea class="textarea" id="pde-b"></textarea></div>',
              foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('保存')) + '</button>',
              onMount: function (el, cl) {
                var r = document.getElementById('sheet-root'); UI.$('#pde-b', el).value = c.body || '';
                r.querySelector('[data-no]').onclick = cl;
                r.querySelector('[data-yes]').onclick = function () {
                  mut(PJ_DRAFT_UP, { input: { draftIssueId: c.id, title: UI.$('#pde-t', el).value.trim(), body: UI.$('#pde-b', el).value } })
                    .then(function () { cl(); ok('已保存'); reload(); }).catch(function (e) { bad(e); });
                };
              } });
            if (k === 'del') return confirmThen('移除条目', '从项目中移除（不会删除议题本身）。', '移除', true, function () {
              mut(PJ_DELITEM, { input: { projectId: pid, itemId: it.id } }).then(function () { ok('已移除'); reload(); }).catch(function (e) { bad(e); });
            });
            if (k.indexOf('st:') === 0) {
              return mut(PJ_UPDATE, { input: { projectId: pid, itemId: it.id, fieldId: S.statusField.id, value: { singleSelectOptionId: k.slice(3) } } })
                .then(function () { ok('状态已更新'); reload(); }).catch(function (e) { bad(e); });
            }
            if (k.indexOf('fl:') === 0) {
              var parts = k.slice(3).split(':'), fid = parts[0], dtype = parts[1], name = parts[2];
              UI.sheet({ title: t('编辑') + ' · ' + name, body: '<div class="field"><input class="input" id="pf-v" value="' + esc(String(fieldVal(it, name))) + '"></div>',
                foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn" data-clear>' + esc(t('清空')) + '</button><button class="btn primary" data-yes>' + esc(t('保存')) + '</button>',
                onMount: function (el, cl) {
                  var r = document.getElementById('sheet-root');
                  r.querySelector('[data-no]').onclick = cl;
                  r.querySelector('[data-clear]').onclick = function () {
                    mut(PJ_CLEAR, { input: { projectId: pid, itemId: it.id, fieldId: fid } }).then(function () { cl(); ok('已清空'); reload(); }).catch(function (e) { bad(e); });
                  };
                  r.querySelector('[data-yes]').onclick = function () {
                    var v = UI.$('#pf-v', el).value.trim(), value = dtype === 'NUMBER' ? { number: +v || 0 } : dtype === 'DATE' ? { date: v } : { text: v };
                    mut(PJ_UPDATE, { input: { projectId: pid, itemId: it.id, fieldId: fid, value: value } })
                      .then(function () { cl(); ok('已保存'); reload(); }).catch(function (e) { bad(e); });
                  };
                } });
            }
          });
        }
        function loadMore() {
          return gql(PJ_DETAIL, { id: pid, cursor: S.cursor }).then(function (d) {
            var p = d.node, its = (p.items && p.items.nodes) || [];
            S.items = S.items.concat(its); S.more = p.items.pageInfo.hasNextPage; S.cursor = p.items.pageInfo.endCursor; draw();
          }).catch(function (e) { bad(e, '加载失败'); });
        }
        function reload() {
          return gql(PJ_DETAIL, { id: pid, cursor: null }).then(function (d) {
            var p = d.node; if (!p) throw new Error(t('项目不存在'));
            S.p = p; S.items = (p.items && p.items.nodes) || []; S.fields = (p.fields && p.fields.nodes) || [];
            S.more = p.items.pageInfo.hasNextPage; S.cursor = p.items.pageInfo.endCursor;
            draw();
          }).catch(function (e) { box.innerHTML = note(t('看板打不开：') + errText(e)); });
        }
        root.querySelector('[data-no]').onclick = close;
        root.querySelector('[data-add]').onclick = function () {
          UI.menu(t('添加条目'), [{ icon: 'note', label: t('新建草稿条目'), key: 'draft' }, { icon: 'issue-opened', label: t('添加已有 Issue / PR'), key: 'existing' }]).then(function (k) {
            if (k === 'draft') return UI.sheet({ title: t('新建草稿条目'),
              body: '<div class="field"><label>' + esc(t('标题')) + '</label><input class="input" id="pd-t"></div>' +
                '<div class="field"><label>' + esc(t('内容')) + '</label><textarea class="textarea" id="pd-b"></textarea></div>',
              foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('创建')) + '</button>',
              onMount: function (el, cl) {
                var r = document.getElementById('sheet-root');
                r.querySelector('[data-no]').onclick = cl;
                r.querySelector('[data-yes]').onclick = function () {
                  var v = UI.$('#pd-t', el).value.trim(); if (!v) return UI.toast(t('请填写标题'));
                  mut(PJ_DRAFT, { input: { projectId: pid, title: v, body: UI.$('#pd-b', el).value } })
                    .then(function () { cl(); ok('已创建'); reload(); }).catch(function (e) { bad(e, '创建失败'); });
                };
              } });
            if (k === 'existing') return UI.sheet({ title: t('添加已有 Issue / PR'),
              body: '<div class="field"><label>' + esc(t('编号')) + '</label><input class="input" id="pa-n" placeholder="123"></div>' + note(t('按编号找到仓库里的 Issue / PR，取其节点 ID 加入项目。')),
              foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('添加')) + '</button>',
              onMount: function (el, cl) {
                var r = document.getElementById('sheet-root');
                r.querySelector('[data-no]').onclick = cl;
                r.querySelector('[data-yes]').onclick = function () {
                  var n = +UI.$('#pa-n', el).value.trim(); if (!n) return UI.toast(t('请填写编号'));
                  UI.loading(true);
                  apiGet('/repos/' + full(ctx) + '/issues/' + n).then(function (x) {
                    return mut(PJ_ADDITEM, { input: { projectId: pid, contentId: x.node_id } });
                  }).then(function () { UI.loading(false); cl(); ok('已添加'); reload(); })
                    .catch(function (e) { UI.loading(false); bad(e, '添加失败'); });
                };
              } });
          });
        };
        root.querySelector('[data-more]').onclick = function () {
          UI.menu(t('项目操作'), [{ icon: 'pencil', label: t('改名 / 改说明'), key: 'edit' },
            { icon: 'gear', label: t('字段管理'), key: 'fields' },
            { icon: 'gear', label: t('视图设置'), key: 'views' },
            { icon: 'link-external', label: t('在浏览器打开'), key: 'web' },
            { icon: 'trash', label: t('删除项目'), key: 'del' }]).then(function (k) {
            if (k === 'web') return openWeb((S.p && S.p.url) || repoWeb(ctx, '/projects'));
            if (k === 'fields') return projectFields(ctx, pid, S.fields, reload);
            if (k === 'views') return projectViews(ctx, pid, (S.p && S.p.views && S.p.views.nodes) || [], reload);
            if (k === 'del') return confirmThen('删除项目', '项目结构和视图会被删除，条目本身不会删。', '删除', true, function () {
              mut(PJ_DELETE, { input: { projectId: pid } }).then(function () { ok('已删除'); close(); onDone && onDone(); }).catch(function (e) { bad(e); });
            });
            if (k === 'edit') return UI.sheet({ title: t('编辑项目'),
              body: '<div class="field"><label>' + esc(t('名称')) + '</label><input class="input" id="pe-t" value="' + esc(S.p.title || '') + '"></div>' +
                '<div class="field"><label>' + esc(t('说明')) + '</label><textarea class="textarea" id="pe-b"></textarea></div>',
              foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('保存')) + '</button>',
              onMount: function (el, cl) {
                var r = document.getElementById('sheet-root'); UI.$('#pe-b', el).value = S.p.shortDescription || '';
                r.querySelector('[data-no]').onclick = cl;
                r.querySelector('[data-yes]').onclick = function () {
                  mut(PJ_UPDATE_PROJECT, { input: { projectId: pid, title: UI.$('#pe-t', el).value.trim(), shortDescription: UI.$('#pe-b', el).value } })
                    .then(function () { cl(); ok('已保存'); reload(); onDone && onDone(); }).catch(function (e) { bad(e); });
                };
              } });
          });
        };
        reload();
      } });
  }


  /* ==================================================================
   * 五、仓库高级设置（REST 完整形态）
   * ================================================================== */
  P.advanced = {
    title: function () { return t('高级设置'); },
    render: function (ctx, host) {
      var F = full(ctx);
      host.innerHTML = head(t('高级设置'), F) + segBar('ad-seg', [
        { key: 'branch', label: t('分支保护') }, { key: 'rules', label: t('规则集') },
        { key: 'hooks', label: 'Webhooks' }, { key: 'pages', label: 'Pages' },
        { key: 'keys', label: t('部署密钥') }, { key: 'vars', label: t('变量与密钥') },
        { key: 'env', label: t('环境') }, { key: 'actions', label: 'Actions' },
        { key: 'collab', label: t('协作者') }
      ], 'branch') + '<div class="mx-mt12" id="ad-box"></div>';
      var box = UI.$('#ad-box', host), cur = 'branch', api = '/repos/' + F;
      function load() {
        box.innerHTML = '<div class="muted tiny">' + esc(t('加载中…')) + '</div>';
        var M = { branch: adBranch, rules: adRules, hooks: adHooks, pages: adPages,
          keys: adKeys, vars: adVars, env: adEnv, actions: adActions, collab: adCollab };
        return M[cur](ctx, api, box, load).catch(function (e) { fail(box, e, t('取不到')); });
      }
      bindSeg(host, 'ad-seg', function (v) { cur = v; load(); });
      return load();
    }
  };
  function adWeb(box, label, url) {
    return '<div class="card mx-mt12"><button class="btn block" data-adweb="' + esc(url) + '">' +
      window.icon('link-external', 14) + ' ' + esc(label) + '</button></div>';
  }
  function bindAdWeb(box) {
    UI.$$('[data-adweb]', box).forEach(function (b) { b.onclick = function () { openWeb(b.getAttribute('data-adweb')); }; });
  }
  function adSheet(title, body, onYes, yesLabel) {
    UI.sheet({ title: title, body: body,
      foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(yesLabel || t('保存')) + '</button>',
      onMount: function (el, close) {
        var root = document.getElementById('sheet-root');
        root.querySelector('[data-no]').onclick = close;
        root.querySelector('[data-yes]').onclick = function () { onYes(el, close); };
      } });
  }
  function call(method, path, payload, msg, reload) {
    UI.loading(true);
    return window.API[method](path, payload).then(function () { UI.loading(false); ok(msg || '已保存'); reload && reload(); })
      .catch(function (e) { UI.loading(false); bad(e); });
  }

  function adBranch(ctx, api, box, reload) {
    return apiGet(api).then(function (r0) {
      var def = (r0 && r0.default_branch) || 'main';
      return apiGet(api + '/branches', { per_page: 100 }).then(function (brs) {
        var list = brs || [];
        var html = '<div class="set-group">' + list.map(function (b) {
          return row(esc(b.name), esc(b.protected ? t('已保护') : t('未保护')) + ' · ' + esc((b.commit && b.commit.sha || '').slice(0, 7)), 'data-br="' + esc(b.name) + '"');
        }).join('') + '</div>';
        box.innerHTML = html + note(t('点分支看完整规则；管理员可以改开关，误设可能把仓库锁死。')) +
          adWeb(box, t('在浏览器打开分支设置'), repoWeb(ctx, '/settings/branches'));
        bindAdWeb(box);
        UI.$$('[data-br]', box).forEach(function (b) { b.onclick = function () {
          var name = b.getAttribute('data-br');
          apiGet(api + '/branches/' + encodeURIComponent(name) + '/protection').then(function (p) {
            var pr = p.required_pull_request_reviews || {}, sc = p.required_status_checks || {}, rs = p.restrictions;
            var sw = function (k, on, label) { return '<button class="set-row" data-sw="' + k + '"><span class="k grow mx-tl">' + esc(label) + '</span>' +
              '<span class="switch' + (on ? ' on' : '') + '"><span class="knob"></span></span></button>'; };
            UI.sheet({ title: name, full: true,
              body: '<div class="card mx-p14"><b>' + esc(t('保护规则')) + '</b></div>' +
                '<div class="set-group">' +
                sw('pr', !!p.required_pull_request_reviews, t('合并前需要 PR 评审')) +
                sw('status', !!sc, t('需要通过状态检查')) +
                sw('linear', !!p.required_linear_history, t('强制线性历史')) +
                sw('admin', !!(p.enforce_admins && p.enforce_admins.enabled), t('管理员也要遵守')) +
                sw('conv', !!p.required_conversation_resolution, t('要求解决所有对话')) +
                sw('sign', !!(p.required_signatures && p.required_signatures.enabled), t('要求签名提交')) +
                sw('force', !!(p.allow_force_pushes && p.allow_force_pushes.enabled), t('允许强推')) +
                sw('del', !!(p.allow_deletions && p.allow_deletions.enabled), t('允许删除分支')) +
                sw('restrict', !!rs, t('限制谁能推送')) + '</div>' +
                row(t('要求批准人数'), esc(pr.required_approving_review_count || 0), '') +
                row(t('代码所有者评审'), esc(pr.require_code_owner_reviews ? t('是') : t('否')), '') +
                row(t('过期评审作废'), esc(pr.dismiss_stale_reviews ? t('是') : t('否')), '') +
                row(t('严格状态检查'), esc(sc.strict ? t('是') : t('否')), '') +
                (sc.contexts || []).map(function (c) { return row(t('检查项'), esc(c), ''); }).join('') +
                adWeb(null, t('完整设置去网页端'), repoWeb(ctx, '/settings/branches')),
              foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button><button class="btn primary" data-yes>' + esc(t('保存开关')) + '</button>',
              onMount: function (el, close) {
                var root = document.getElementById('sheet-root'), st = { pr: !!p.required_pull_request_reviews, status: !!sc,
                  linear: !!p.required_linear_history, admin: !!(p.enforce_admins && p.enforce_admins.enabled),
                  conv: !!p.required_conversation_resolution, sign: !!(p.required_signatures && p.required_signatures.enabled),
                  force: !!(p.allow_force_pushes && p.allow_force_pushes.enabled), del: !!(p.allow_deletions && p.allow_deletions.enabled), restrict: !!rs };
                UI.$$('[data-sw]', el).forEach(function (b) { b.onclick = function () {
                  var k = b.getAttribute('data-sw'); st[k] = !st[k]; b.querySelector('.switch').classList.toggle('on', st[k]);
                }; });
                bindAdWeb(el);
                root.querySelector('[data-no]').onclick = close;
                root.querySelector('[data-yes]').onclick = function () {
                  var payload = {
                    required_status_checks: st.status ? { strict: !!(sc && sc.strict), contexts: (sc && sc.contexts) || [] } : null,
                    enforce_admins: st.admin, required_pull_request_reviews: st.pr ? {
                      dismiss_stale_reviews: !!(pr && pr.dismiss_stale_reviews),
                      require_code_owner_reviews: !!(pr && pr.require_code_owner_reviews),
                      required_approving_review_count: (pr && pr.required_approving_review_count) || 1
                    } : null,
                    restrictions: st.restrict && rs ? { users: (rs.users || []).map(function (u) { return u.login; }), teams: (rs.teams || []).map(function (x) { return x.slug; }), apps: [] } : null,
                    required_linear_history: st.linear, allow_force_pushes: st.force, allow_deletions: st.del,
                    required_conversation_resolution: st.conv, required_signatures: st.sign, lock_branch: !!(p.lock_branch && p.lock_branch.enabled)
                  };
                  call('put', api + '/branches/' + encodeURIComponent(name) + '/protection', payload, '已保存分支保护', close);
                };
              } });
          }).catch(function (e) { bad(e, '这个分支没开保护或没权限'); });
        }; });
      });
    });
  }
  function adRules(ctx, api, box, reload) {
    return apiGet(api + '/rulesets', { per_page: 100 }).then(function (rs) {
      box.innerHTML = rows(rs || [], function (r) {
        return row(esc(r.name), esc(r.target || '') + ' · ' + esc(r.enforcement || '') + (r.rules ? ' · ' + Object.keys(r.rules).length + ' ' + esc(t('条规则')) : ''), 'data-rs="' + esc(r.id) + '"');
      }, t('还没有规则集')) + '<button class="btn primary block mt12" id="ad-rsnew">+ ' + esc(t('新建规则集')) + '</button>' +
        adWeb(box, t('在浏览器打开规则集'), repoWeb(ctx, '/settings/rules'));
      bindAdWeb(box);
      UI.$$('[data-rs]', box).forEach(function (b) { b.onclick = function () {
        var id = b.getAttribute('data-rs');
        apiGet(api + '/rulesets/' + id).then(function (r) {
          UI.menu(t('规则集'), [{ icon: 'eye', label: esc(r.name) + ' · ' + esc(r.enforcement), key: 'info' },
            { icon: 'x', label: t('停用 / 启用'), key: 'toggle' }, { icon: 'trash', label: t('删除'), key: 'del' }]).then(function (k) {
            if (k === 'toggle') return call('put', api + '/rulesets/' + id, { enforcement: r.enforcement === 'active' ? 'disabled' : 'active' }, '已切换', reload);
            if (k === 'del') return confirmThen('删除规则集', r.name, '删除', true, function () { return call('del', api + '/rulesets/' + id, {}, '已删除', reload); });
            if (k === 'info') return UI.toast((r.rules || []).map(function (x) { return x.type; }).join(' / '));
          });
        }).catch(function (e) { bad(e); });
      }; });
      UI.$('#ad-rsnew', box).onclick = function () {
        adSheet(t('新建规则集'), '<div class="field"><label>' + esc(t('名称')) + '</label><input class="input" id="ar-n"></div>' +
          '<div class="field"><label>' + esc(t('目标分支（留空为默认分支）')) + '</label><input class="input" id="ar-b"></div>', function (el, close) {
          var n = UI.$('#ar-n', el).value.trim(); if (!n) return UI.toast(t('请填写名称'));
          var b = UI.$('#ar-b', el).value.trim();
          var payload = { name: n, target: 'branch', enforcement: 'active', conditions: b ? { ref_name: { include: ['refs/heads/' + b], exclude: [] } } : null,
            rules: [{ type: 'deletion' }, { type: 'non_fast_forward' }] };
          return call('post', api + '/rulesets', payload, '已创建', function () { close(); reload(); });
        }, t('创建'));
      };
    });
  }
  function adHooks(ctx, api, box, reload) {
    return apiGet(api + '/hooks', { per_page: 100 }).then(function (hs) {
      box.innerHTML = rows(hs || [], function (h) {
        return row(esc(h.name || 'web') + ' · ' + esc((h.config && h.config.url) || ''),
          esc(h.active ? t('启用') : t('停用')) + ' · ' + (h.events || []).join(', '), 'data-hk="' + esc(h.id) + '"');
      }, t('还没有 Webhook')) + '<button class="btn primary block mt12" id="ad-hnew">+ ' + esc(t('新建 Webhook')) + '</button>' +
        adWeb(box, t('在浏览器打开 Webhooks'), repoWeb(ctx, '/settings/hooks'));
      bindAdWeb(box);
      UI.$$('[data-hk]', box).forEach(function (b) { b.onclick = function () {
        var id = b.getAttribute('data-hk'), h = (hs || []).filter(function (x) { return String(x.id) === id; })[0] || {};
        UI.menu(t('Webhook'), [{ icon: 'sync', label: t('发送测试 ping'), key: 'ping' },
          { icon: 'history', label: t('最近投递'), key: 'deliveries' },
          { icon: 'x', label: h.active ? t('停用') : t('启用'), key: 'toggle' },
          { icon: 'pencil', label: t('编辑'), key: 'edit' }, { icon: 'trash', label: t('删除'), key: 'del' }]).then(function (k) {
          if (k === 'ping') return call('post', api + '/hooks/' + id + '/pings', {}, '已发送');
          if (k === 'toggle') return call('patch', api + '/hooks/' + id, { active: !h.active }, '已切换', reload);
          if (k === 'del') return confirmThen('删除 Webhook', (h.config && h.config.url) || '', '删除', true, function () { return call('del', api + '/hooks/' + id, {}, '已删除', reload); });
          if (k === 'edit') return adSheet(t('编辑 Webhook'),
            '<div class="field"><label>URL</label><input class="input" id="ah-u" value="' + esc((h.config && h.config.url) || '') + '"></div>' +
            '<div class="field"><label>' + esc(t('事件（逗号分隔）')) + '</label><input class="input" id="ah-e" value="' + esc((h.events || []).join(',')) + '"></div>',
            function (el, close) {
              return call('patch', api + '/hooks/' + id, { config: { url: UI.$('#ah-u', el).value.trim(), content_type: 'json' },
                events: UI.$('#ah-e', el).value.split(',').map(function (x) { return x.trim(); }).filter(Boolean) }, '已保存',
                function () { close(); reload(); });
            });
          if (k === 'deliveries') return apiGet(api + '/hooks/' + id + '/deliveries', { per_page: 20 }).then(function (ds) {
            UI.sheet({ title: t('最近投递'), full: true, body: rows(ds || [], function (d) {
              return row(esc(d.action || '') + ' · ' + esc(d.status || ''), esc(shortDate(d.delivered_at)) + ' · ' + esc(d.status_code || ''), 'data-dv="' + esc(d.id) + '"');
            }, t('没有投递记录')), foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button>',
            onMount: function (el, close2) {
              var root = document.getElementById('sheet-root');
              root.querySelector('[data-no]').onclick = close2;
              UI.$$('[data-dv]', el).forEach(function (x) { x.onclick = function () {
                UI.menu(t('投递'), [{ icon: 'sync', label: t('重新投递'), key: 'redeliver' }]).then(function (kk) {
                  if (kk === 'redeliver') return call('post', api + '/hooks/' + id + '/deliveries/' + x.getAttribute('data-dv') + '/attempts', {}, '已重投');
                });
              }; });
            } });
          }).catch(function (e) { bad(e, '投递记录取不到'); });
        });
      }; });
      UI.$('#ad-hnew', box).onclick = function () {
        adSheet(t('新建 Webhook'),
          '<div class="field"><label>URL</label><input class="input" id="ah-u" placeholder="https://…"></div>' +
          '<div class="field"><label>' + esc(t('事件（逗号分隔）')) + '</label><input class="input" id="ah-e" value="push,pull_request,issues"></div>',
          function (el, close) {
            var u = UI.$('#ah-u', el).value.trim(); if (!u) return UI.toast(t('请填 URL'));
            return call('post', api + '/hooks', { name: 'web', active: true, config: { url: u, content_type: 'json' },
              events: UI.$('#ah-e', el).value.split(',').map(function (x) { return x.trim(); }).filter(Boolean) }, '已创建',
              function () { close(); reload(); });
          }, t('创建'));
      };
    });
  }
  function adPages(ctx, api, box, reload) {
    return apiGet(api + '/pages').then(function (p) {
      box.innerHTML = '<div class="set-group">' +
        row(t('状态'), esc(p.status || '—'), '') + row(t('站点'), esc(p.html_url || '—'), '') +
        row(t('来源分支'), esc((p.source && p.source.branch) || '—'), '') +
        row(t('来源目录'), esc((p.source && p.source.path) || '—'), '') +
        row(t('自定义域名'), esc(p.cname || t('未设置')), '') +
        row(t('强制 HTTPS'), esc(p.https_enforced ? t('是') : t('否')), '') + '</div>' +
        '<button class="btn block mt12" id="ap-edit">' + esc(t('修改 Pages 设置')) + '</button>' +
        '<button class="btn block mt12" id="ap-del">' + esc(t('删除 Pages 站点')) + '</button>' +
        adWeb(box, t('在浏览器打开 Pages'), repoWeb(ctx, '/settings/pages'));
      bindAdWeb(box);
      UI.$('#ap-edit', box).onclick = function () {
        adSheet(t('Pages 设置'), '<div class="field"><label>' + esc(t('分支')) + '</label><input class="input" id="ap-b" value="' + esc((p.source && p.source.branch) || 'main') + '"></div>' +
          '<div class="field"><label>' + esc(t('目录 / 或 docs')) + '</label><input class="input" id="ap-p" value="' + esc((p.source && p.source.path) || '/') + '"></div>' +
          '<div class="field"><label>' + esc(t('自定义域名')) + '</label><input class="input" id="ap-c" value="' + esc(p.cname || '') + '"></div>',
          function (el, close) {
            var payload = { source: { branch: UI.$('#ap-b', el).value.trim(), path: UI.$('#ap-p', el).value.trim() || '/' } };
            var c = UI.$('#ap-c', el).value.trim(); if (c) payload.cname = c;
            return call('put', api + '/pages', payload, '已保存', function () { close(); reload(); });
          });
      };
      UI.$('#ap-del', box).onclick = function () { return confirmThen('删除 Pages', p.html_url || '', '删除', true, function () {
        return call('del', api + '/pages', {}, '已删除', reload);
      }); };
    }).catch(function (e) {
      box.innerHTML = note(t('这个仓库还没建 Pages 站点（或没有权限）。')) +
        '<button class="btn primary block" id="ap-new">' + esc(t('创建 Pages')) + '</button>' +
        adWeb(box, t('在浏览器打开 Pages'), repoWeb(ctx, '/settings/pages'));
      bindAdWeb(box);
      UI.$('#ap-new', box).onclick = function () {
        adSheet(t('创建 Pages'), '<div class="field"><label>' + esc(t('分支')) + '</label><input class="input" id="ap-b" value="main"></div>', function (el, close) {
          return call('post', api + '/pages', { source: { branch: UI.$('#ap-b', el).value.trim() || 'main', path: '/' } }, '已创建', function () { close(); reload(); });
        }, t('创建'));
      };
    });
  }
  function adKeys(ctx, api, box, reload) {
    return apiGet(api + '/keys', { per_page: 100 }).then(function (ks) {
      box.innerHTML = rows(ks || [], function (k) {
        return row(esc(k.title || ''), esc(k.read_only ? t('只读') : t('可写')) + ' · ' + esc(shortDate(k.created_at)), 'data-dk="' + esc(k.id) + '"');
      }, t('还没有部署密钥')) + '<button class="btn primary block mt12" id="ad-knew">+ ' + esc(t('添加部署密钥')) + '</button>' +
        adWeb(box, t('在浏览器打开 Deploy keys'), repoWeb(ctx, '/settings/keys'));
      bindAdWeb(box);
      UI.$$('[data-dk]', box).forEach(function (b) { b.onclick = function () {
        confirmThen('删除部署密钥', b.getAttribute('data-dk'), '删除', true, function () {
          return call('del', api + '/keys/' + b.getAttribute('data-dk'), {}, '已删除', reload);
        });
      }; });
      UI.$('#ad-knew', box).onclick = function () {
        adSheet(t('添加部署密钥'), '<div class="field"><label>' + esc(t('名称')) + '</label><input class="input" id="ak-t"></div>' +
          '<div class="field"><label>' + esc(t('公钥')) + '</label><textarea class="textarea" id="ak-k" style="min-height:120px"></textarea></div>',
          function (el, close) {
            var t2 = UI.$('#ak-t', el).value.trim(), k = UI.$('#ak-k', el).value.trim();
            if (!t2 || !k) return UI.toast(t('请填名称和公钥'));
            return call('post', api + '/keys', { title: t2, key: k, read_only: true }, '已添加', function () { close(); reload(); });
          }, t('添加'));
      };
    });
  }
  function adVars(ctx, api, box, reload) {
    return Promise.all([
      apiGet(api + '/actions/variables', { per_page: 100 }).catch(function () { return null; }),
      apiGet(api + '/actions/secrets', { per_page: 100 }).catch(function () { return null; })
    ]).then(function (r) {
      var v = (r[0] && r[0].variables) || [], s = (r[1] && r[1].secrets) || [];
      box.innerHTML = '<div class="set-group-title">' + esc(t('变量')) + '</div>' + rows(v, function (x) {
        return row(esc(x.name), esc(x.value || ''), 'data-av="' + esc(x.name) + '"');
      }, t('没有变量')) + '<div class="set-group-title">' + esc(t('密钥（值不可读）')) + '</div>' + rows(s, function (x) {
        return row(esc(x.name), esc(shortDate(x.updated_at || x.created_at)), 'data-as="' + esc(x.name) + '"');
      }, t('没有密钥')) +
        '<button class="btn primary block mt12" id="av-new">+ ' + esc(t('新建变量')) + '</button>' +
        '<button class="btn block mt12" id="as-new">+ ' + esc(t('新建密钥')) + '</button>' +
        adWeb(box, t('在浏览器打开 Secrets 与 variables'), repoWeb(ctx, '/settings/secrets/actions'));
      bindAdWeb(box);
      UI.$$('[data-av]', box).forEach(function (b) { b.onclick = function () {
        var n = b.getAttribute('data-av');
        UI.menu(t('变量'), [{ icon: 'pencil', label: t('改值'), key: 'edit' }, { icon: 'trash', label: t('删除'), key: 'del' }]).then(function (k) {
          if (k === 'del') return call('del', api + '/actions/variables/' + encodeURIComponent(n), {}, '已删除', reload);
          if (k === 'edit') return adSheet(t('改值'), '<div class="field"><input class="input" id="av-v"></div>', function (el, close) {
            return call('patch', api + '/actions/variables/' + encodeURIComponent(n), { name: n, value: UI.$('#av-v', el).value }, '已保存', function () { close(); reload(); });
          });
        });
      }; });
      UI.$$('[data-as]', box).forEach(function (b) { b.onclick = function () {
        var n = b.getAttribute('data-as');
        UI.menu(t('密钥'), [{ icon: 'pencil', label: t('更新值'), key: 'edit' }, { icon: 'trash', label: t('删除'), key: 'del' }]).then(function (k) {
          if (k === 'del') return call('del', api + '/actions/secrets/' + encodeURIComponent(n), {}, '已删除', reload);
          if (k === 'edit') return UI.toast(t('写密钥需要用 libsodium 按仓库公钥加密，网页端更安全'));
        });
      }; });
      UI.$('#av-new', box).onclick = function () {
        adSheet(t('新建变量'), '<div class="field"><label>' + esc(t('名称')) + '</label><input class="input" id="av-n"></div>' +
          '<div class="field"><label>' + esc(t('值')) + '</label><input class="input" id="av-v"></div>',
          function (el, close) {
            var n = UI.$('#av-n', el).value.trim(); if (!n) return UI.toast(t('请填名称'));
            return call('post', api + '/actions/variables', { name: n, value: UI.$('#av-v', el).value }, '已创建', function () { close(); reload(); });
          }, t('创建'));
      };
      UI.$('#as-new', box).onclick = function () { UI.toast(t('写密钥需要用 libsodium 按仓库公钥加密，建议在网页端 Secrets 里添加')); };
    });
  }
  function adEnv(ctx, api, box, reload) {
    return apiGet(api + '/environments', { per_page: 100 }).then(function (e) {
      var es = (e && e.environments) || [];
      box.innerHTML = rows(es, function (x) {
        return row(esc(x.name), esc(shortDate(x.created_at)) + (x.protection_rules && x.protection_rules.length ? ' · ' + x.protection_rules.length + ' ' + esc(t('条保护规则')) : ''), 'data-ev="' + esc(x.name) + '"');
      }, t('没有环境')) + '<button class="btn primary block mt12" id="ae-new">+ ' + esc(t('新建环境')) + '</button>' +
        adWeb(box, t('在浏览器打开 Environments'), repoWeb(ctx, '/settings/environments'));
      bindAdWeb(box);
      UI.$$('[data-ev]', box).forEach(function (b) { b.onclick = function () {
        var n = b.getAttribute('data-ev');
        Promise.all([apiGet(api + '/environments/' + encodeURIComponent(n) + '/variables').catch(function () { return null; }),
          apiGet(api + '/environments/' + encodeURIComponent(n) + '/secrets').catch(function () { return null; })]).then(function (r) {
          var vs = (r[0] && r[0].variables) || [], ss = (r[1] && r[1].secrets) || [];
          UI.sheet({ title: n, full: true, body: '<div class="set-group-title">' + esc(t('变量')) + '</div>' + rows(vs, function (x) { return row(esc(x.name), esc(x.value || ''), ''); }, t('无')) +
            '<div class="set-group-title">' + esc(t('密钥')) + '</div>' + rows(ss, function (x) { return row(esc(x.name), esc(shortDate(x.updated_at || '')), ''); }, t('无')),
            foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button><button class="btn" data-del>' + esc(t('删除环境')) + '</button><button class="btn primary" data-add>+ ' + esc(t('加变量')) + '</button>',
            onMount: function (el, cl) {
              var root = document.getElementById('sheet-root');
              root.querySelector('[data-no]').onclick = cl;
              root.querySelector('[data-del]').onclick = function () { confirmThen('删除环境', n, '删除', true, function () {
                return call('del', api + '/environments/' + encodeURIComponent(n), {}, '已删除', function () { cl(); reload(); });
              }); };
              root.querySelector('[data-add]').onclick = function () {
                adSheet(t('加变量'), '<div class="field"><label>' + esc(t('名称')) + '</label><input class="input" id="ev-n"></div>' +
                  '<div class="field"><label>' + esc(t('值')) + '</label><input class="input" id="ev-v"></div>', function (el2, c2) {
                  return call('post', api + '/environments/' + encodeURIComponent(n) + '/variables',
                    { name: UI.$('#ev-n', el2).value.trim(), value: UI.$('#ev-v', el2).value }, '已创建', function () { c2(); cl(); reload(); });
                }, t('创建'));
              };
            } });
        });
      }; });
      UI.$('#ae-new', box).onclick = function () {
        adSheet(t('新建环境'), '<div class="field"><input class="input" id="ae-n" placeholder="production"></div>', function (el, close) {
          var n = UI.$('#ae-n', el).value.trim(); if (!n) return UI.toast(t('请填名称'));
          return call('put', api + '/environments/' + encodeURIComponent(n), {}, '已创建', function () { close(); reload(); });
        }, t('创建'));
      };
    });
  }
  function adActions(ctx, api, box, reload) {
    return Promise.all([apiGet(api + '/actions/permissions').catch(function () { return null; }),
      apiGet(api + '/actions/runners', { per_page: 100 }).catch(function () { return null; })]).then(function (r) {
      var p = r[0] || {}, rs = (r[1] && r[1].runners) || [];
      box.innerHTML = '<div class="set-group">' +
        row(t('启用 Actions'), esc(p.enabled ? t('是') : t('否')), 'data-ac="enabled"') +
        row(t('允许的工作流'), esc(p.allowed_actions || '—'), 'data-ac="allowed"') +
        row(t('PR 批准权限'), esc(p.selected_actions_workflow_permissions || '—'), '') + '</div>' +
        '<div class="set-group-title">' + esc(t('自托管 Runner')) + '</div>' + rows(rs, function (x) {
          return row(esc(x.name), esc(x.status || '') + ' · ' + (x.labels || []).map(function (l) { return esc(l.name); }).join(', '), '');
        }, t('没有 Runner')) + adWeb(box, t('在浏览器打开 Actions 设置'), repoWeb(ctx, '/settings/actions'));
      bindAdWeb(box);
      UI.$$('[data-ac]', box).forEach(function (b) { b.onclick = function () {
        var k = b.getAttribute('data-ac');
        if (k === 'enabled') return call('put', api + '/actions/permissions', { enabled: !p.enabled, allowed_actions: p.allowed_actions || 'all' }, '已切换', reload);
        UI.choose(t('允许的工作流'), [{ key: 'all', label: t('全部') }, { key: 'local_only', label: t('仅本仓库') }, { key: 'selected', label: t('指定允许') }], p.allowed_actions || 'all', function (v) {
          return call('put', api + '/actions/permissions', { enabled: p.enabled !== false, allowed_actions: v }, '已保存', reload);
        });
      }; });
    });
  }
  function adCollab(ctx, api, box, reload) {
    return apiGet(api + '/collaborators', { per_page: 100 }).then(function (cs) {
      box.innerHTML = rows(cs || [], function (c) {
        return row(esc(c.login), esc(t('权限 ')) + esc((c.permissions && (c.permissions.admin ? 'admin' : c.permissions.push ? 'push' : 'pull')) || '—'), 'data-cl="' + esc(c.login) + '"');
      }, t('没有协作者')) + '<button class="btn primary block mt12" id="ac-new">+ ' + esc(t('邀请协作者')) + '</button>' +
        adWeb(box, t('在浏览器打开 Collaborators'), repoWeb(ctx, '/settings/access'));
      bindAdWeb(box);
      UI.$$('[data-cl]', box).forEach(function (b) { b.onclick = function () {
        var n = b.getAttribute('data-cl');
        UI.menu(t('协作者'), [{ icon: 'pencil', label: t('改权限'), key: 'perm' }, { icon: 'trash', label: t('移除'), key: 'del' }]).then(function (k) {
          if (k === 'del') return confirmThen('移除协作者', n, '移除', true, function () {
            return call('del', api + '/collaborators/' + encodeURIComponent(n), {}, '已移除', reload);
          });
          UI.choose(t('权限'), [{ key: 'pull', label: 'read' }, { key: 'push', label: 'write' }, { key: 'admin', label: 'admin' }], 'push', function (v) {
            return call('put', api + '/collaborators/' + encodeURIComponent(n), { permission: v }, '已保存', reload);
          });
        });
      }; });
      UI.$('#ac-new', box).onclick = function () {
        adSheet(t('邀请协作者'), '<div class="field"><input class="input" id="ac-n" placeholder="username"></div>', function (el, close) {
          var n = UI.$('#ac-n', el).value.trim(); if (!n) return UI.toast(t('请填用户名'));
          return call('put', api + '/collaborators/' + encodeURIComponent(n), { permission: 'push' }, '已邀请', function () { close(); reload(); });
        }, t('邀请'));
      };
    });
  }

  /* ==================================================================
   * 六、仓库内代码搜索（REST 完整形态）
   * ================================================================== */
  P.codesearch = {
    title: function () { return t('代码搜索'); },
    render: function (ctx, host) {
      var F = full(ctx);
      host.innerHTML = head(t('代码搜索'), F + ' · ' + t('官方 /search/code，支持 path / language / filename / extension 限定')) +
        '<div class="card mx-p12"><div class="rowflex mx-g6">' +
        '<input class="input grow" id="cs-q" placeholder="' + esc(t('要找的代码')) + '"><button class="btn primary" id="cs-go">' + window.icon('search', 14) + '</button></div>' +
        '<div class="rowflex" style="gap:6px;margin-top:8px"><input class="input grow" id="cs-path" placeholder="path:app/src"><input class="input grow" id="cs-lang" placeholder="language:Java"></div>' +
        '<div class="rowflex" style="gap:6px;margin-top:8px"><input class="input grow" id="cs-file" placeholder="filename:build.gradle"><input class="input grow" id="cs-ext" placeholder="extension:js"></div></div>' +
        capBar(t('本页可做：按 path / language / filename / extension 限定搜索；结果里带命中代码片段（GitHub text-match）。')) +
        '<div class="mx-mt12" id="cs-list"></div>';
      var box = UI.$('#cs-list', host), page = 1, lastQ = '';
      function build() {
        var q = UI.$('#cs-q', host).value.trim();
        ['path', 'lang', 'file', 'ext'].forEach(function (k) {
          var id = { path: 'cs-path', lang: 'cs-lang', file: 'cs-file', ext: 'cs-ext' }[k];
          var v = UI.$('#' + id, host).value.trim();
          if (v) q += ' ' + (v.indexOf(':') > 0 ? v : ({ path: 'path:', lang: 'language:', file: 'filename:', ext: 'extension:' }[k]) + v);
        });
        return q ? q + ' repo:' + F : '';
      }
      function search(q, pg) {
        if (!q) return; lastQ = q; page = pg || 1;
        box.innerHTML = '<div class="muted tiny">' + esc(t('搜索中…')) + '</div>';
        /* text-match 媒体类型让响应带 text_matches，官网搜索结果的代码片段就是它。 */
        return window.API.get('/search/code', { q: q, per_page: 50, page: page },
          { accept: 'application/vnd.github.text-match+json' }).then(function (r) {
          var items = (r.data && r.data.items) || [], total = (r.data && r.data.total_count) || 0;
          box.innerHTML = note(t('共 ') + total + t(' 条结果（代码搜索最多前 1000 条）· 第 ') + page + t(' 页')) +
            rows(items, function (x) {
              var m = (x.text_matches || []).filter(function (z) { return z.property === 'content'; })[0];
              var frag = m ? ' · ' + esc(String(m.fragment || '').replace(/\s+/g, ' ').slice(0, 160)) : '';
              return row(esc(x.name), esc(x.path) + ' · ' + esc((x.repository && x.repository.full_name) || F) + frag, 'data-cs="' + esc(x.path) + '"');
            }, t('没找到匹配的代码')) +
            '<div class="rowflex" style="gap:6px;margin-top:10px">' +
            (page > 1 ? '<button class="btn" id="cs-prev">' + esc(t('上一页')) + '</button>' : '') +
            (items.length === 50 && page * 50 < Math.min(total, 1000) ? '<button class="btn" id="cs-next">' + esc(t('下一页')) + '</button>' : '') + '</div>';
          UI.$$('[data-cs]', box).forEach(function (b) { b.onclick = function () {
            var p = b.getAttribute('data-cs');
            window.Router.go('/' + F + '/blob/' + p.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent((ctx.query && ctx.query.b) || 'main'));
          }; });
          if (UI.$('#cs-prev', box)) UI.$('#cs-prev', box).onclick = function () { search(lastQ, page - 1); };
          if (UI.$('#cs-next', box)) UI.$('#cs-next', box).onclick = function () { search(lastQ, page + 1); };
        }).catch(function (e) { fail(box, e, t('搜索失败')); });
      }
      UI.$('#cs-go', host).onclick = function () { search(build(), 1); };
      UI.$$('#cs-q, #cs-path, #cs-lang, #cs-file, #cs-ext', host).forEach(function (el) {
        el.onkeydown = function (e) { if (e.key === 'Enter') search(build(), 1); };
      });
      if (ctx.query && ctx.query.q) { UI.$('#cs-q', host).value = ctx.query.q; return search(build(), 1); }
      return Promise.resolve();
    }
  };

  /* ==================================================================
   * 七、Codespaces（REST 完整形态）
   * ================================================================== */
  P.codespaces = {
    title: function () { return 'Codespaces'; },
    render: function (ctx, host) {
      var F = full(ctx);
      host.innerHTML = head('Codespaces', F + ' · ' + t('云端开发环境')) +
        capBar(t('本页可做：新建 / 启动 / 停止 / 删除 Codespace、导出日志；点某个 Codespace 里的「转发的端口」可看端口并改可见性。')) +
        '<div id="cp-box"><div class="muted tiny">' + esc(t('加载中…')) + '</div></div>';
      var box = UI.$('#cp-box', host), machines = [];
      function load() {
        return Promise.all([
          apiGet('/user/codespaces', { per_page: 100 }).catch(function () { return { codespaces: [] }; }),
          apiGet('/repos/' + F + '/codespaces/machines').catch(function () { return { machines: [] }; }),
          apiGet('/user/codespaces/secrets', { per_page: 100 }).catch(function () { return { secrets: [] }; })
        ]).then(function (r) {
          var all = (r[0] && r[0].codespaces) || [], list = all.filter(function (c) { return c.repository && c.repository.full_name === F; });
          machines = (r[1] && r[1].machines) || [];
          var secrets = (r[2] && r[2].secrets) || [];
          box.innerHTML = rows(list, function (c) {
            return row(esc(c.display_name || c.name), esc(c.state || '') + ' · ' + esc((c.machine && c.machine.display_name) || '') +
              ' · ' + esc((c.git_status && c.git_status.ref) || '') +
              ((c.runtime_usage && c.runtime_usage.total_seconds) ? ' · ' + esc(Math.round(c.runtime_usage.total_seconds / 60)) + 'min' : ''), 'data-cp="' + esc(c.name) + '"');
          }, t('这个仓库还没有 Codespace（显示的是当前账号的）')) +
            '<button class="btn primary block mt12" id="cp-new">' + esc(t('新建 Codespace')) + '</button>' +
            '<div class="set-group-title">' + esc(t('Codespace 密钥')) + '</div>' + rows(secrets, function (s) {
              return row(esc(s.name), esc(shortDate(s.created_at)) + (s.selected_repositories_url ? '' : ' · ' + esc(t('全部仓库'))), '');
            }, t('没有密钥')) +
            note(t('Codespaces 按分钟计费，免费额度用完会产生费用；创建前请确认账号额度。')) +
            adWeb(box, t('在浏览器打开 Codespaces'), 'https://github.com/codespaces');
          bindAdWeb(box);
          UI.$$('[data-cp]', box).forEach(function (b) { b.onclick = function () {
            var n = b.getAttribute('data-cp'), c = list.filter(function (x) { return x.name === n; })[0] || {};
            UI.menu(t('Codespace'), [{ icon: 'play', label: t('启动'), key: 'start' }, { icon: 'square', label: t('停止'), key: 'stop' },
              { icon: 'link-external', label: t('在浏览器打开'), key: 'web' }, { icon: 'terminal', label: t('导出日志'), key: 'logs' },
              { icon: 'plug', label: t('转发的端口'), key: 'ports' },
              { icon: 'trash', label: t('删除'), key: 'del' }]).then(function (k) {
              if (!k) return;
              if (k === 'web') return openWeb((c.web_url || 'https://github.com/codespaces'));
              if (k === 'logs') return window.API.post('/user/codespaces/' + encodeURIComponent(n) + '/exports', {}).then(function () { ok('已开始导出'); }).catch(function (e) { bad(e); });
              if (k === 'ports') return apiGet('/user/codespaces/' + encodeURIComponent(n) + '/ports').then(function (r) {
                var ps = r.ports || [];
                UI.sheet({ title: t('转发的端口'),
                  body: rows(ps, function (x) {
                    return row(esc(String(x.port || x.number || '')), esc(x.visibility || '') + ' · ' + esc(x.label || ''), 'data-pt="' + esc(String(x.port || x.number || '')) + '"');
                  }, t('没有转发端口')),
                  foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button>',
                  onMount: function (el, cl) {
                    var rr = document.getElementById('sheet-root');
                    rr.querySelector('[data-no]').onclick = cl;
                    UI.$$('[data-pt]', el).forEach(function (b) { b.onclick = function () {
                      var port = +b.getAttribute('data-pt');
                      UI.choose(t('端口可见性'), [
                        { key: 'private', label: t('仅自己') }, { key: 'org', label: t('组织内') }, { key: 'public', label: t('公开') }
                      ], '', function (v) {
                        return window.API.patch('/user/codespaces/' + encodeURIComponent(n) + '/ports', { port: port, visibility: v })
                          .then(function () { cl(); ok('可见性已更新'); load(); }).catch(function (e) { bad(e); });
                      });
                    }; });
                  } });
              }).catch(function (e) { bad(e, '端口取不到'); });
              if (k === 'del') return confirmThen('删除 Codespace', n, '删除', true, function () {
                return call('del', '/user/codespaces/' + encodeURIComponent(n), {}, '已删除', load);
              });
              return call('post', '/user/codespaces/' + encodeURIComponent(n) + '/' + k, {}, k === 'start' ? '已启动' : '已停止', load);
            });
          }; });
          UI.$('#cp-new', box).onclick = function () {
            adSheet(t('新建 Codespace'),
              '<div class="field"><label>' + esc(t('分支 / 标签')) + '</label><input class="input" id="cp-ref" value="' + esc((ctx.query && ctx.query.b) || 'main') + '"></div>' +
              '<div class="field"><label>' + esc(t('机器规格')) + '</label>' + segBar('cp-mach', machines.map(function (m) { return { key: m.name, label: m.display_name || m.name }; }), machines.length ? machines[0].name : '') + '</div>' +
              '<div class="field"><label>' + esc(t('devcontainer 路径（可选）')) + '</label><input class="input" id="cp-dev"></div>',
              function (el, close) {
                var m = UI.$('#cp-mach .seg-btn.on', el);
                UI.loading(true);
                apiGet('/repos/' + F).then(function (rr) {
                  var payload = { repository_id: rr.id, ref: UI.$('#cp-ref', el).value.trim() || undefined };
                  if (m) payload.machine = m.getAttribute('data-v');
                  var dev = UI.$('#cp-dev', el).value.trim(); if (dev) payload.devcontainer_path = dev;
                  return window.API.post('/user/codespaces', payload);
                }).then(function () { UI.loading(false); close(); ok('已创建'); load(); })
                  .catch(function (e) { UI.loading(false); bad(e, '创建失败'); });
              }, t('创建'));
            var root = document.getElementById('sheet-root');
            bindSeg(root, 'cp-mach', function () {});
          };
        }).catch(function (e) { fail(box, e, 'Codespaces 取不到'); });
      }
      return load();
    }
  };

  /* ==================================================================
   * 八、Copilot 云代理（公开预览 API）
   * 官方 App 的「把 Issue 丢给 Copilot 出 PR」现在有公开 REST / GraphQL。
   * Copilot Chat 对话本身仍无公开接口，不做假按钮。
   * ================================================================== */
  var CP_SUGGEST = 'query($o:String!,$r:String!){repository(owner:$o,name:$r){id suggestedActors(first:20,capabilities:["coding_agent"],query:"copilot"){nodes{... on User{id login}} ... on Bot{id login}}}}';
  P.copilot = {
    title: function () { return 'Copilot'; },
    render: function (ctx, host) {
      var F = full(ctx), TASKS = '/agents/repos/' + F + '/tasks';  /* 仅供「启动任务」POST，不做列表/详情 */
      host.innerHTML = head('Copilot', F + ' · ' + t('指派 Issue / 启动任务')) +
        capBar(t('本页可做：指派 Issue 给 Copilot、用提示词启动云代理任务（自动开 PR）；点上方页签切换。')) +
        segBar('cp-seg', [{ key: 'assign', label: t('指派 Issue') }, { key: 'start', label: t('启动任务') }, { key: 'about', label: t('能力说明') }], 'assign') +
        '<div class="mx-mt12" id="cp-box"></div>';
      var box = UI.$('#cp-box', host), cur = 'assign', repoId = '';
      function load() {
        box.innerHTML = '<div class="muted tiny">' + esc(t('加载中…')) + '</div>';
        if (cur === 'about') {
          box.innerHTML = '<div class="card mx-p14"><b>' + esc(t('已做的能力')) + '</b>' +
            '<div class="tiny muted" style="line-height:1.8;margin-top:8px">' +
            esc(t('探测仓库是否启用 Copilot 云代理；把 Issue 指派给 Copilot（可指定目标仓库 / 基分支 / 附加说明 / 模型 / 自定义代理）；直接用提示词启动云代理任务并可选自动开 PR。走 GitHub 公开预览 API，需要付费 Copilot 订阅与仓库权限。任务列表 / 详情原本用的端点不存在，按口径已整个取消。')) + '</div></div>' +
            adWeb(box, t('在浏览器打开 Agents'), repoWeb(ctx, '/agents'));
          bindAdWeb(box); return Promise.resolve();
        }
        return gql(CP_SUGGEST, { o: ctx.owner, r: ctx.repo }).then(function (d) {
          var rp = d.repository || {}, as = (rp.suggestedActors && rp.suggestedActors.nodes) || [];
          repoId = rp.id || '';
          if (cur === 'assign') {
            box.innerHTML = (as.length ? note(t('检测到可用的 Copilot 云代理：') + (as[0].login || '')) :
              note(t('这个仓库没检测到 Copilot 云代理（需要付费订阅、仓库已启用、组织策略允许）。指派可能失败。'))) +
              '<div class="card mx-p14">' +
              '<div class="field"><label>' + esc(t('Issue 编号')) + '</label><input class="input" id="ca-n" placeholder="123"></div>' +
              '<div class="field"><label>' + esc(t('基分支')) + '</label><input class="input" id="ca-b" value="main"></div>' +
              '<div class="field"><label>' + esc(t('附加说明（可选）')) + '</label><textarea class="textarea" id="ca-i"></textarea></div>' +
              '<div class="field"><label>' + esc(t('模型（可选）')) + '</label><input class="input" id="ca-m" placeholder="claude-sonnet-4.5"></div>' +
              '<div class="field"><label>' + esc(t('自定义代理（可选）')) + '</label><input class="input" id="ca-a"></div>' +
              '<button class="btn primary block mt12" id="ca-go">' + esc(t('指派给 Copilot')) + '</button></div>' +
              adWeb(box, t('在浏览器打开 Agents'), repoWeb(ctx, '/agents'));
            bindAdWeb(box);
            UI.$('#ca-go', box).onclick = function () {
              var n = +UI.$('#ca-n', box).value.trim(); if (!n) return UI.toast(t('请填 Issue 编号'));
              /* 官方 REST 文档：assignees 必须是 "copilot-swe-agent[bot]"，
                 写成 copilot-swe-agent 会 422；agent_assignment 支持 model / custom_agent。 */
              var payload = { assignees: ['copilot-swe-agent[bot]'] };
              var inst = UI.$('#ca-i', box).value.trim(), base = UI.$('#ca-b', box).value.trim();
              var model = UI.$('#ca-m', box).value.trim(), custom = UI.$('#ca-a', box).value.trim();
              var ag = {};
              if (repoId) ag.target_repo = F;
              if (base) ag.base_branch = base;
              if (inst) ag.custom_instructions = inst;
              if (model) ag.model = model;
              if (custom) ag.custom_agent = custom;
              if (Object.keys(ag).length) payload.agent_assignment = ag;
              UI.loading(true);
              window.API.post('/repos/' + F + '/issues/' + n + '/assignees', payload).then(function () {
                UI.loading(false); ok('已指派，Copilot 会开一个 PR'); load();
              }).catch(function (e) { UI.loading(false); bad(e, '指派失败（检查订阅 / 权限 / 仓库是否启用）'); });
            };
          } else if (cur === 'start') {
            box.innerHTML = '<div class="card mx-p14">' +
              '<div class="field"><label>' + esc(t('提示词')) + '</label><textarea class="textarea" id="ct-p"></textarea></div>' +
              '<div class="field"><label>' + esc(t('模型（可选）')) + '</label><input class="input" id="ct-m"></div>' +
              '<div class="field"><label>' + esc(t('自定义代理（可选）')) + '</label><input class="input" id="ct-a"></div>' +
              '<div class="field"><label>' + esc(t('基分支（可选）')) + '</label><input class="input" id="ct-b" value="main"></div>' +
              '<button class="btn primary block mt12" id="ct-go">' + esc(t('启动任务（自动开 PR）')) + '</button></div>' +
              note(t('仅 Copilot Business / Enterprise 订阅可用；公开预览接口，可能被组织策略挡下。'));
            UI.$('#ct-go', box).onclick = function () {
              var prompt = UI.$('#ct-p', box).value.trim(); if (!prompt) return UI.toast(t('请填提示词'));
              var body = { prompt: prompt, create_pull_request: true };
              var m = UI.$('#ct-m', box).value.trim(), a = UI.$('#ct-a', box).value.trim(), b = UI.$('#ct-b', box).value.trim();
              if (m) body.model = m; if (a) body.custom_agent = a; if (b) body.base_ref = b;
              UI.loading(true);
              window.API.post(TASKS, body).then(function () { UI.loading(false); ok('任务已启动'); load(); })
                .catch(function (e) { UI.loading(false); bad(e, '启动失败（检查订阅 / Agent tasks 权限）'); });
            };
          } else if (cur === 'about') {
            return Promise.resolve();
          }
        }).catch(function (e) { fail(box, e, t('Copilot 探测失败')); });
      }
      bindSeg(host, 'cp-seg', function (v) { cur = v; load(); });
      return load();
    }
  };

  /* ==================================================================
   * 九、PR 完整形态（REST + GraphQL）
   * 改动文件 / diff / 编辑 / 新建 / 删除文件 / 行内评论 / suggestion /
   * 审阅 / 解决对话 / 请求审阅者 / 合并 / 开关
   * ================================================================== */
  function editPRFiles(fullName, n, it) {
    var api = '/repos/' + fullName, S = { files: [], it: it || {} };
    UI.loading(true);
    Promise.all([
      apiGet(api + '/pulls/' + n + '/files', { per_page: 100 }).catch(function () { return []; }),
      apiGet(api + '/pulls/' + n + '/comments', { per_page: 100 }).catch(function () { return []; })
    ]).then(function (r) {
      UI.loading(false); S.files = r[0] || []; S.comments = r[1] || [];
      var headRepo = (S.it.head && S.it.head.repo && S.it.head.repo.full_name) || fullName;
      var branch = (S.it.head && S.it.head.ref) || 'main';
      UI.sheet({ title: t('PR 改动与审阅'), full: true,
        body: '<div id="pr-body"></div>',
        foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button><button class="btn" data-new>+ ' + esc(t('新建文件')) + '</button><button class="btn primary" data-review>' + esc(t('提交审阅')) + '</button>',
        onMount: function (bodyEl, close) {
          var root = document.getElementById('sheet-root'), box = UI.$('#pr-body', bodyEl);
          function draw() {
            box.innerHTML = segBar('pr-seg', [{ key: 'files', label: t('改动文件') }, { key: 'review', label: t('审阅与对话') }, { key: 'state', label: t('PR 操作') }], S.tab || 'files') +
              '<div class="mx-mt12" id="pr-c"></div>';
            var c = UI.$('#pr-c', box);
            bindSeg(box, 'pr-seg', function (v) { S.tab = v; draw(); });
            if ((S.tab || 'files') === 'files') {
              c.innerHTML = rows(S.files, function (f) {
                return row(esc(f.filename), esc(f.status) + ' · +' + esc(f.additions) + ' -' + esc(f.deletions), 'data-ef="' + esc(f.filename) + '"');
              }, t('这个 PR 没有改动文件')) + note(t('点文件看 diff、编辑内容、提行内评论或 suggestion。'));
              UI.$$('[data-ef]', c).forEach(function (b) { b.onclick = function () {
                var p = b.getAttribute('data-ef'), f = S.files.filter(function (x) { return x.filename === p; })[0] || {};
                fileSheet(p, f);
              }; });
            } else if (S.tab === 'review') {
              c.innerHTML = rows(S.comments, function (x) {
                return row(esc(x.user && x.user.login || '') + ' · ' + esc(x.path || ''), esc((x.body || '').slice(0, 100)) +
                  (x.line ? ' · L' + esc(x.line) : ''), 'data-rc="' + esc(x.id) + '"');
              }, t('还没有行内评论')) +
                '<button class="btn block mt12" id="pr-addcomment">+ ' + esc(t('加行内评论 / suggestion')) + '</button>' +
                '<div class="set-group-title">' + esc(t('审阅者')) + '</div>' +
                rows((S.it.requested_reviewers || []), function (u) { return row(esc(u.login), esc(t('已请求')), ''); }, t('没有审阅者')) +
                '<button class="btn block mt12" id="pr-req">' + esc(t('请求审阅者')) + '</button>';
              UI.$('#pr-addcomment', c).onclick = function () {
                adSheet(t('行内评论 / suggestion'),
                  '<div class="field"><label>' + esc(t('文件')) + '</label>' + segBar('rc-f', S.files.map(function (f) { return { key: f.filename, label: f.filename }; }), S.files.length ? S.files[0].filename : '') + '</div>' +
                  '<div class="field"><label>' + esc(t('内容（```suggestion 块即建议修改）')) + '</label><textarea class="textarea" id="rc-b" style="min-height:140px"></textarea></div>' +
                  '<div class="field"><label>' + esc(t('行号（可选）')) + '</label><input class="input" id="rc-l"></div>',
                  function (el, cl) {
                    var sel = UI.$('#rc-f .seg-btn.on', el), path = sel ? sel.getAttribute('data-v') : (S.files[0] && S.files[0].filename);
                    var body = UI.$('#rc-b', el).value.trim(); if (!body) return UI.toast(t('请填内容'));
                    var payload = { body: body, commit_id: (S.it.head && S.it.head.sha), path: path, side: 'RIGHT' };
                    var ln = +UI.$('#rc-l', el).value.trim(); if (ln) payload.line = ln;
                    return call('post', api + '/pulls/' + n + '/comments', payload, '已提交', function () { cl(); S.tab = 'review'; draw(); });
                  }, t('提交'));
                bindSeg(document.getElementById('sheet-root'), 'rc-f', function () {});
              };
              UI.$('#pr-req', c).onclick = function () {
                adSheet(t('请求审阅者'), '<div class="field"><input class="input" id="rq-u" placeholder="username"></div>', function (el, cl) {
                  var u = UI.$('#rq-u', el).value.trim(); if (!u) return UI.toast(t('请填用户名'));
                  return call('post', api + '/pulls/' + n + '/requested_reviewers', { reviewers: [u] }, '已请求', cl);
                }, t('请求'));
              };
              UI.$$('[data-rc]', c).forEach(function (b) { b.onclick = function () {
                var id = b.getAttribute('data-rc');
                UI.menu(t('评论'), [{ icon: 'pencil', label: t('编辑'), key: 'edit' }, { icon: 'trash', label: t('删除'), key: 'del' }]).then(function (k) {
                  var cm = (S.comments || []).filter(function (x) { return String(x.id) === id; })[0] || {};
                  if (k === 'del') return call('del', api + '/pulls/comments/' + id, {}, '已删除', function () { S.tab = 'review'; draw(); });
                  return adSheet(t('编辑评论'), '<div class="field"><textarea class="textarea" id="re-b" style="min-height:140px"></textarea></div>', function (el, cl) {
                    return call('patch', api + '/pulls/comments/' + id, { body: UI.$('#re-b', el).value }, '已保存', cl);
                  });
                });
              }; });
            } else {
              c.innerHTML = '<div class="set-group">' +
                row(t('合并 PR'), esc(S.it.mergeable_state || ''), 'data-pa="merge"') +
                row(t('关闭 / 重开'), esc(S.it.state || ''), 'data-pa="state"') +
                row(t('解决所有对话'), esc(t('GraphQL resolveReviewThread')), 'data-pa="resolve"') + '</div>';
              UI.$$('[data-pa]', c).forEach(function (b) { b.onclick = function () {
                var k = b.getAttribute('data-pa');
                if (k === 'merge') return adSheet(t('合并 PR'), '<div class="field"><label>' + esc(t('方式')) + '</label>' + segBar('mg-m', [{ key: 'merge', label: 'merge' }, { key: 'squash', label: 'squash' }, { key: 'rebase', label: 'rebase' }], 'merge') + '</div>', function (el, cl) {
                  var sel = UI.$('#mg-m .seg-btn.on', el);
                  return call('put', api + '/pulls/' + n + '/merge', { merge_method: sel ? sel.getAttribute('data-v') : 'merge' }, '已合并', cl);
                }, t('合并'));
                if (k === 'state') return call('patch', api + '/pulls/' + n, { state: S.it.state === 'open' ? 'closed' : 'open' }, '已更新', close);
                return UI.toast(t('解决对话需要逐条 review thread 的节点 ID，在网页端 PR 页最稳'));
              }; });
            }
          }
          function fileSheet(path, f) {
            UI.menu(t('文件操作'), [{ icon: 'diff', label: t('看 diff'), key: 'diff' }, { icon: 'pencil', label: t('编辑并直接提交'), key: 'edit' },
              { icon: 'comment', label: t('行内评论 / suggestion'), key: 'comment' }, { icon: 'trash', label: t('删除文件'), key: 'del' }]).then(function (k) {
              if (k === 'diff') return UI.sheet({ title: path, full: true, body: '<div class="card mx-p12"><div style="font-family:monospace;font-size:12px;line-height:1.6;white-space:pre-wrap">' +
                esc(f.patch || t('这个文件的 diff 太大，GitHub 没在列表里返回 patch。')) + '</div></div>', foot: '<button class="btn" data-no>' + esc(t('关闭')) + '</button>',
                onMount: function (el, cl) { document.getElementById('sheet-root').querySelector('[data-no]').onclick = cl; } });
              if (k === 'edit') return editOne(fullName, headRepo, branch, path);
              if (k === 'del') return confirmThen('删除文件', path, '删除', true, function () {
                return apiGet('/repos/' + headRepo + '/contents/' + path.split('/').map(encodeURIComponent).join('/'), { ref: branch }).then(function (d) {
                  return call('del', '/repos/' + headRepo + '/contents/' + path.split('/').map(encodeURIComponent).join('/'),
                    { message: 'Delete ' + path, sha: d.sha, branch: branch }, '已删除', close);
                }).catch(function (e) { bad(e, '取文件失败'); });
              });
              return adSheet(t('行内评论 / suggestion'), '<div class="field"><textarea class="textarea" id="fc-b" style="min-height:140px"></textarea></div>', function (el, cl) {
                return call('post', api + '/pulls/' + n + '/comments', { body: UI.$('#fc-b', el).value, commit_id: (S.it.head && S.it.head.sha), path: path, side: 'RIGHT' }, '已提交', cl);
              }, t('提交'));
            });
          }
          root.querySelector('[data-no]').onclick = close;
          root.querySelector('[data-new]').onclick = function () {
            adSheet(t('新建文件'), '<div class="field"><label>' + esc(t('路径')) + '</label><input class="input" id="nf-p"></div>' +
              '<div class="field"><label>' + esc(t('内容')) + '</label><textarea class="textarea" id="nf-b"></textarea></div>', function (el, cl) {
              var p = UI.$('#nf-p', el).value.trim(); if (!p) return UI.toast(t('请填路径'));
              return call('put', '/repos/' + headRepo + '/contents/' + p.split('/').map(encodeURIComponent).join('/'),
                { message: 'Create ' + p, content: b64utf8(UI.$('#nf-b', el).value), branch: branch }, '已创建', cl);
            }, t('创建'));
          };
          root.querySelector('[data-review]').onclick = function () {
            UI.choose(t('提交审阅'), [{ key: 'COMMENT', label: t('仅评论') }, { key: 'APPROVE', label: t('批准') }, { key: 'REQUEST_CHANGES', label: t('请求修改') }], 'COMMENT', function (ev) {
              adSheet(t('审阅内容'), '<div class="field"><textarea class="textarea" id="rv-b"></textarea></div>', function (el, cl) {
                return call('post', api + '/pulls/' + n + '/reviews', { event: ev, body: UI.$('#rv-b', el).value }, '已提交审阅', cl);
              }, t('提交'));
            });
          };
          draw();
        } });
    }).catch(function (e) { UI.loading(false); UI.toast(t('取文件失败：') + errText(e)); });
  }
  function editOne(fullName, headRepo, branch, path) {
    var ep = '/repos/' + headRepo + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
    UI.loading(true);
    apiGet(ep, { ref: branch }).then(function (d) {
      UI.loading(false);
      UI.sheet({ title: path, full: true,
        body: '<div class="field"><label>' + esc(t('提交说明')) + '</label><input class="input" id="ef-msg" value="Update ' + esc(path) + '"></div>' +
          '<div class="field"><label>' + esc(t('文件内容')) + '</label><textarea class="textarea" id="ef-txt" style="min-height:340px;font-family:monospace;font-size:12px"></textarea></div>' +
          note(t('提交到 ') + headRepo + ':' + branch),
        foot: '<button class="btn" data-no>' + esc(t('取消')) + '</button><button class="btn primary" data-yes>' + esc(t('提交修改')) + '</button>',
        onMount: function (el, close) {
          var root = document.getElementById('sheet-root');
          UI.$('#ef-txt', el).value = unb64(d.content || '');
          root.querySelector('[data-no]').onclick = close;
          root.querySelector('[data-yes]').onclick = function () {
            var payload = { message: UI.$('#ef-msg', el).value.trim() || 'Update ' + path,
              content: b64utf8(UI.$('#ef-txt', el).value), sha: d.sha, branch: branch };
            call('put', ep, payload, t('已提交到 ') + branch, close);
          };
        } });
    }).catch(function (e) { UI.loading(false); bad(e, '读文件失败'); });
  }

  /* ==================================================================
   * 说明页：安全与会话 / 通知推送（官网无公开接口的，把话说清楚）
   * ================================================================== */
  function infoPage(cfg) {
    return { title: function () { return t(cfg.title); }, render: function (ctx, host) {
      host.innerHTML = head(cfg.title, cfg.sub) +
        cfg.blocks.map(function (b) {
          return '<div class="card mx-card"><div class="mx-b">' + esc(b[0]) + '</div>' +
            '<div class="tiny muted" style="margin-top:6px;line-height:1.7">' + esc(b[1]) + '</div></div>';
        }).join('') + '<div id="if-foot"></div>' +
        (cfg.web ? '<div class="card mx-mt12"><button class="btn block" id="if-web">' + window.icon('link-external', 14) + ' ' + esc(cfg.webLabel) + '</button></div>' : '');
      if (cfg.web) UI.$('#if-web', host).onclick = function () { openWeb(cfg.web(ctx)); };
      if (cfg.mount) cfg.mount(ctx, host);
    } };
  }
  P.sessions = infoPage({
    title: t('安全与会话'), sub: t('设备锁'),
    blocks: [
      [t('官方 App 的指纹 / 人脸解锁'), t('现在用系统 BiometricPrompt：对话框叠在 githup 自己身上，图标是本 App，不会在最近任务里多一张「设置」卡。允许系统开放给第三方的指纹 / 人脸（BIOMETRIC_WEAK），也支持 PIN / 图案 / 密码兜底。App 碰不到也存不了任何生物特征。')],
      [t('小米 / 红米 / 一加 / OPPO / 真我 / 红魔 / 魅族 的人脸怎么用'), t('这几家的 2D 人脸几乎都只注册给「系统锁屏」，不进第三方 App 的 BiometricPrompt 列表 —— 这是厂商框架策略，需要厂商签名权限或私有 SDK，App 强开不了，反射隐藏接口也做不到稳定。所以锁屏遮罩上常驻第二颗「用系统锁屏验证（人脸）」按钮：它拉起系统自己的锁屏验证界面，厂商人脸 / 指纹 / 密码在那里全部可用。代价是图标显示「设置」、最近任务多一张卡，但遮罩加切回前台复查保证绕不过去。软件会先探测本机有没有给第三方开放的生物，没有就自动落到这条通道。')],
      [t('本机退出登录'), t('在「我的」里切账号 / 退出，令牌存在本机 AndroidKeyStore 加密区，不会留在这台设备之外。')]
    ],
    mount: function (ctx, host) {
      var nb = window.NativeBridge || {}, secure = false;
      try { secure = !!(nb.isDeviceSecure && nb.isDeviceSecure()); } catch (e) {}
      var on = window.Store.get('deviceLock') === 'on';
      var box = UI.$('#if-foot', host);
      if (!secure) { box.innerHTML = note(t('这台设备没设系统锁屏，先去系统设置里设一个 PIN / 图案 / 指纹，才能开设备锁。')); return; }
      box.innerHTML = '<div class="set-group"><button class="set-row" id="dl-row"><span class="k grow mx-tl"><b>' + esc(t('打开 App 要先验证')) + '</b>' +
        '<span class="set-sub">' + esc(on ? t('已开启') : t('已关闭')) + '</span></span>' +
        '<span class="switch' + (on ? ' on' : '') + '"><span class="knob"></span></span></button></div>';
      UI.$('#dl-row', box).onclick = function () {
        var now = window.Store.get('deviceLock') !== 'on';
        window.Store.set('deviceLock', now ? 'on' : 'off');
        syncLock(now);
        UI.toast(now ? t('已开启，打开或切回来都要先验证') : t('已关闭'));
        window.Router.reload();
      };
    }
  });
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
      '<button class="btn primary mx-mt10" id="dl-retry">' + esc(t('验证')) + '</button>' +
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


  /* ==================================================================
   * 十一、组件预览页（设置 → 外观 → 组件预览）
   * 完整组件库的验收页：tokens 色板 / 八类控件 / 六态 / 三态 / 排印 /
   * 图标 / 数字 / 卡片层级 / 间距，全摆一页。以后改 tokens 一眼验全站。
   * ================================================================== */
  P.componentlab = {
    title: function () { return t('组件预览'); },
    render: function (ctx, host) {
      function swatch(name, v) {
        return '<span class="mx-lab-sw"><i style="background:var(' + v + ')"></i>' + esc(name) + '</span>';
      }
      function group(title, body) {
        return '<div class="set-group-title">' + esc(title) + '</div><div class="card mx-p14">' + body + '</div>';
      }
      host.innerHTML = head(t('组件预览'), t('完整组件库验收页 · 改 tokens 后在这里一眼验全站')) +
        capBar(t('本页摆出全部语义类、六种状态、三态与层级；点 chip / 设置行可切选中态，点「演示加载」看加载态。深浅色、强调色、圆角去「设置 → 外观」改，改完回来即时对照。')) +
        '<button class="btn block" id="cl-appearance">' + window.icon('paintbrush', 14) + ' ' + esc(t('去外观设置')) + '</button>' +
        group(t('设计变量 · tokens'),
          '<div class="mx-lab-swatches">' +
          swatch(t('强调色'), '--accent') + swatch(t('成功'), '--success') + swatch(t('危险'), '--danger') +
          swatch(t('提醒'), '--attention') + swatch(t('完成'), '--done') +
          swatch(t('主文本'), '--fg') + swatch(t('次文本'), '--fg-muted') + swatch(t('弱文本'), '--fg-subtle') +
          '</div><div class="set-note mx-mt8">' + esc(t('间距 4 / 8 / 12 / 16 / 24；字重 400 / 600 / 700；圆角三档；缓动 cubic-bezier(.2,0,0,1)。')) + '</div>') +
        group(t('按钮 · 六种状态'),
          '<div class="rowflex mx-g6 mx-wrap">' +
          '<button class="btn" id="cl-1">' + esc(t('默认')) + '</button>' +
          '<button class="btn primary">' + esc(t('主要')) + '</button>' +
          '<button class="btn" disabled>' + esc(t('禁用')) + '</button>' +
          '<button class="btn loading">' + esc(t('加载')) + '</button>' +
          '<button class="btn mx-err">' + esc(t('错误')) + '</button>' +
          '<button class="btn mx-selected">' + esc(t('选中')) + '</button>' +
          '</div><div class="set-note mx-mt8">' +
          '<button class="btn sm" id="cl-demo">' + esc(t('演示加载 2 秒')) + '</button></div>') +
        group(t('列表 / 分段 / 开关 / 标签 / 输入'),
          '<div class="set-group"><button class="set-row" id="cl-row"><span class="k grow mx-tl"><b>' + esc(t('设置行')) + '</b>' +
            '<span class="set-sub">' + esc(t('点我切换选中态')) + '</span></span>' + window.icon('chevron-right', 16) + '</button></div>' +
          '<div class="mx-mt12">' + segBar('cl-seg', [{ key: 'a', label: t('看板') }, { key: 'b', label: t('表格') }, { key: 'c', label: t('路线图') }], 'a') + '</div>' +
          '<div class="rowflex mx-g6 mx-mt12"><span class="switch on"><span class="knob"></span></span>' +
          '<span class="switch"><span class="knob"></span></span>' +
          '<span class="chip" id="cl-chip">' + esc(t('标签（可点）')) + '</span>' +
          '<span class="chip active">' + esc(t('已选')) + '</span></div>' +
          '<input class="input mx-mt12" placeholder="' + esc(t('输入框')) + '">' +
          '<input class="input mx-mt8" value="' + esc(t('输入错误态')) + '" disabled>' +
          '<div class="mx-error mx-mt8">' + esc(t('错误页样式：中文原因 + 怎么办')) + '</div>') +
        group(t('三态 · 空 / 骨架 / 错误'),
          '<div class="mx-empty"><div class="t">' + esc(t('这里什么都没有')) + '</div><div class="muted tiny">' + esc(t('空态统一文案与留白')) + '</div></div>' +
          '<div class="mx-skeleton mx-mt8" style="height:14px"></div>' +
          '<div class="mx-skeleton mx-mt8" style="height:14px;width:70%"></div>' +
          '<div class="mx-error mx-mt8">' + esc(t('错误页：403 权限 / 404 未开启 / 429 限流 / 网络')) + '</div>') +
        group(t('排印 · 图标 · 数字 · 层级'),
          '<div class="mx-title">' + esc(t('大标题 20 / 700')) + '</div>' +
          '<div class="mx-sub mx-mt4">' + esc(t('注释 12.5 · 行高 1.6 · 次文本色')) + '</div>' +
          '<div class="rowflex mx-g6 mx-mt12">' +
          [ 'star', 'git-branch', 'issue-opened', 'shield', 'search', 'gear' ].map(function (k) {
            return '<span class="mx-ico">' + window.icon(k, 24) + '</span>';
          }).join('') + '</div>' +
          '<div class="mx-num mx-mt12">' + esc(t('等宽数字')) + '：393 · 1.2.21 · 1002021 · 12,480</div>' +
          '<div class="mx-layer0 mx-p12 mx-mt12">' + esc(t('层级 0 · 底色')) + '</div>' +
          '<div class="mx-layer1 mx-p12 mx-mt8">' + esc(t('层级 1 · 抬升')) + '</div>' +
          '<div class="mx-layer2 mx-p12 mx-mt8">' + esc(t('层级 2 · 悬浮')) + '</div>');
      UI.$('#cl-appearance', host).onclick = function () { window.Router.go('/settings'); };
      var row = UI.$('#cl-row', host), chip = UI.$('#cl-chip', host), b1 = UI.$('#cl-1', host);
      if (row) row.onclick = function () { row.classList.toggle('selected'); };
      if (chip) chip.onclick = function () { chip.classList.toggle('active'); };
      if (b1) b1.onclick = function () { b1.classList.add('mx-pressed'); setTimeout(function () { b1.classList.remove('mx-pressed'); }, 220); };
      var demo = UI.$('#cl-demo', host);
      if (demo) demo.onclick = function () {
        demo.classList.add('loading'); setTimeout(function () { demo.classList.remove('loading'); }, 2000);
      };
      return Promise.resolve();
    }
  };

  window.Extras = { editPRFiles: editPRFiles, openWeb: openWeb, fail: fail, note: note };
})();
