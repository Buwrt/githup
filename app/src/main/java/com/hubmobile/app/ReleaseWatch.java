package com.hubmobile.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 应用库 Release 的后台准实时感知 —— 「不用点检查更新，软件先知道」。
 *
 * ## 为什么需要它
 *
 * 应用库原来只有两条路能发现新版：用户点「检查更新 / 检查全部」，或
 * 前端 App.refreshLibBadge() 的静默检查。后者被 LibBadge.refresh(6h)
 * 节流，且只在 WebView 活着（App 前台）时由 30 分钟 setInterval 触发 ——
 * 灭屏、锁屏、App 没打开时一轮都不会跑。所以体感就是「还得自己点一下」。
 *
 * 而 NotifWatchReceiver 已经有一条成熟的后台链：AlarmManager
 * setAndAllowWhileIdle 每 15 分钟唤醒、goAsync + WakeLock、开机/覆盖安装/
 * 回前台自动续链。它原本只问 /notifications。这里把「应用库 Release 窗口」
 * 挂到同一条链上，不新增组件、不改 Manifest、不新增权限。
 *
 * ## 口径
 *
 * 与 page-library.js 上一轮叠加的窗口链路一致：
 *   GET /repos/{o}/{r}/releases?per_page=10 → published_at 降序
 *   → 预发布双重判定 → 窗口内回退找有 .apk 的那一版
 *   → tag / 构建号 / versionCode / published_at / releaseId / assetId /
 *     digest / 跳过此版 多信号裁决 → 写回台账 has_update → 发系统通知。
 *
 * ## 配额
 *
 * 每个 owner/repo 存一份 ETag，下轮带 If-None-Match。GitHub 对条件请求
 * 返回 304，且 304 不计入 REST 速率限额 —— 所以 15 分钟一轮几乎不花配额，
 * 这也是能把「主动问」做得比 6 小时节流密得多的前提。
 *
 * ## 边界
 *
 * GitHub 不向客户端推送 Release 事件（Webhook 要自己的服务器），所以
 * 「第一个知道」是准实时：15 分钟级 + 系统通知；Doze / 部分 ROM 可能推迟。
 * 这里是叠加，不取消任何原有机制。
 */
public final class ReleaseWatch {

    private static final String TAG = "githup-release-watch";
    private static final String PREF = "release_watch";
    private static final String KEY_ETAG = "etag_";
    private static final String KEY_SEEN = "seen_";
    public static final String CHANNEL = "githup_release_updates";
    private static final int WINDOW = 10;
    private static final int NOTIF_ID = 3102;
    private static final int MAX_SHOW = 5;

    private ReleaseWatch() { }

