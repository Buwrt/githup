/* ============================================================
 * lib-match.js — 已装应用 ↔ GitHub 仓库 的自动识别
 *
 * 口径（与上游 external-match 完全一致）：
 *   1. 每批最多 25 个已装应用，把 包名 / 应用名 / 签名指纹 /
 *      安装来源 / manifest 提示 匿名 POST 给第三方后端，
 *      **不带账号令牌**（后端不是 GitHub 官方的，是上游开源后端）。
 *   2. 后端返回每个包名的候选仓库 + 可信度（还有 star / 描述 / 来源）。
 *   3. 本地再加权重排：包名尾段=仓库名 +0.25；包名同时含 owner 和 repo
 *      +0.15；应用名=仓库名 +0.15；应用名含仓库名 +0.05，封顶 0.35。
 *   4. 裁决：加权 ≥0.65 且领先第二名 ≥0.08 → 自动关联；咬太紧 →
 *      待确认不瞎关联；≥0.40 待确认；其余未识别。
 *   5. 后端不可达时自动降级到 GitHub /search/repositories + 同一套本地算分，
 *      功能不空转；兜底四条入口由 page-library.js 的弹层提供。
 *
 * 隐私：只有「自动识别已装应用」开着才发请求；关掉一个字节都不出网。
 * 识别结果缓存在 Store.libMatchRecords，状态 auto / pending / none /
 * confirmed / skipped / unlinked；none 七天后再试，skipped 不再反复弹。
 * ============================================================ */
