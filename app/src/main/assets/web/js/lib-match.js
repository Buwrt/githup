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

  /* ---------- 后端不可达时：官方搜索 + 同一套本地算分 ---------- */

  function searchScore(app, r) {
    var n = normalizeName(r && (r.name || r.repo));
    var label = normalizeName(app && (app.name || app.appLabel));
    if (n && n === label) return 0.55;
    if (n && label && (label.indexOf(n) >= 0 || n.indexOf(label) >= 0)) return 0.42;
    return 0.32;
  }

  function fallbackSearch(app, query) {
    var q = String(query || (app && (app.name || app.appLabel)) || '').trim();
    if (!q || !window.API || !window.API.get) return Promise.resolve([]);
    return window.API.get('/search/repositories', { q: q + ' in:name', per_page: 8 }, { cache: 0 })
      .then(function (res) {
        var list = (res && res.data && res.data.items) || [];
        return list.map(function (r) {
          var c = cand({
            owner: r.full_name ? r.full_name.split('/')[0] : (r.owner && r.owner.login),
            repo: r.name, confidence: searchScore(app, r),
            source: 'github-search', stars: r.stargazers_count, description: r.description
          });
          return c;
        }).filter(function (c) { return c.owner && c.repo; });
      }, function () { return []; });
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

  function oneBatch(batch, force) {
    function run() {
      return externalMatch(batch).then(function (res) {
        return { map: res, source: 'external-match' };
      });
    }
    return run().catch(function () {
      return new Promise(function (res) { setTimeout(res, 2000); })
        .then(run).catch(function () {
          /* 两次都失败：降级到官方搜索，逐条独立出候选，不空转 */
          return Promise.all(batch.map(function (a) {
            return fallbackSearch(a).then(function (cs) { return { app: a, cs: cs }; });
          })).then(function (pairs) {
            var map = {};
            pairs.forEach(function (p) { map[p.app.pkg || p.app.packageName] = p.cs; });
            return { map: map, source: 'github-search' };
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

  /** 进应用库页时跑一轮：10 分钟节流、不阻塞渲染、失败静默。 */
  function autoRun() {
    if (!autoEnabled()) return Promise.resolve();
    var now = Date.now();
    if (now - (Number(get(LAST_KEY, 0)) || 0) < THROTTLE) return Promise.resolve();
    var apps = [];
    try { apps = JSON.parse((window.NativeBridge && window.NativeBridge.libScan && window.NativeBridge.libScan()) || '[]'); }
    catch (e) { apps = []; }
    if (!apps.length) return Promise.resolve();
    return recognize(apps, { autoApply: true }).then(function (r) { return r; },
      function () { return { count: 0, auto: 0, error: '' }; });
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
    verifyRepo: verifyRepo, addToLibrary: addToLibrary, applyAuto: applyAuto,
    linkManually: linkManually, targets: targets, recognize: recognize, autoRun: autoRun
  };
})();