    /** 由 NotifWatchReceiver.checkOnce 的 finally 调用；调用方保证不在主线程。 */
    static void check(Context ctx, String token) {
        if (ctx == null || token == null || token.isEmpty()) return;
        try {
            AppLibrary lib = AppLibrary.get(ctx);
            JSONArray rows = new JSONArray(lib.list());
            if (rows.length() == 0) return;

            /* 同一个仓库只要问一次，多行共用一份窗口 */
            LinkedHashMap<String, List<JSONObject>> groups = new LinkedHashMap<String, List<JSONObject>>();
            for (int i = 0; i < rows.length(); i++) {
                JSONObject r = rows.optJSONObject(i);
                if (r == null) continue;
                if (r.optBoolean("ignoreUpdate", false) || r.optBoolean("pending", false)) continue;
                String owner = r.optString("owner", ""), repo = r.optString("repo", "");
                if (owner.isEmpty() || repo.isEmpty()) continue;
                String key = owner + "/" + repo;
                List<JSONObject> l = groups.get(key);
                if (l == null) { l = new ArrayList<JSONObject>(); groups.put(key, l); }
                l.add(r);
            }
            if (groups.isEmpty()) return;

            SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
            List<String[]> fresh = new ArrayList<String[]>();   // {app_name, tag, repo}

            for (Map.Entry<String, List<JSONObject>> e : groups.entrySet()) {
                try {
                    Map<String, String> h = new HashMap<String, String>();
                    h.put("Authorization", "Bearer " + token);
                    h.put("Accept", "application/vnd.github+json");
                    h.put("User-Agent", "githup/1.0");
                    String etag = sp.getString(KEY_ETAG + e.getKey(), "");
                    if (!etag.isEmpty()) h.put("If-None-Match", etag);

                    Http.Response resp = Http.request("GET",
                            "https://api.github.com/repos/" + e.getKey()
                                    + "/releases?per_page=" + WINDOW, null, h);
                    if (resp == null) continue;
                    if (resp.code == 304) continue;          // 没变化，且不耗配额
                    if (resp.code < 200 || resp.code >= 300) {
                        Log.d(TAG, e.getKey() + " 返回 " + resp.code + "，本轮跳过");
                        continue;
                    }
                    String newEtag = "";
                    try { newEtag = new JSONObject(resp.headers).optString("etag", ""); }
                    catch (Throwable ignored) { }
                    if (!newEtag.isEmpty()) sp.edit().putString(KEY_ETAG + e.getKey(), newEtag).apply();

                    JSONArray rels = new JSONArray(resp.body);
                    List<JSONObject> window = sortAndFilter(rels, e.getValue());
                    if (window.isEmpty()) continue;          // 空窗口 = 拉取失败，不动旧状态

                    for (JSONObject row : e.getValue()) {
                        try {
                            Hit hit = resolve(row, window);
                            if (hit == null || !isNew(row, hit)) continue;
                            if (commit(ctx, lib, row, hit)) {
                                String app = row.optString("app_name", row.optString("pkg", ""));
                                String seenKey = KEY_SEEN + row.optString("pkg", "");
                                String seen = sp.getString(seenKey, "");
                                if (!seen.equals(hit.tag)) {
                                    fresh.add(new String[]{app, hit.tag, e.getKey()});
                                    sp.edit().putString(seenKey, hit.tag).apply();
                                }
                            }
                        } catch (Throwable t) {
                            Diag.caught(Diag.NATIVE, t);
                        }
                    }
                } catch (Throwable t) {
                    Diag.caught(Diag.NATIVE, t);
                    Log.w(TAG, "检查 " + e.getKey() + " 失败: " + t);
                }
            }
            if (!fresh.isEmpty()) notify(ctx, fresh);
        } catch (Throwable t) {
            Diag.caught(Diag.NATIVE, t);
            Log.w(TAG, "应用库后台检查失败: " + t);
        }
    }