(function () {
  'use strict';

  var ENDPOINT = 'https://api.github-store.org/v1/external-match';
  var CATALOG = 'https://api.github-store.org/v1/';
  var PAGE_SIZE = 30;
  var BATCH = 25;
  var WEEK = 7 * 24 * 3600 * 1000;
  var REC_KEY = 'libMatchRecords';
  var AUTO_KEY = 'libAutoRecognize';
  var LAST_KEY = 'libMatchLastRun';
  var THROTTLE = 10 * 60 * 1000;

  function store() { return window.Store || null; }
  function get(k, d) {
    var S = store(); if (!S || !S.get) return d;
    try { var v = S.get(k, d); return v === undefined || v === null ? d : v; } catch (e) { return d; }
  }
  function set(k, v) { var S = store(); if (S && S.set) { try { S.set(k, v); } catch (e) {} } }

  /* ---------- 纯函数：本地加权与裁决（可直接单测） ---------- */

  function normalizeName(s) {
    return String(s || '').toLowerCase().replace(/[-_.\s]/g, '');
  }

  /** 与上游 recognition_logic.dart 的 localBoost 逐条对齐。 */
  function localBoost(app, c) {
    var pkg = String((app && (app.pkg || app.packageName)) || '').toLowerCase();
    var tail = normalizeName(pkg.split('.').pop());
    var repo = normalizeName(c && c.repo);
    var owner = normalizeName(c && c.owner);
    var label = normalizeName(app && (app.name || app.appLabel));
    var boost = 0;
    /* 空串 contains 恒真白送分：owner/repo/label 任一为空不给对应加权，
       过短（<2）也不给包含类加权。 */
    if (tail === repo && repo.length) boost += 0.25;
    if (owner.length >= 2 && repo.length >= 2
      && normalizeName(pkg).indexOf(owner) >= 0
      && normalizeName(pkg).indexOf(repo) >= 0) boost += 0.15;
    if (label === repo && repo.length && label.length) boost += 0.15;
    else if (label.length && repo.length >= 4 && label.indexOf(repo) >= 0) boost += 0.05;
    return Math.min(boost, 0.35);
  }

  function adjustedConfidence(app, c) {
    return Math.min(1, (Number(c && c.confidence) || 0) + localBoost(app, c));
  }

  /** 按加权分重排（同分星数高优先）。 */
  function rankCandidates(app, candidates) {
    return (candidates || []).slice().sort(function (a, b) {
      var d = adjustedConfidence(app, b) - adjustedConfidence(app, a);
      return d !== 0 ? d : (Number(b.stars) || 0) - (Number(a.stars) || 0);
    });
  }

  /** 返回 auto / pending / none，与上游 verdictFor 一致。 */
  function verdictFor(app, ranked) {
    if (!ranked || !ranked.length) return 'none';
    var top = adjustedConfidence(app, ranked[0]);
    var second = ranked.length > 1 ? adjustedConfidence(app, ranked[1]) : 0;
    if (top >= 0.65 && (ranked.length < 2 || top - second >= 0.08 || top >= 0.85)) return 'auto';
    if ((Number(ranked[0].confidence) || 0) >= 0.55 && top - second >= 0.25) return 'auto';
    if (top >= 0.40) return 'pending';
    return 'none';
  }

  /* ---------- 结果缓存 ---------- */

  function records() {
    var v = get(REC_KEY, {});
    return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  }
  function record(pkg) { return records()[pkg] || null; }
  function saveRecord(pkg, rec) {
    var all = records(); all[pkg] = rec; set(REC_KEY, all); return rec;
  }
  function autoEnabled() { return get(AUTO_KEY, true) !== false && get(AUTO_KEY, true) !== 0 && get(AUTO_KEY, true) !== '0'; }
  function setAuto(on) { set(AUTO_KEY, !!on); }
  function clear() { set(REC_KEY, {}); set(LAST_KEY, 0); }

  function skip(pkg) {
    var old = record(pkg) || {};
    return saveRecord(pkg, {
      packageName: pkg, status: 'skipped', fullName: old.fullName || '',
      confidence: old.confidence || 0, candidates: old.candidates || [],
      time: Date.now(), source: old.source || ''
    });
  }
  function unlink(pkg) {
    return saveRecord(pkg, {
      packageName: pkg, status: 'unlinked', fullName: '',
      confidence: 0, candidates: [], time: Date.now(), source: ''
    });
  }
  function confirm(pkg, c) {
    return saveRecord(pkg, {
      packageName: pkg, status: 'confirmed',
      fullName: (c.owner || '') + '/' + (c.repo || ''),
      confidence: Number(c.confidence) || 0,
      candidates: (record(pkg) && record(pkg).candidates) || [c],
      time: Date.now(), source: (record(pkg) && record(pkg).source) || ''
    });
  }

  /* ---------- 匿名 POST（不带账号令牌） ---------- */

  function postJson(url, body) {
    var payload = JSON.stringify(body);
    if (window.fetch && window.AbortController) {
      var ctl = new AbortController();
      var timer = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 35000);
      return window.fetch(url, {
        method: 'POST',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json; charset=utf-8' },
        body: payload, signal: ctl.signal, credentials: 'omit', cache: 'no-store'
      }).then(function (r) {
        clearTimeout(timer);
        if (r.status === 403 || r.status === 429) {
          throw new Error('识别请求过于频繁或被限流（HTTP ' + r.status + '），稍后再试');
        }
        if (r.status < 200 || r.status > 299) throw new Error('识别服务返回 HTTP ' + r.status);
        return r.text();
      }, function (e) {
        clearTimeout(timer);
        throw new Error('识别网络连接失败：' + ((e && e.message) || e));
      }).then(function (t) {
        try { return JSON.parse(t); } catch (e) { throw new Error('识别服务返回的不是 JSON'); }
      });
    }
    /* 老 WebView 没 fetch：XMLHttpRequest 兜底，同样不带任何凭据头 */
    return new Promise(function (resolve, reject) {
      try {
        var x = new XMLHttpRequest();
        x.open('POST', url, true);
        x.setRequestHeader('Accept', 'application/json');
        x.setRequestHeader('Content-Type', 'application/json; charset=utf-8');
        x.timeout = 35000;
        x.onload = function () {
          if (x.status === 403 || x.status === 429) return reject(new Error('识别请求过于频繁或被限流（HTTP ' + x.status + '），稍后再试'));
          if (x.status < 200 || x.status > 299) return reject(new Error('识别服务返回 HTTP ' + x.status));
          try { resolve(JSON.parse(x.responseText)); } catch (e) { reject(new Error('识别服务返回的不是 JSON')); }
        };
        x.onerror = function () { reject(new Error('识别网络连接失败：网络不可达')); };
        x.ontimeout = function () { reject(new Error('识别网络连接失败：超时')); };
        x.send(payload);
      } catch (e) { reject(new Error('识别网络连接失败：' + ((e && e.message) || e))); }
    });
  }

  function cand(c) {
    c = c || {};
    var full = String(c.fullName || c.full_name || c.name_with_owner || '');
    var parts = full.indexOf('/') > 0 ? full.split('/') : [];
    var owner = String(c.owner || c.ownerName || c.login || (parts[0] || ''));
    var repo = String(c.repo || c.name || c.repository || (parts[1] || ''));
    var conf = c.confidence !== undefined ? c.confidence : (c.score !== undefined ? c.score : c.trust);
    return {
      owner: owner, repo: repo,
      confidence: Math.max(0, Math.min(1, Number(conf) || 0)),
      source: String(c.source || c.origin || ''),
      stars: Number(c.stars || c.stargazers_count || c.stargazers || 0) || 0,
      description: String(c.description || c.desc || '')
    };
  }

  /** 宽容解析：matches 数组 / results 数组 / 直接 map 三种都能吃。 */
  function parseMatches(o) {
    var out = {};
    if (!o || typeof o !== 'object') return out;
    var list = o.matches || o.results || o.data;
    if (Array.isArray(list)) {
      list.forEach(function (e) {
        if (!e || typeof e !== 'object') return;
        var pkg = String(e.packageName || e.pkg || e.package || '');
        if (!pkg) return;
        var raw = e.candidates || e.repos || e.items || [];
        out[pkg] = (Array.isArray(raw) ? raw : []).map(cand)
          .filter(function (c) { return c.owner && c.repo; })
          .sort(function (a, b) { return b.confidence - a.confidence; });
      });
    } else if (list && typeof list === 'object') {
      Object.keys(list).forEach(function (pkg) {
        var raw = list[pkg];
        out[pkg] = (Array.isArray(raw) ? raw : (raw && raw.candidates) || []).map(cand)
          .filter(function (c) { return c.owner && c.repo; });
      });
    }
    return out;
  }

  function candidateBody(a) {
    var o = {
      packageName: a.pkg || a.packageName || '',
      appLabel: a.name || a.appLabel || '',
      installerKind: a.installerKind || 'unknown'
    };
    if (a.signingFingerprint) o.signingFingerprint = a.signingFingerprint;
    if (a.manifestHint) o.manifestHint = a.manifestHint;
    return o;
  }

  function externalMatch(batch) {
    return postJson(ENDPOINT, {
      platform: 'android',
      candidates: (batch || []).map(candidateBody)
    }).then(parseMatches, function () { return Promise.reject(new Error('识别网络连接失败')); });
  }

  /* ============================================================
   * 后端仓库目录（GitApps 同款）：GET {CATALOG}search?q=&platform=android
   *
   * 这是「目录检索」不是「识别裁决」：返回的是后端索引里的一批仓库，
   * 带 owner 头像、star、下载数、最新 tag、语言、描述 —— 中文关键词
   * （如「云析」）也能命中英文仓库（YunX / YunGet / Enji）。
   * 目录项本身就是后端验证过的仓库，点选即关联，不再二次验证。
   * ============================================================ */

  function compactQuery(q) { return normalizeName(q); }

  function getJson(url) {
    if (window.fetch && window.AbortController) {
      var ctl = new AbortController();
      var timer = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 35000);
      return window.fetch(url, {
        method: 'GET', headers: { 'Accept': 'application/json' },
        signal: ctl.signal, credentials: 'omit', cache: 'no-store'
      }).then(function (r) {
        clearTimeout(timer);
        if (r.status === 403 || r.status === 429) throw new Error('目录请求过于频繁或被限流（HTTP ' + r.status + '）');
        if (r.status < 200 || r.status > 299) throw new Error('目录服务返回 HTTP ' + r.status);
        return r.text();
      }, function (e) {
        clearTimeout(timer);
        throw new Error('目录网络连接失败：' + ((e && e.message) || e));
      }).then(function (t) {
        try { return JSON.parse(t); } catch (e) { throw new Error('目录服务返回的不是 JSON'); }
      });
    }
    return new Promise(function (resolve, reject) {
      try {
        var x = new XMLHttpRequest();
        x.open('GET', url, true);
        x.setRequestHeader('Accept', 'application/json');
        x.timeout = 35000;
        x.onload = function () {
          if (x.status < 200 || x.status > 299) return reject(new Error('目录服务返回 HTTP ' + x.status));
          try { resolve(JSON.parse(x.responseText)); } catch (e) { reject(new Error('目录服务返回的不是 JSON')); }
        };
        x.onerror = function () { reject(new Error('目录网络连接失败：网络不可达')); };
        x.ontimeout = function () { reject(new Error('目录网络连接失败：超时')); };
        x.send();
      } catch (e) { reject(new Error('目录网络连接失败：' + ((e && e.message) || e))); }
    });
  }

  /** 后端目录条目 → 统一候选（字段对齐 _parseBackendRepo）。 */
  function parseBackendRepo(o) {
    o = o || {};
    var own = o.owner || {};
    var full = String(o.fullName || o.full_name || '');
    var name = String(o.name || (full.indexOf('/') > 0 ? full.split('/').pop() : ''));
    var owner = String(own.login || own.name || (full.indexOf('/') > 0 ? full.split('/')[0] : ''));
    if (!full && owner && name) full = owner + '/' + name;
    return {
      owner: owner, repo: name, fullName: full,
      confidence: 0, source: 'backend',
      stars: Number(o.stargazersCount || o.stargazers_count || o.stars || 0) || 0,
      downloads: Number(o.downloadCount || o.download_count || 0) || 0,
      description: String(o.description || o.desc || ''),
      avatar: String(own.avatarUrl || own.avatar_url || o.avatarUrl || ''),
      tag: String(o.latestReleaseTag || o.latest_release_tag || ''),
      language: String(o.language || ''),
      homepage: String(o.homepage || ''),
      hasInstaller: !!(o.hasInstallersAndroid || o.has_installers_android)
    };
  }

  function parseGithubRepo(o) {
    o = o || {};
    var own = o.owner || {};
    return {
      owner: String(own.login || ''), repo: String(o.name || ''),
      fullName: String(o.full_name || ''), confidence: 0, source: 'github-search',
      stars: Number(o.stargazers_count || 0) || 0, downloads: 0,
      description: String(o.description || ''),
      avatar: String(own.avatar_url || ''), tag: '',
      language: String(o.language || ''), homepage: '', hasInstaller: false
    };
  }

  /** 官方搜索降级：按 GitApps 口径只合并「名称精确命中」，页长 30 不破分页。 */
  function githubSearchPage(query, page) {
    var q = String(query || '').trim();
    if (!q || !window.API || !window.API.get) return Promise.resolve({ items: [], total: 0 });
    return window.API.get('/search/repositories',
      { q: q, sort: 'stars', per_page: PAGE_SIZE, page: page || 1 }, { cache: 0 })
      .then(function (res) {
        var data = (res && res.data) || {};
        var items = (data.items || []).map(parseGithubRepo)
          .filter(function (c) { return c.owner && c.repo; });
        var qc = compactQuery(q);
        /* 无精确命中时只保留精确命中，避免中文名搜出一堆无关英文仓库 */
        if (qc) {
          var exact = items.filter(function (c) { return compactQuery(c.repo) === qc; });
          if (exact.length) items = exact.concat(items.filter(function (c) { return compactQuery(c.repo) !== qc; }));
        }
        return { items: items.slice(0, PAGE_SIZE), total: Number(data.total_count) || items.length };
      }, function () { return { items: [], total: 0 }; });
  }

  /**
   * 目录搜索主入口 → Promise<{items, total, source}>
   * 后端优先；失败降级官方搜索，算分/裁决口径不变。
   */
  function catalogSearch(query, offset) {
    var q = String(query || '').trim();
    var off = Number(offset) || 0;
    if (!q) return Promise.resolve({ items: [], total: 0, source: 'backend' });
    var url = CATALOG + 'search?q=' + encodeURIComponent(q)
      + '&platform=android&limit=' + PAGE_SIZE + '&offset=' + off;
    return getJson(url).then(function (o) {
      var raw = (o && (o.items || o.results || o.data)) || [];
      var items = (Array.isArray(raw) ? raw : []).map(parseBackendRepo)
        .filter(function (c) { return c.owner && c.repo; });
      var total = Number(o && (o.totalHits !== undefined ? o.totalHits : o.total)) || items.length;
      /* 后端没给精确命中时，合并官方搜索里的精确命中（与 GitApps 一致） */
      var qc = compactQuery(q);
      var hasExact = items.some(function (c) { return compactQuery(c.repo) === qc; });
      if (off === 0 && qc && (items.length === 0 || !hasExact)) {
        return githubSearchPage(q, 1).then(function (g) {
          var seen = {}; items.forEach(function (c) { seen[c.fullName.toLowerCase()] = 1; });
          var extra = g.items.filter(function (c) {
            return compactQuery(c.repo) === qc && !seen[c.fullName.toLowerCase()];
          }).slice(0, 5);
          var all = extra.concat(items).slice(0, PAGE_SIZE);
          return { items: all, total: Math.max(total, all.length), source: 'backend' };
        });
      }
      return { items: items.slice(0, PAGE_SIZE), total: total, source: 'backend' };
    }, function () {
      return githubSearchPage(q, Math.floor(off / PAGE_SIZE) + 1).then(function (g) {
        return { items: g.items, total: g.total, source: 'github-search' };
      });
    });
  }

  /** 把目录项套进本地算分，得到可裁决的候选（目录项本身没有可信度）。 */
  function catalogCandidates(app, items) {
    return rankCandidates(app, (items || []).map(function (c) {
      var x = {}; for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) x[k] = c[k];
      x.confidence = searchScore(app, c);
      return x;
    }));
  }

  /** 目录项点选即关联（搜索结果本身即验证，不再二次查 /repos）。 */
  function linkCatalog(app, c) {
    var pkg = app.pkg || app.packageName;
    var name = app.name || app.appLabel || pkg;
    if (!c || !c.owner || !c.repo) return Promise.reject(new Error('仓库格式不对'));
    return window.API.get('/repos/' + c.owner + '/' + c.repo + '/releases/latest', null, { cache: 0 })
      .then(function (res) {
        var rel = res && res.data, a = null;
        var assets = (rel && rel.assets) || [];
        for (var i = 0; i < assets.length; i++) {
          if (/\.apk$/i.test(assets[i].name || '')) { a = assets[i]; break; }
        }
        if (window.NativeBridge && window.NativeBridge.libAdd) {
          window.NativeBridge.libAdd(pkg, c.owner, c.repo, name,
            rel ? String(rel.tag_name || '') : '', a ? a.name : '',
            a ? String(a.browser_download_url || '') : '');
        }
        confirm(pkg, {
          owner: c.owner, repo: c.repo, confidence: 1, source: c.source || 'backend',
          stars: c.stars || 0, description: c.description || ''
        });
        return { owner: c.owner, repo: c.repo, tag: rel ? String(rel.tag_name || '') : '' };
      }, function () {
        if (window.NativeBridge && window.NativeBridge.libAdd) {
          window.NativeBridge.libAdd(pkg, c.owner, c.repo, name, '', '', '');
        }
        confirm(pkg, { owner: c.owner, repo: c.repo, confidence: 1, source: 'backend' });
        return { owner: c.owner, repo: c.repo, tag: '' };
      });
  }

  /* ---------- 后端不可达时：官方搜索 + 同一套本地算分 ---------- */

  function searchScore(app, r) {
    var n = normalizeName(r && (r.name || r.repo));
    var label = normalizeName(app && (app.name || app.appLabel));
    if (n && n === label) return 0.55;
    if (n && label && (label.indexOf(n) >= 0 || n.indexOf(label) >= 0)) return 0.42;
    return 0.32;
  }

  /** 兼容旧调用：现在改走后端仓库目录，不再用 GitHub 按名字搜。 */
  function fallbackSearch(app, query) {
    return catalogSearch(String(query || (app && (app.name || app.appLabel)) || '').trim(), 0)
      .then(function (r) { return r.items; });
  }

  /* ---------- 关联落地 ---------- */

  function verifyRepo(owner, repo) {
    if (!owner || !repo) return Promise.reject(new Error('仓库格式不对'));
    return window.API.get('/repos/' + owner + '/' + repo, null, { cache: 0 })
      .then(function () { return true; },
        function () { throw new Error('取不到这个仓库，请确认 owner/repo'); });
  }

  /** 验证仓库 → 取最新 Release 里的 APK → 写台账。没有 APK 也先挂上，
      之后「检查更新」会自己补，不让自动识别因为没附件就白跑一趟。 */
  function addToLibrary(app, owner, repo) {
    var pkg = app.pkg || app.packageName;
    var name = app.name || app.appLabel || pkg;
    return verifyRepo(owner, repo).then(function () {
      return window.API.get('/repos/' + owner + '/' + repo + '/releases/latest', null, { cache: 0 })
        .then(function (res) {
          var rel = res && res.data, a = null;
          var assets = (rel && rel.assets) || [];
          for (var i = 0; i < assets.length; i++) {
            if (/\.apk$/i.test(assets[i].name || '')) { a = assets[i]; break; }
          }
          if (window.NativeBridge && window.NativeBridge.libAdd) {
            window.NativeBridge.libAdd(pkg, owner, repo, name,
              rel ? String(rel.tag_name || '') : '',
              a ? a.name : '', a ? String(a.browser_download_url || '') : '');
          }
          return { owner: owner, repo: repo, tag: rel ? String(rel.tag_name || '') : '', asset: a ? a.name : '' };
        }, function () {
          if (window.NativeBridge && window.NativeBridge.libAdd) {
            window.NativeBridge.libAdd(pkg, owner, repo, name, '', '', '');
          }
          return { owner: owner, repo: repo, tag: '', asset: '' };
        });
    });
  }

  function applyAuto(app, rec) {
    var c = rec && rec.candidates && rec.candidates[0];
    if (!c) return Promise.resolve(false);
    return addToLibrary(app, c.owner, c.repo).then(function () {
      confirm(app.pkg || app.packageName, c);
      return true;
    }, function () { return false; });
  }

  function linkManually(app, fullName) {
    var m = /^([^/\s]+)\/([^/\s]+)$/.exec(String(fullName || '').trim());
    if (!m) return Promise.reject(new Error('格式不对，要像 owner/repo 这样'));
    return addToLibrary(app, m[1], m[2].replace(/\.git$/, '')).then(function (r) {
      confirm(app.pkg || app.packageName, {
        owner: m[1], repo: m[2].replace(/\.git$/, ''), confidence: 1,
        source: 'manual', stars: 0, description: ''
      });
      return r;
    });
  }

  /* ---------- 分批识别 ---------- */

  function tracked() {
    try {
      var l = JSON.parse((window.NativeBridge && window.NativeBridge.libList && window.NativeBridge.libList()) || '[]');
      var m = {}; (l || []).forEach(function (it) { m[it.pkg] = 1; }); return m;
    } catch (e) { return {}; }
  }

  function targets(apps, force) {
    var t = tracked(), recs = records(), now = Date.now();
    return (apps || []).filter(function (a) {
      var pkg = a && (a.pkg || a.packageName);
      if (!pkg || t[pkg]) return false;
      var r = recs[pkg];
      if (!r) return true;
      if (r.status === 'skipped' || r.status === 'confirmed' || r.status === 'unlinked' || r.status === 'auto') return false;
      if (force) return true;
      if (r.status === 'pending') return false;
      return r.status === 'none' && (now - (Number(r.time) || 0) > WEEK);
    }).sort(function (a, b) {
      return (Number(b.lastUpdateTime) || 0) - (Number(a.lastUpdateTime) || 0);
    });
  }

  /** 只对这一批包名取匿名特征（原生侧按需计算，不再全量扫描拖慢主线程）。 */
  function withFeatures(batch) {
    var NB = window.NativeBridge;
    if (!NB || !NB.libScanFeatures) return batch;
    try {
      var pkgs = batch.map(function (a) { return a.pkg || a.packageName; });
      var arr = JSON.parse(NB.libScanFeatures(JSON.stringify(pkgs)) || '[]');
      var by = {}; arr.forEach(function (f) { by[f.pkg] = f; });
      return batch.map(function (a) {
        var f = by[a.pkg || a.packageName];
        if (!f) return a;
        var x = {}; for (var k in a) if (Object.prototype.hasOwnProperty.call(a, k)) x[k] = a[k];
        ['signingFingerprint', 'installerKind', 'manifestHint', 'lastUpdateTime'].forEach(function (k) {
          if (f[k] !== undefined && f[k] !== null && f[k] !== '') x[k] = f[k];
        });
        return x;
      });
    } catch (e) { return batch; }
  }

  function oneBatch(batch, force) {
    var featured = withFeatures(batch);
    function run() {
      return externalMatch(featured).then(function (res) {
        return { map: res, source: 'external-match' };
      });
    }
    return run().catch(function () {
      return new Promise(function (res) { setTimeout(res, 2000); })
        .then(run).catch(function () {
          /* 两次都失败：降级到后端目录（再兜到官方搜索），逐条独立出候选 */
          return Promise.all(featured.map(function (a) {
            return catalogSearch(a.name || a.appLabel || a.pkg, 0).then(function (r) {
              return { app: a, cs: catalogCandidates(a, r.items), source: r.source };
            });
          })).then(function (pairs) {
            var map = {}, src = 'github-search';
            pairs.forEach(function (p) {
              map[p.app.pkg || p.app.packageName] = p.cs;
              if (p.source === 'backend') src = 'backend';
            });
            return { map: map, source: src };
          });
        });
    }).then(function (r) {
      var now = Date.now();
      batch.forEach(function (a) {
        var pkg = a.pkg || a.packageName;
        var ranked = rankCandidates(a, r.map[pkg] || []);
        var v = verdictFor(a, ranked);
        saveRecord(pkg, {
          packageName: pkg, status: v,
          fullName: v === 'none' || !ranked.length ? '' : (ranked[0].owner + '/' + ranked[0].repo),
          confidence: ranked.length ? adjustedConfidence(a, ranked[0]) : 0,
          candidates: ranked, time: now, source: r.source
        });
      });
      return batch;
    });
  }

  /**
   * 识别入口。opts: { force, onProgress(done,total), autoApply }
   * 返回 Promise<{count, auto, error}>
   */
  function recognize(apps, opts) {
    opts = opts || {};
    if (!autoEnabled() && !opts.force) return Promise.resolve({ count: 0, auto: 0, error: '' });
    var list = targets(apps, !!opts.force);
    if (!list.length) return Promise.resolve({ count: 0, auto: 0, error: '' });
    var index = 0, auto = 0, err = '';
    function step() {
      if (index >= list.length) return Promise.resolve({ count: list.length, auto: auto, error: err });
      var batch = list.slice(index, index + BATCH);
      index += BATCH;
      return oneBatch(batch, !!opts.force).then(function (done) {
        if (opts.autoApply !== false) {
          return done.reduce(function (p, a) {
            return p.then(function () {
              var rec = record(a.pkg || a.packageName);
              if (rec && rec.status === 'auto') {
                return applyAuto(a, rec).then(function (ok) { if (ok) auto++; });
              }
              return null;
            });
          }, Promise.resolve());
        }
        return null;
      }).then(function () {
        if (opts.onProgress) { try { opts.onProgress(Math.min(index, list.length), list.length); } catch (e) {} }
        return step();
      });
    }
    set(LAST_KEY, Date.now());
    return step();
  }

  /** 进应用库页时跑一轮：10 分钟节流、首帧后再扫、失败静默。
      用 libScanLite（不逐包算签名指纹）并放到 setTimeout(0)，
      避免同步桥调用把列表渲染和弹层卡住。 */
  function autoRun() {
    if (!autoEnabled()) return Promise.resolve();
    var now = Date.now();
    if (now - (Number(get(LAST_KEY, 0)) || 0) < THROTTLE) return Promise.resolve();
    return new Promise(function (resolve) {
      setTimeout(function () {
        var NB = window.NativeBridge, apps = [];
        try {
          var fn = NB && (NB.libScanLite || NB.libScan);
          apps = JSON.parse((fn ? fn.call(NB) : '') || '[]');
        } catch (e) { apps = []; }
        if (!apps.length) return resolve({ count: 0, auto: 0, error: '' });
        recognize(apps, { autoApply: true }).then(function (r) { resolve(r); },
          function () { resolve({ count: 0, auto: 0, error: '' }); });
      }, 0);
    });
  }

  window.LibMatch = {
    ENDPOINT: ENDPOINT, BATCH: BATCH,
    normalizeName: normalizeName, localBoost: localBoost,
    adjustedConfidence: adjustedConfidence, rankCandidates: rankCandidates,
    verdictFor: verdictFor,
    records: records, record: record, saveRecord: saveRecord,
    autoEnabled: autoEnabled, setAuto: setAuto, clear: clear,
    skip: skip, unlink: unlink, confirm: confirm,
    postJson: postJson, parseMatches: parseMatches, candidateBody: candidateBody,
    externalMatch: externalMatch, fallbackSearch: fallbackSearch, searchScore: searchScore,
    CATALOG: CATALOG, PAGE_SIZE: PAGE_SIZE, getJson: getJson,
    parseBackendRepo: parseBackendRepo, parseGithubRepo: parseGithubRepo,
    compactQuery: compactQuery, githubSearchPage: githubSearchPage,
    catalogSearch: catalogSearch, catalogCandidates: catalogCandidates, linkCatalog: linkCatalog,
    withFeatures: withFeatures,
    verifyRepo: verifyRepo, addToLibrary: addToLibrary, applyAuto: applyAuto,
    linkManually: linkManually, targets: targets, recognize: recognize, autoRun: autoRun
  };
})();