    /** published_at 降序 + 预发布双重判定（组内任意一行开了收预发布就不排）。 */
    private static List<JSONObject> sortAndFilter(JSONArray arr, List<JSONObject> rows) {
        List<JSONObject> out = new ArrayList<JSONObject>();
        boolean includePre = false;
        for (JSONObject r : rows) if (r.optBoolean("preRelease", false)) includePre = true;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null) out.add(o);
        }
        java.util.Collections.sort(out, new java.util.Comparator<JSONObject>() {
            public int compare(JSONObject a, JSONObject b) {
                String x = b.optString("published_at", b.optString("created_at", ""));
                String y = a.optString("published_at", a.optString("created_at", ""));
                return x.compareTo(y);
            }
        });
        if (includePre) return out;
        List<JSONObject> filtered = new ArrayList<JSONObject>();
        for (JSONObject o : out) if (!effPre(o)) filtered.add(o);
        return filtered;
    }

    /** flag 或 tag 标记任一命中就算预发布（与前端 effPre 同口径）。 */
    private static boolean effPre(JSONObject rel) {
        if (rel.optBoolean("prerelease", false)) return true;
        String s = (rel.optString("tag_name", "") + " " + rel.optString("name", "")).toLowerCase();
        return s.indexOf("alpha") >= 0 || s.indexOf("beta") >= 0 || s.indexOf("canary") >= 0
                || s.indexOf("nightly") >= 0 || s.indexOf("preview") >= 0
                || s.indexOf("snapshot") >= 0 || s.indexOf("pre-release") >= 0;
    }

    private static boolean isApk(String n) {
        String s = (n == null ? "" : n).toLowerCase();
        return s.endsWith(".apk") && !s.matches(".*\\.(sha256|sha1|md5|sig|asc|pem|json)\\.apk");
    }

    private static final class Hit {
        JSONObject rel, asset;
        String tag;
        long publishedAt;
    }

    /** 窗口内回退找可安装 APK；身份闸避免「只有一份就信它」选错应用。 */
    private static Hit resolve(JSONObject row, List<JSONObject> window) {
        String mine = row.optString("installed_asset", row.optString("latest_asset", ""));
        List<String> need = coreTokens(mine);
        for (JSONObject rel : window) {
            JSONArray assets = rel.optJSONArray("assets");
            if (assets == null) continue;
            JSONObject best = null;
            boolean anyCompatible = false;
            for (int i = 0; i < assets.length(); i++) {
                JSONObject a = assets.optJSONObject(i);
                if (a == null || !isApk(a.optString("name", ""))) continue;
                if (need.isEmpty() || hasAll(a.optString("name", ""), need)) {
                    anyCompatible = true;
                    if (best == null) best = a;
                }
            }
            if (!anyCompatible || best == null) continue;   // 这一版没有「我们这个应用」的包，回退
            Hit h = new Hit();
            h.rel = rel; h.asset = best;
            h.tag = rel.optString("tag_name", "");
            h.publishedAt = parseTime(rel.optString("published_at", rel.optString("created_at", "")));
            return h;
        }
        return null;
    }

    /** 身份词：与前端 tokensOf 同口径，短 commit hash 不算身份。 */
    private static List<String> coreTokens(String name) {
        List<String> out = new ArrayList<String>();
        String s = (name == null ? "" : name).toLowerCase().replaceAll("\\.apk$", "");
        String[] ts = s.split("[^a-z0-9]+");
        for (String t : ts) {
            if (t.length() <= 1) continue;
            if (t.matches("v?\\d+(\\.\\d+)*") || t.matches("\\d+[a-z]") || t.matches("[0-9a-f]{7,40}")) continue;
            if (t.equals("apk") || t.equals("signed") || t.equals("unsigned") || t.equals("release")
                    || t.equals("debug") || t.equals("app") || t.equals("android")) continue;
            out.add(t);
        }
        return out;
    }

    private static boolean hasAll(String name, List<String> need) {
        java.util.Set<String> set = new java.util.HashSet<String>();
        String[] ts = (name == null ? "" : name).toLowerCase().replaceAll("\\.apk$", "").split("[^a-z0-9]+");
        for (String t : ts) set.add(t);
        for (String n : need) if (!set.contains(n)) return false;
        return true;
    }

    private static long parseTime(String s) {
        try {
            java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US);
            f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
            return f.parse(s).getTime();
        } catch (Throwable t) { return 0L; }
    }

    private static long numOfTag(String tag) {
        String s = tag == null ? "" : tag.trim();
        if (s.length() > 0 && (s.charAt(0) == 'v' || s.charAt(0) == 'V')) s = s.substring(1);
        return s.matches("\\d{1,12}") ? Long.parseLong(s) : 0L;
    }

    /** 多信号裁决：与前端 windowVerdict 同口径。 */
    private static boolean isNew(JSONObject row, Hit hit) {
        String tag = hit.tag;
        if (tag.isEmpty()) return false;
        String skipped = row.optString("skipped_tag", "");
        if (!skipped.isEmpty() && skipped.equals(tag)) return false;
        String instTag = row.optString("installed_tag", "");
        String instVName = row.optString("installed_vname", "");
        String latestTag = row.optString("latest_tag", "");
        long checkedAt = row.optLong("checkedAt", 0L);
        long instCode = row.optLong("installedVCode", 0L);
        String url = hit.asset.optString("browser_download_url", "");

        /* 同一 tag 且就是同一个文件：只有发布时间明显前进（重新发版）才算新 */
        if (tag.equals(instTag) || (instTag.isEmpty() && tag.equals(instVName))) {
            String known = row.optString("installed_url", "");
            if (!url.isEmpty() && url.equals(known) && !(hit.publishedAt > checkedAt)) return false;
        }
        long tn = numOfTag(tag);
        if (tn > 0 && instCode > 0) return tn > instCode;                 // 构建号体系
        long c = AppLibrary.codeOfTag(tag), ci = AppLibrary.codeOfTag(instTag.isEmpty() ? instVName : instTag);
        if (c > 0 && ci > 0) return c > ci;                               // x.y.z 体系
        if (hit.publishedAt > 0 && checkedAt > 0 && hit.publishedAt > checkedAt) return true;
        if (!tag.equals(latestTag) && (!instTag.isEmpty() || !instVName.isEmpty())) return true;
        return !tag.equals(instTag) && !tag.equals(instVName)
                && (!instTag.isEmpty() || !instVName.isEmpty());
    }

    /** 写回台账：字段与前端 commitLatest 一致，带 windowNewer=true。 */
    private static boolean commit(Context ctx, AppLibrary lib, JSONObject row, Hit hit) {
        try {
            JSONObject o = new JSONObject();
            o.put("tag", hit.tag);
            o.put("vName", hit.rel.optString("name", hit.tag));
            long c = AppLibrary.codeOfTag(hit.tag);
            o.put("vCode", c > 0 ? c : numOfTag(hit.tag));
            o.put("asset", hit.asset.optString("name", ""));
            o.put("url", hit.asset.optString("browser_download_url", ""));
            o.put("size", hit.asset.optLong("size", 0L));
            o.put("notes", hit.rel.optString("body", "").substring(
                    0, Math.min(400, hit.rel.optString("body", "").length())));
            o.put("windowNewer", true);
            o.put("publishedAt", hit.publishedAt);
            o.put("releaseId", hit.rel.optLong("id", 0L));
            o.put("assetId", hit.asset.optLong("id", 0L));
            o.put("digest", hit.asset.optString("digest", ""));
            return lib.setLatest(row.optString("pkg", ""), o.toString());
        } catch (Throwable t) {
            Diag.caught(Diag.NATIVE, t);
            return false;
        }
    }

    private static boolean canNotify(Context ctx) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return false;
            if (Build.VERSION.SDK_INT >= 24 && !nm.areNotificationsEnabled()) return false;
            if (Build.VERSION.SDK_INT >= 33 && ctx.checkSelfPermission(
                    android.Manifest.permission.POST_NOTIFICATIONS)
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) return false;
            return true;
        } catch (Throwable t) { return false; }
    }

    private static void notify(Context ctx, List<String[]> items) {
        if (!canNotify(ctx)) return;
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL,
                        "应用库更新", NotificationManager.IMPORTANCE_DEFAULT);
                ch.setDescription("应用库里的仓库发布了新版本时提醒");
                nm.createNotificationChannel(ch);
            }
            /* 点通知直达应用库：复用 MainActivity.applyNotifRoute 的 route extra */
            Intent open = new Intent(ctx, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            open.putExtra("route", "/library");
            int pif = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 23) pif |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getActivity(ctx, 2103, open, pif);

            android.app.Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) b = new android.app.Notification.Builder(ctx, CHANNEL);
            else b = new android.app.Notification.Builder(ctx);

            int total = items.size();
            if (total == 1) {
                String[] it = items.get(0);
                b.setContentTitle(it[0] + " 有新版本")
                 .setContentText(it[2] + " · " + it[1]);
            } else {
                android.app.Notification.InboxStyle inbox = new android.app.Notification.InboxStyle();
                int n = Math.min(total, MAX_SHOW);
                for (int i = 0; i < n; i++) {
                    String[] it = items.get(i);
                    inbox.addLine(it[0] + " · " + it[1]);
                }
                if (total > n) inbox.addLine("还有 " + (total - n) + " 个…");
                inbox.setBigContentTitle(total + " 个应用有新版本");
                inbox.setSummaryText("点开查看应用库");
                b.setContentTitle(total + " 个应用有新版本")
                 .setContentText(items.get(0)[0] + " 等")
                 .setStyle(inbox);
            }
            b.setSmallIcon(android.R.drawable.stat_sys_download_done)
             .setContentIntent(pi)
             .setAutoCancel(true)
             .setOnlyAlertOnce(true);
            nm.notify(NOTIF_ID, b.build());
            Log.d(TAG, "已发应用库更新通知，共 " + total + " 个");
        } catch (Throwable t) {
            Diag.caught(Diag.NATIVE, t);
        }
    }
}
