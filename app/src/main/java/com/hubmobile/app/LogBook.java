package com.hubmobile.app;

import android.content.Context;
import android.os.Build;
import android.os.Environment;
import android.util.Log;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * 错误日志：把「用着用着出的毛病」记成一份谁都看得懂的小本子。
 *
 * 它和崩溃自记（CrashLog）的分工 ——
 *   CrashLog 只管「进程崩了没有」，记的是完整 Java 堆栈；
 *   LogBook 管「功能不好使了没有」——翻译引擎全挂、请求一直失败、
 *   页面脚本报错、关键操作，这些都不会让 App 崩，但都是用户真实碰到的问题。
 *
 * 为什么不用专业术语 ——
 *   这份日志是给普通用户看的，也是给帮忙排查的人 / AI 看的。
 *   写「翻译引擎全部不可用」比写「NoAvailableEngineException at
 *   TranslateService:2633」有用得多 —— 前者谁都能看懂，后者要人去翻代码。
 *
 * 存在哪 ——
 *   **平时只记在 App 内部**（应用私有目录），不碰公共下载目录。
 *
 *   以前是「一出错就往 Download/githup/错误日志/ 写」—— 结果用户没要求
 *   导出，下载目录里也天天冒出一个日志文件，还跟着下载历史一起被同步
 *   （历史跟着本地走，于是日志也混在里面）。
 *
 *   现在的规定是：
 *     · 出错了        → 自动记进 **App 内部**的小本子（用户看不见，不污染下载目录）
 *     · 想拿去用      → 自己去「关于 githup → 下载错误日志 → 保存到本地」
 *                       手动导出，这时才写进 Download/githup/错误日志/
 *
 *   所以「自动」和「手动」是分开的：内部随时记，公共目录只有手动才有。
 *
 * 按天清零 ——
 *   文件名带日期。第二天第一次写日志时，老文件原样留在那儿（用户想看还能看），
 *   但新的一天从空白开始 —— 「今天出过什么问题」一打开就是干净的。
 *   同时**每两天自动清理一次**：只保留最近 2 天，更早的自动删掉。
 *   一天一份（AJ-B）：公共目录里系统给重名文件加的 `(1)` / `(2) (1)`，
 *   以及旧版 512KB 分卷 `-2` / `-3`，首次写日志时按日期前缀全部并进
 *   `错误日志-YYYY-MM-DD.txt` 并删除多余条目，之后只往这一份追加。
 *
 *   清理范围（AJ22 收窄）：**只清 `错误日志-*.txt`** —— App 私有的按天
 *   日志，以及下载过程中镜像到 `Download/githup/错误日志/` 下的同名日志。
 *   ⚠️ 明确不清：`错误日志导出-*.txt`（用户手动「保存到本地」的副本，
 *   要拿去发人/留存的）、分享副本 `githup-errorlog-*.txt`、用户下载的
 *   APK/zip/源码包等任何其他文件。判断不了时间的条目一律跳过。
 *
 * 写失败怎么办 ——
 *   Android 10+ 的公共目录受分区存储限制。所以这里备了三级退路：
 *   公共 Download 目录 → 应用外部目录 → 应用内部目录。哪级能写用哪级；
 *   真的一处都写不进也绝不抛异常（用户不该因为记日志失败而受影响）。
 */
final class LogBook {

    private LogBook() { }

    /**
     * 公共目录里的子目录名（两个常量，用错一个文件就「消失」）——
     *
     *   File 直接写（Android 9 及以下）：父目录已经是 Download，
     *   这里只写 Download 下面的部分。
     *
     *   MediaStore（Android 10+）：RELATIVE_PATH 必须从存储根算起，
     *   且必须以 "Download/" 开头。传 "githup/错误日志" 会在 insert 时
     *   直接抛 IllegalArgumentException（Primary directory not allowed），
     *   而且写入失败被我们 catch 住了 —— 表现就是一切看着正常，
     *   文件却永远落不进公共目录，悄悄退到了私有目录。
     *   上一版「按路径找不到文件」就是这个原因。
     */
    private static final String PUBLIC_SUBDIR = "githup/错误日志";
    /** MediaStore 的 RELATIVE_PATH：从存储根算起，必须以 "Download/" 开头 */
    private static final String PUBLIC_RELATIVE = "Download/" + PUBLIC_SUBDIR;
    /** 日志文件名前缀与后缀 */
    private static final String FILE_PREFIX = "错误日志-";
    /** 本 App 在公共 Download 里的根树（清理只在这棵树里动手） */
    private static final String PUBLIC_ROOT = "Download/githup";
    /** 保留最近几天（用户口径：每两天自动清理一次） */
    private static final int KEEP_DAYS = 2;
    /** 两次清理之间的间隔：48 小时。App 连着开几天不重启也会按时清 */
    private static final long CLEAN_INTERVAL_MS = KEEP_DAYS * 24L * 3600L * 1000L;
    private static volatile long sLastClean = 0L;
    /* 同一天只归并一次：公共目录当天唯一条目 / 私有目录归并标记 */
    private static volatile String sPublicDay = "";
    private static volatile android.net.Uri sPublicItem = null;
    private static volatile String sPrivateDay = "";
    /** 单个文件上限，超了另起一个（免一天写到几十兆） */
    private static final long MAX_BYTES = 512L * 1024L;

    private static volatile boolean installed = false;
    private static volatile boolean sessionMarked = false;
    /** 已经探测出可写的目录，缓存起来省得每次写都探一遍 */
    private static volatile File resolvedDir = null;
    /** 自动保存开关：默认关（不污染下载目录），用户在「错误日志」弹层里打开 */
    private static final String PREF = "githup_log_prefs";
    private static final String KEY_AUTO = "auto_save";

    /* ==================================================================
     *  初始化
     * ================================================================== */

    /** App.onCreate 调一次：清掉过期日志。 */
    static void install(Context ctx) {
        if (ctx == null || installed) return;
        installed = true;
        try { maybeCleanOld(ctx); } catch (Throwable ignored) { }
        /* 全层诊断：启动即做设备自检，把「手机侧」的问题主动写进当天日志。
         * 幂等，且必须在 installed=true 之后（Diag 回调 write 不再依赖 install）。 */
        try { Diag.install(ctx); } catch (Throwable ignored) { }
    }

    /**
     * 「每两天自动清理一次」的真正执行点。
     *
     * 只靠 App.onCreate 不够：有人几天不重启 App，Application.onCreate
     * 一次都不再触发，日志就永远清不到。所以写日志的入口也顺手调一次，
     * 用 48 小时节流，满两天才真跑；启动那次 sLastClean=0 必定执行。
     * 全程吞异常，记日志这件事绝不能拖慢或影响主流程。
     */
    private static void maybeCleanOld(Context ctx) {
        if (ctx == null) return;
        long now = System.currentTimeMillis();
        if (now - sLastClean < CLEAN_INTERVAL_MS) return;
        sLastClean = now;
        try { cleanOld(ctx); } catch (Throwable ignored) { }
    }

    /**
     * 每个界面起来时调一次，保证热启动也有个起点。
     * （覆盖安装后系统常沿用旧进程，Application.onCreate 不再触发，
     *  不补这一条的话当天第一行日志会缺上下文。）
     */
    static void markSession(Context ctx, String where) {
        if (ctx == null || sessionMarked) return;
        sessionMarked = true;
        note(ctx, "打开应用（" + nz(where, "界面") + "）");
    }

    /* ==================================================================
     *  写日志（对外就这三个方法）
     * ================================================================== */

    /* ──────────────────────────────────────────────────────────────
     * 「下载过程中自动打开」
     *
     * 用户口径：开关默认关（不污染下载目录），但只要正在下载就自动视作开。
     * 不做 begin/end 配对 —— 下载有换道、限速、异步回调、系统 DownloadManager
     * 重启等七八条收尾路径，配对一漏就会永久卡在「开」，反而天天写公共目录。
     *
     * 改用**事件驱动的滑动窗口**：任何下载事件（开始/进度/换道/失败/成功）
     * 都刷新一下时间戳，窗口内 autoSaveOn() 为真；静默 WINDOW_MS 后自动还原
     * 成用户原来的设定。零配对、零泄漏，天然覆盖所有异步分支。
     * ────────────────────────────────────────────────────────────── */
    private static final long DL_WINDOW_MS = 5L * 60L * 1000L;   // 下载收尾后仍留 5 分钟
    private static volatile long sLastDlEvent = 0L;
    private static volatile int  sDlEvents = 0;

    /** 自动保存开关（普通 prefs，非敏感；不进 Keystore） */
    public static boolean autoSaveOn(Context ctx) {
        try {
            if (ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).getBoolean(KEY_AUTO, false)) return true;
        } catch (Throwable ignored) { }
        return downloadActive();
    }
    public static void setAutoSave(Context ctx, boolean on) {
        try { ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putBoolean(KEY_AUTO, on).apply(); }
        catch (Throwable ignored) { }
    }

    /** 当前是否处于「下载窗口」内（给弹层显示「下载中，自动开启」用） */
    public static boolean downloadActive() {
        long t = sLastDlEvent;
        return t > 0L && System.currentTimeMillis() - t < DL_WINDOW_MS;
    }
    public static int downloadEventCount() { return sDlEvents; }

    /** 任何下载事件调一次：刷新窗口、自动把这一行镜像到公共目录 */
    public static void markDownload() {
        sLastDlEvent = System.currentTimeMillis();
        sDlEvents++;
    }

    /**
     * 记一条错误：功能出问题了。
     *
     * @param what 大白话描述，如「翻译引擎全部不可用」
     * @param why  补充原因（可为空），如「试了 5 个引擎都没响应」
     */
    static void error(Context ctx, String what, String why) {
        error(ctx, what, why, false);
    }
    /** forcePublic：下载过程中的日志无条件落一份到公共目录（不依赖开关） */
    static void error(Context ctx, String what, String why, boolean forcePublic) {
        if (ctx == null || what == null) return;
        write(ctx, "【出错了】" + what + (isBlank(why) ? "" : "。" + why), forcePublic);
    }

    /**
     * 记一条普通记录：关键操作，用来还原「我当时在干什么」。
     *
     * @param what 如「开始翻译」/「退出登录」/「上传文件：xxx.zip」
     */
    static void note(Context ctx, String what) {
        note(ctx, what, false);
    }
    /** forcePublic：下载过程中的日志无条件落一份到公共目录（不依赖开关） */
    static void note(Context ctx, String what, boolean forcePublic) {
        if (ctx == null || what == null) return;
        write(ctx, "· " + what, forcePublic);
    }

    /**
     * 记崩溃：由 CrashLog 在最外层异常处理器里转交。
     * 这条路必须最省事、最不可能失败。
     *
     * @param brief 一句话摘要
     * @param stack 完整堆栈（可为空）
     */
    /** 写多行原始内容（环境快照、异常堆栈）。每行加缩进，保持人能读。 */
    static void raw(Context ctx, String text) {
        raw(ctx, text, false);
    }
    static void raw(Context ctx, String text, boolean forcePublic) {
        if (ctx == null || text == null || text.isEmpty()) return;
        maybeCleanOld(ctx);   // 多行日志这条入口也要覆盖
        StringBuilder sb = new StringBuilder();
        /* 先切数组再拼：stamp() + "  " + text.split(...) 会被解析成
         * ("  " + String[])，for-each 拿到 String，CI 实测编译报错。 */
        String[] arr = text.replace("\r", "").split("\n");
        for (int i = 0; i < arr.length; i++) {
            String l = arr[i];
            sb.append(i == 0 ? stamp() + "  " + l : "  " + l).append("\n");
        }
        try {
            File dir = logDir(ctx);
            if (dir == null) return;
            if (!dir.exists() && !dir.mkdirs()) return;
            File f = consolidatePrivate(dir);
            FileOutputStream fos = null;
            try {
                fos = new FileOutputStream(f, true);
                fos.write(sb.toString().getBytes("UTF-8"));
                fos.flush();
            } finally { close(fos); }
        } catch (Throwable t) {
            try { Log.w("githup-log", "写多行日志失败: " + t); } catch (Throwable ignored) { }
        }
        /* 下载中的异常堆栈也一并镜像，否则公共目录里只有一句结论没有现场 */
        try {
            if (forcePublic || autoSaveOn(ctx)) appendToPublic(ctx, sb.toString());
        } catch (Throwable ignored) { }
    }

    static void crash(Context ctx, String brief, String stack) {
        if (ctx == null) return;
        StringBuilder sb = new StringBuilder();
        sb.append("【闪退了】").append(nz(brief, "程序异常退出"));
        if (stack != null && !stack.isEmpty()) {
            sb.append("\n    详细堆栈（给开发者看）：");
            for (String l : stack.split("\n")) {
                if (l.trim().isEmpty()) continue;
                sb.append("\n      ").append(l.trim());
            }
        }
        write(ctx, sb.toString());
    }

    /* ==================================================================
     *  实际落盘
     * ================================================================== */

    private static void write(Context ctx, String text) {
        write(ctx, text, false);
    }

    private static void write(Context ctx, String text, boolean forcePublic) {
        maybeCleanOld(ctx);   // 每两天清一次，App 常驻不重启也生效
        String line = stamp() + "  " + text + "\n";

        /*
          ⚠️ 只写 App 内部，**不碰公共下载目录**。

          以前这里第一句就是 `if (appendToPublic(ctx, line)) return;` ——
          一出错就往 Download/githup/错误日志/ 写，于是用户没导出过，
          下载目录里也天天冒出一个日志文件；它还会被「历史跟着本地走」
          的同步逻辑扫进下载记录里。

          现在公共目录**只有用户手动点「保存到本地」时**才写（见 save()）。
          出错了自动记，但记在内部 —— 这是要求的「自动保存」，
          和「手动导出」是两件事。
        */
        try {
            File dir = logDir(ctx);
            if (dir == null) return;
            if (!dir.exists() && !dir.mkdirs()) return;

            /* 一天只写一份：把 (1)/(2) (1)/-2 这些变体并进主文件，
               不再按 512KB 分卷（散成一堆正是从这里开始的）。 */
            File f = consolidatePrivate(dir);

            FileOutputStream fos = null;
            try {
                fos = new FileOutputStream(f, true);
                fos.write(line.getBytes("UTF-8"));
                fos.flush();
            } finally {
                close(fos);
            }
        } catch (Throwable t) {
            // 记日志失败绝不能影响 App 本身
            try { Log.w("githup-log", "写日志失败: " + t); } catch (Throwable ignored) { }
        }
        /* 三选一即镜像到公共目录：
         *   ① 用户手动开了「自动保存到本地」（所有层）
         *   ② 正处于下载窗口（下载过程中自动打开，结束后自动还原）
         *   ③ 这一行本身就是下载层日志（兜底，防窗口没刷到）
         * 默认关时不下任何东西，写失败静默，绝不拖慢主流程。 */
        try {
            if (forcePublic || autoSaveOn(ctx)) appendToPublic(ctx, line);
        } catch (Throwable ignored) { }
    }

    /* ---------------- 公共目录（MediaStore）----------------
     *
     * Android 10 起，App 不能再用 File 直接往公共 Download 目录写东西，
     * 必须通过 MediaStore 登记一个条目，再往里写数据流。
     * 这也是唯一能让用户「用文件管理器按平常路径找到」的合法做法。
     *
     * 两段式（API 29+）：
     *   1. 插入一条记录，IS_PENDING=1（表示「还在写，先别给别人看」）
     *   2. 写数据流
     *   3. 把 IS_PENDING 改回 0（提交，这时才真正出现在文件管理器里）
     *
     * Android 9 及以下没有分区存储，直接 File 写就行。
     */

    /** 追加一行到公共目录的当天日志；成功返回 true */
    private static boolean appendToPublic(Context ctx, String line) {
        try {
            if (Build.VERSION.SDK_INT < 29) {
                ensureSinglePublicToday(ctx);   // 顺带把当天变体并成一份
                return appendToPublicLegacy(ctx, line);
            }
            return appendToPublicModern(ctx, line);
        } catch (Throwable t) {
            return false;
        }
    }

    /**
     * API 29+：把一行追加到公共目录里的当天日志。
     *
     * 关键点：MediaStore 每条记录就是「一个文件」，不能对同一条反复 insert
     * （那样文件管理器里会冒出一串同名文件）。所以是先按文件名查：
     *   找到今天那条 → 读出原内容 + 新行，用「wt」整份重写
     *   没找到        → 才新建一条
     * 无论哪条路，文件管理器里今天始终只有一个
     * 「错误日志-2026-10-01.txt」。
     */
    private static boolean appendToPublicModern(Context ctx, String line) {
        android.content.ContentResolver cr = ctx.getContentResolver();
        if (cr == null) return false;
        /* 先归并：当天所有 (1)/(2) (1)/-2 变体合成唯一一条 */
        android.net.Uri item = ensureSinglePublicToday(ctx);
        if (item == null) return false;
        byte[] old = readPublic(ctx, item);
        java.io.OutputStream os = null;
        try {
            os = cr.openOutputStream(item, "wt");
            if (os == null) return false;
            if (old != null && old.length > 0) os.write(old);
            os.write(line.getBytes("UTF-8"));
            os.flush();
        } catch (Throwable t) {
            /* 条目可能被系统/用户删掉，清缓存下次重新归并 */
            sPublicDay = ""; sPublicItem = null;
            return false;
        } finally { close(os); }
        return true;
    }

    /** API ≤28：没有分区存储，直接 File 写 */
    private static boolean appendToPublicLegacy(Context ctx, String line) {
        try {
            File pub = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (pub == null) return false;
            File dir = new File(pub, PUBLIC_SUBDIR);
            if (!dir.exists() && !dir.mkdirs()) return false;
            File f = new File(dir, FILE_PREFIX + todayStr() + ".txt");
            FileOutputStream fos = null;
            try {
                fos = new FileOutputStream(f, true);
                fos.write(line.getBytes("UTF-8"));
                fos.flush();
            } finally {
                close(fos);
            }
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    /** 读公共目录里某个条目已有的内容 */
    private static byte[] readPublic(Context ctx, android.net.Uri item) {
        java.io.InputStream in = null;
        try {
            in = ctx.getContentResolver().openInputStream(item);
            if (in == null) return null;
            java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int r;
            while ((r = in.read(buf)) > 0) bos.write(buf, 0, r);
            return bos.toByteArray();
        } catch (Throwable t) {
            return null;
        } finally {
            close(in);
        }
    }

    /**
     * 公共目录里「今天」只允许存在一个文件。
     *
     * 系统不让同名文件共存，会自己把新文件改名成
     *   错误日志-2026-12-02 (1).txt / 错误日志-2026-12-02 (2) (1).txt …
     * 旧代码只按完整文件名查，认不出这些带括号的，于是每次都新建，
     * 一天散成一堆。这里按「日期前缀」把当天所有变体找出来：
     *   · 按 _ID 升序（创建顺序）读内容拼到一起
     *   · 只留 _ID 最小的一条当主，其余删掉
     *   · 主条目名字规整回 错误日志-YYYY-MM-DD.txt
     * 每天只归并一次，之后直接用缓存的 Uri，不会每条日志都扫一遍。
     */
    private static android.net.Uri ensureSinglePublicToday(Context ctx) {
        final String day = todayStr();
        final String std = FILE_PREFIX + day + ".txt";
        if (sPublicDay.equals(day) && sPublicItem != null) return sPublicItem;
        try {
            if (Build.VERSION.SDK_INT < 29) {
                File pub = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if (pub == null) return null;
                File dir = new File(pub, PUBLIC_SUBDIR);
                if (!dir.exists() && !dir.mkdirs()) return null;
                File stdF = new File(dir, std);
                consolidateLegacyPublic(dir, day, stdF);
                android.net.Uri u = android.net.Uri.fromFile(stdF);
                sPublicDay = day; sPublicItem = u;
                return u;
            }
            android.content.ContentResolver cr = ctx.getContentResolver();
            if (cr == null) return null;
            final android.net.Uri parent =
                    android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI;
            final java.util.List<Long> ids = new java.util.ArrayList<Long>();
            android.database.Cursor c = null;
            try {
                c = cr.query(parent,
                        new String[]{
                                android.provider.MediaStore.MediaColumns._ID,
                                android.provider.MediaStore.MediaColumns.DISPLAY_NAME,
                                android.provider.MediaStore.MediaColumns.RELATIVE_PATH},
                        android.provider.MediaStore.MediaColumns.RELATIVE_PATH + " LIKE ?",
                        new String[]{PUBLIC_ROOT + "%"}, null);
                if (c == null) return null;
                int iId = c.getColumnIndex(android.provider.MediaStore.MediaColumns._ID);
                int iName = c.getColumnIndex(android.provider.MediaStore.MediaColumns.DISPLAY_NAME);
                while (c.moveToNext()) {
                    if (iId < 0) continue;
                    String n = iName >= 0 ? c.getString(iName) : null;
                    /* isAutoLog 排除「导出-」副本；再按日期前缀锁定今天 */
                    if (!isAutoLog(n) || !n.startsWith(FILE_PREFIX + day)) continue;
                    ids.add(c.getLong(iId));
                }
            } finally {
                if (c != null) try { c.close(); } catch (Throwable ignored) { }
            }

            if (ids.isEmpty()) {
                android.content.ContentValues cv = new android.content.ContentValues();
                cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, std);
                cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "text/plain");
                cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, PUBLIC_RELATIVE);
                cv.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1);
                android.net.Uri item = cr.insert(parent, cv);
                if (item == null) return null;
                android.content.ContentValues done = new android.content.ContentValues();
                done.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0);
                try { cr.update(item, done, null, null); } catch (Throwable ignored) { }
                sPublicDay = day; sPublicItem = item;
                return item;
            }

            java.util.Collections.sort(ids);   // 创建顺序，最早的当主
            long mainId = ids.get(0);
            android.net.Uri main = android.content.ContentUris.withAppendedId(parent, mainId);
            StringBuilder sb = new StringBuilder();
            for (long id : ids) {
                byte[] b = readPublic(ctx,
                        android.content.ContentUris.withAppendedId(parent, id));
                if (b != null && b.length > 0) {
                    sb.append(new String(b, "UTF-8"));
                    if (sb.length() > 0 && sb.charAt(sb.length() - 1) != '\n') sb.append("\n");
                }
            }
            java.io.OutputStream os = null;
            try {
                os = cr.openOutputStream(main, "wt");
                if (os != null) { os.write(sb.toString().getBytes("UTF-8")); os.flush(); }
            } catch (Throwable ignored) { } finally { close(os); }
            for (int k = 1; k < ids.size(); k++) {
                try {
                    cr.delete(android.content.ContentUris.withAppendedId(parent, ids.get(k)),
                            null, null);
                } catch (Throwable ignored) { }
            }
            android.content.ContentValues cv = new android.content.ContentValues();
            cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, std);
            cv.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0);
            try { cr.update(main, cv, null, null); } catch (Throwable ignored) { }
            sPublicDay = day; sPublicItem = main;
            return main;
        } catch (Throwable ignored) { return null; }
    }

    /** API ≤28：把当天带括号 / 带序号的变体并进标准文件后删除。 */
    private static void consolidateLegacyPublic(File dir, final String day, File std) {
        try {
            File[] all = dir.listFiles();
            if (all == null) return;
            java.util.List<File> parts = new java.util.ArrayList<File>();
            for (File f : all) {
                String n = f.getName();
                if (!f.isFile() || !isAutoLog(n)) continue;
                if (!n.startsWith(FILE_PREFIX + day) || n.equals(std.getName())) continue;
                parts.add(f);
            }
            if (parts.isEmpty()) return;
            java.util.Collections.sort(parts, new java.util.Comparator<File>() {
                @Override public int compare(File a, File b) {
                    return Long.compare(a.lastModified(), b.lastModified());
                }
            });
            StringBuilder sb = new StringBuilder(readAll(std));
            if (sb.length() > 0 && sb.charAt(sb.length() - 1) != '\n') sb.append("\n");
            for (File p : parts) {
                String t = readAll(p);
                if (!t.isEmpty()) {
                    sb.append(t);
                    if (sb.charAt(sb.length() - 1) != '\n') sb.append("\n");
                }
            }
            FileOutputStream fos = null;
            try {
                fos = new FileOutputStream(std, false);
                fos.write(sb.toString().getBytes("UTF-8"));
                fos.flush();
            } finally { close(fos); }
            for (File p : parts) { try { p.delete(); } catch (Throwable ignored) { } }
        } catch (Throwable ignored) { }
    }

    /**
     * 选一个能写的目录，三级退路。
     *
     * 【为什么不能只靠 File 直接写公共 Download】
     *   Android 10+ 分区存储禁止 App 直接 File 写公共目录。用户设备是
     *   Android 15，直接写必然失败 —— 之前那版会静默退到应用私有目录，
     *   用户按说的路径去找根本找不到。
     *   所以公共目录这条走 MediaStore（见 publicDownloadUri），
     *   这里只负责「探出私有退路」。
     *
     *  1) 公共 Download/githup/错误日志/ —— 走 MediaStore，用户最好找
     *  2) 应用外部目录 Android/data/<pkg>/files/错误日志/ —— 分区存储下一定可写
     *  3) 应用内部目录 files/错误日志/ —— 兜底，用户看不到但至少留住证据
     */
    private static File logDir(Context ctx) {
        File cached = resolvedDir;
        if (cached != null) return cached;

        List<File> candidates = new ArrayList<File>();
        try {
            File ext = ctx.getExternalFilesDir(null);
            if (ext != null) candidates.add(new File(ext, "错误日志"));
        } catch (Throwable ignored) { }
        try {
            candidates.add(new File(ctx.getFilesDir(), "错误日志"));
        } catch (Throwable ignored) { }

        for (File d : candidates) {
            try {
                if (!d.exists() && !d.mkdirs()) continue;
                if (!d.isDirectory()) continue;
                // 真写一个探针文件确认 —— canWrite() 在分区存储下会骗人
                File probe = new File(d, ".probe");
                FileOutputStream pout = null;
                try {
                    pout = new FileOutputStream(probe, false);
                    pout.write('x');
                    pout.flush();
                } finally {
                    close(pout);
                }
                probe.delete();
                resolvedDir = d;
                return d;
            } catch (Throwable ignored) { }
        }
        return null;
    }

    /** 当天的日志文件：错误日志-2026-10-01.txt */
    private static File todayFile(File dir) {
        return new File(dir, FILE_PREFIX + todayStr() + ".txt");
    }

    /**
     * 私有目录同样一天只留一份。
     * 把 错误日志-YYYY-MM-DD (1).txt / (2) (1).txt / -2.txt 这类变体
     * 按修改时间顺序并进主文件，然后删掉；每天只做一次。
     */
    private static File consolidatePrivate(File dir) {
        File main = todayFile(dir);
        final String day = todayStr();
        try {
            if (sPrivateDay.equals(day)) return main;
            final String base = FILE_PREFIX + day;
            java.util.List<File> parts = new java.util.ArrayList<File>();
            File[] all = dir.listFiles();
            if (all != null) {
                for (File f : all) {
                    String n = f.getName();
                    if (!f.isFile() || !isAutoLog(n)) continue;
                    if (!n.startsWith(base) || n.equals(base + ".txt")) continue;
                    parts.add(f);
                }
            }
            if (!parts.isEmpty()) {
                java.util.Collections.sort(parts, new java.util.Comparator<File>() {
                    @Override public int compare(File a, File b) {
                        return Long.compare(a.lastModified(), b.lastModified());
                    }
                });
                StringBuilder sb = new StringBuilder(readAll(main));
                if (sb.length() > 0 && sb.charAt(sb.length() - 1) != '\n') sb.append("\n");
                for (File p : parts) {
                    String t = readAll(p);
                    if (!t.isEmpty()) {
                        sb.append(t);
                        if (sb.charAt(sb.length() - 1) != '\n') sb.append("\n");
                    }
                }
                FileOutputStream fos = null;
                try {
                    fos = new FileOutputStream(main, false);
                    fos.write(sb.toString().getBytes("UTF-8"));
                    fos.flush();
                } finally { close(fos); }
                for (File p : parts) { try { p.delete(); } catch (Throwable ignored) { } }
            }
            sPrivateDay = day;
        } catch (Throwable ignored) { }
        return main;
    }

    /**
     * 一天写满上限后，另起一个带序号的文件继续写。
     * 返回「接下来该写哪个文件」—— 调用方必须接收返回值。
     */
    private static File rotateIfNeeded(File f) {
        try {
            if (!f.exists() || f.length() < MAX_BYTES) return f;
            for (int i = 2; i < 100; i++) {
                File alt = new File(f.getParentFile(), FILE_PREFIX + todayStr() + "-" + i + ".txt");
                if (!alt.exists()) {
                    FileOutputStream fos = null;
                    try { fos = new FileOutputStream(alt, true); } finally { close(fos); }
                    return alt;
                }
                if (alt.length() < MAX_BYTES) return alt;
            }
        } catch (Throwable ignored) { }
        return f;
    }

    /** 删掉超过 KEEP_DAYS 天的日志文件（每两天触发一次，见 maybeCleanOld） */
    private static void cleanOld(Context ctx) {
        try {
            File dir = logDir(ctx);
            if (dir == null) return;
            File[] all = dir.listFiles();
            if (all == null) return;
            long cutoff = System.currentTimeMillis() - KEEP_DAYS * 24L * 3600L * 1000L;
            for (File f : all) {
                try {
                    /* AJ22：只删按天日志；私有目录里若也有手动导出的
                       `错误日志导出-*.txt`，一律保留。 */
                    if (f.isFile() && isAutoLog(f.getName())
                            && f.lastModified() < cutoff) f.delete();
                } catch (Throwable ignored) { }
            }
        } catch (Throwable ignored) { }
        /* AJ22：公共 Download/githup/错误日志/ 下自动镜像出来的
           `错误日志-*.txt` 同样每两天清一次；导出副本与下载文件不动。 */
        try { cleanPublicDownloads(ctx, false); } catch (Throwable ignored) { }
    }

    /**
     * 是不是「自动按天日志」。
     *
     * 用户口径（AJ22）：要清的是 `错误日志-2026-11-22.txt`，
     * **不是** `错误日志导出-2026-11-22.txt`。
     * `错误日志导出-` 也以 `错误日志-` 开头，所以必须显式排除「导出」；
     * 用户下载的 APK/zip 等根本不以这个前缀开头，天然不在范围内。
     */
    private static boolean isAutoLog(String n) {
        return n != null && n.startsWith(FILE_PREFIX)
                && n.endsWith(".txt") && !n.contains("导出");
    }

    /**
     * 清理公共 Download 里本 App 写出去的文件。
     *
     * 用户口径（AJ22 澄清）：清 `错误日志-YYYY-MM-DD.txt`，
     * **不清** `错误日志导出-YYYY-MM-DD.txt`，也不清用户下载的文件。
     * 只遍历 RELATIVE_PATH 位于 Download/githup 的条目，再用
     * isAutoLog() 按文件名精确过滤 —— 双重围栏，绝不误删。
     *
     * Android 10+ 走 MediaStore：逐条查 _ID + DATE_ADDED，在 Java 里判
     * 时间再逐条 delete（部分 ROM 对带 LIKE / 时间条件的批量 delete 会拒，
     * 而且只能删自己创建的条目）。
     * Android 9- 走 File 递归，但只删名字匹配的日志文件，目录本身不动。
     *
     * @param all true=「立即清理」全删；false=自动清理，只删超过 KEEP_DAYS 天的
     * @return 实际删掉的条目数
     */
    static int cleanPublicDownloads(Context ctx, boolean all) {
        if (ctx == null) return 0;
        int removed = 0;
        final long cutoffSec =
                (System.currentTimeMillis() - KEEP_DAYS * 24L * 3600L * 1000L) / 1000L;
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                android.content.ContentResolver cr = ctx.getContentResolver();
                if (cr == null) return 0;
                android.net.Uri parent =
                        android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                android.database.Cursor c = null;
                try {
                    c = cr.query(parent,
                            new String[]{
                                    android.provider.MediaStore.MediaColumns._ID,
                                    android.provider.MediaStore.MediaColumns.DISPLAY_NAME,
                                    android.provider.MediaStore.MediaColumns.DATE_ADDED,
                                    android.provider.MediaStore.MediaColumns.RELATIVE_PATH},
                            android.provider.MediaStore.MediaColumns.RELATIVE_PATH + " LIKE ?",
                            new String[]{PUBLIC_ROOT + "%"}, null);
                    if (c == null) return 0;
                    int iId = c.getColumnIndex(android.provider.MediaStore.MediaColumns._ID);
                    int iName = c.getColumnIndex(android.provider.MediaStore.MediaColumns.DISPLAY_NAME);
                    int iAdded = c.getColumnIndex(android.provider.MediaStore.MediaColumns.DATE_ADDED);
                    java.util.List<android.net.Uri> victims =
                            new ArrayList<android.net.Uri>();
                    while (c.moveToNext()) {
                        if (iId < 0) continue;
                        /* AJ22 核心：只看文件名，导出副本 / 下载文件一律跳过 */
                        String nm0 = iName >= 0 ? c.getString(iName) : null;
                        if (!isAutoLog(nm0)) continue;
                        if (!all) {
                            long added = iAdded >= 0 ? c.getLong(iAdded) : 0L;
                            if (added <= 0L) {
                                /* 拿不到时间就看文件名里的日期；仍判断不了就
                                   跳过，绝不误删刚下载 / 刚导出的文件 */
                                String nm = iName >= 0 ? c.getString(iName) : "";
                                java.util.regex.Matcher m = java.util.regex.Pattern
                                        .compile("(20\\d{2})-(\\d{2})-(\\d{2})")
                                        .matcher(nm == null ? "" : nm);
                                if (!m.find()) continue;
                                long t = parseDay(m.group());
                                if (t <= 0L || t >= cutoffSec) continue;
                            } else if (added >= cutoffSec) {
                                continue;   /* 还在最近 2 天内，留着 */
                            }
                        }
                        victims.add(android.content.ContentUris.withAppendedId(
                                parent, c.getLong(iId)));
                    }
                    for (android.net.Uri u : victims) {
                        try { if (cr.delete(u, null, null) > 0) removed++; }
                        catch (Throwable ignored) { }
                    }
                } finally {
                    if (c != null) try { c.close(); } catch (Throwable ignored) { }
                }
            } else {
                File pub = Environment.getExternalStoragePublicDirectory(
                        Environment.DIRECTORY_DOWNLOADS);
                if (pub == null) return 0;
                removed = sweepFileTree(new File(pub, "githup"), all, cutoffSec * 1000L);
            }
        } catch (Throwable ignored) { }
        return removed;
    }

    private static long parseDay(String s) {
        try {
            java.util.Date d = new java.text.SimpleDateFormat(
                    "yyyy-MM-dd", java.util.Locale.US).parse(s);
            return d == null ? 0L : d.getTime() / 1000L;
        } catch (Throwable ignored) { return 0L; }
    }

    /** 递归找（Android 9 及以下）：只删 `错误日志-*.txt`，目录与其它文件不动。 */
    private static int sweepFileTree(File f, boolean all, long cutoffMs) {
        if (f == null || !f.exists()) return 0;
        int n = 0;
        if (f.isDirectory()) {
            File[] ks = f.listFiles();
            if (ks != null) for (File k : ks) n += sweepFileTree(k, all, cutoffMs);
            return n;
        }
        if (!isAutoLog(f.getName())) return 0;
        if (all || f.lastModified() < cutoffMs) {
            try { if (f.delete()) n++; } catch (Throwable ignored) { }
        }
        return n;
    }

    /** 「立即清理」：所有 `错误日志-*.txt` 一次清掉；导出副本与下载文件保留。 */
    static int clearPublicNow(Context ctx) {
        int n = cleanPublicDownloads(ctx, true);
        try { n += sweepFileTree(logDir(ctx), true, 0L); } catch (Throwable ignored) { }
        return n;
    }

    /* ==================================================================
     *  读取
     * ================================================================== */

    /**
     * 把今天的日志整个读出来；没有就返回空串。
     *
     * ⚠️ 只读 App 内部那本，**不读公共目录**。
     *
     * 以前优先读公共目录（当时以为那是"权威副本"）。现在日志平时根本
     * 不落公共目录，那里只可能有用户手动导出的 `错误日志导出-*.txt`，
     * 或者更老版本自动留下的 `错误日志-*.txt` —— 后者是**过去某天**的
     * 自动日志，读它会把陈年旧账混进今天的导出里。
     *
     * 所以这里只读内部小本子：导出的就是"今天记的"，干净。
     */
    static String readToday(Context ctx) {
        try {
            File dir = logDir(ctx);
            if (dir == null) return "";
            StringBuilder sb = new StringBuilder();
            for (File f : todayFiles(dir)) {
                String s = readAll(f);
                if (!s.isEmpty()) {
                    sb.append(s);
                    if (!s.endsWith("\n")) sb.append("\n");
                }
            }
            return sb.toString();
        } catch (Throwable t) {
            return "";
        }
    }

    /** 近 N 天全部日志（不含「导出-」副本），按日期倒序，供一次导出留存 */
    static String readRecent(Context ctx) {
        try {
            File dir = logDir(ctx);
            if (dir == null) return "";
            String today = todayStr();
            java.util.List<File> all = new ArrayList<File>();
            File[] fs = dir.listFiles();
            if (fs != null) {
                for (File f : fs) {
                    String n = f.getName();
                    if (!n.startsWith(FILE_PREFIX) || !n.endsWith(".txt")) continue;
                    if (n.contains("导出")) continue;
                    /* 今天的所有变体都归到「今日记录」，别混进近 2 天历史 */
                    if (n.startsWith(FILE_PREFIX + today)) continue;
                    all.add(f);
                }
            }
            java.util.Collections.sort(all, new java.util.Comparator<File>() {
                @Override public int compare(File a, File b) { return b.getName().compareTo(a.getName()); }
            });
            StringBuilder sb = new StringBuilder();
            int days = 0;
            String lastDay = null;
            for (File f : all) {
                String day = "";
                java.util.regex.Matcher m = java.util.regex.Pattern
                        .compile("\\d{4}-\\d{2}-\\d{2}").matcher(f.getName());
                if (m.find()) day = m.group();
                if (lastDay == null || !lastDay.equals(day)) { days++; lastDay = day; }
                if (days > KEEP_DAYS) break;
                String body = readAll(f);
                if (body.trim().isEmpty()) continue;
                sb.append("\n---- ").append(day).append(" ----\n").append(body);
                if (!body.endsWith("\n")) sb.append("\n");
            }
            return sb.toString();
        } catch (Throwable t) { return ""; }
    }

    /** 今天所有日志文件（含超限续写的 -2、-3…），按序号从早到晚 */
    private static List<File> todayFiles(File dir) {
        List<File> out = new ArrayList<File>();
        try {
            String base = FILE_PREFIX + todayStr();
            File[] all = dir.listFiles();
            if (all != null) {
                for (File f : all) {
                    String n = f.getName();
                    /* 日期前缀命中即可：主文件、(1)/(2) (1)、-2/-3 都算今天 */
                    if (n.startsWith(base) && n.endsWith(".txt")
                            && !n.contains("导出")) out.add(f);
                }
            }
            // 主文件（无序号）在最前，之后按 -2、-3… 排
            java.util.Collections.sort(out, new java.util.Comparator<File>() {
                @Override public int compare(File a, File b) {
                    int c = Integer.compare(seqOf(a), seqOf(b));
                    return c != 0 ? c : Long.compare(a.lastModified(), b.lastModified());
                }
            });
        } catch (Throwable ignored) { }
        return out;
    }

    /** 从 错误日志-2026-10-01-2.txt 里取出序号 2；主文件算 1 */
    private static int seqOf(File f) {
        try {
            String n = f.getName();
            int dot = n.lastIndexOf('.');
            if (dot > 0) n = n.substring(0, dot);
            int dash = n.lastIndexOf('-');
            if (dash > 10) {                       // 避开日期里的横线
                String tail = n.substring(dash + 1);
                if (tail.matches("\\d+")) return Integer.parseInt(tail);
            }
        } catch (Throwable ignored) { }
        return 1;
    }

    private static String readAll(File f) {
        FileInputStream in = null;
        try {
            in = new FileInputStream(f);
            byte[] buf = new byte[8192];
            StringBuilder sb = new StringBuilder();
            int r;
            while ((r = in.read(buf)) > 0) sb.append(new String(buf, 0, r, "UTF-8"));
            return sb.toString();
        } catch (Throwable t) {
            return "";
        } finally {
            close(in);
        }
    }

    /* ==================================================================
     *  导出（用户点按钮后，自己选「分享」还是「保存到本地」）
     * ================================================================== */

    /**
     * 把今天的日志拼成一份带抬头的可读文本。
     * 抬头补上「设备 / 版本 / 日期」—— 流水账只记「出了什么事」，
     * 发给别人时对方还需要知道「这是什么设备、什么版本」。
     */
    private static String buildExportText(Context ctx) {
        String today = readToday(ctx);
        StringBuilder sb = new StringBuilder();
        sb.append("githup 错误日志\n");
        sb.append("================\n");
        sb.append("这是今天（").append(todayStr()).append("）记下来的问题。\n");
        sb.append("只记今天，明天自动从头开始；平时只存在 App 内部，不污染下载目录。\n");
        sb.append("同一天只保留一份：系统加的 (1)/(2) (1) 等重名副本会自动合并进当天文件。\n");
        sb.append("采集范围：全部 Java / 全部前端脚本 / 网络 / 下载 / 系统 / 算法 / 引擎 / 安全 / 手机自检。\n");
        sb.append("自动记录：所有捕获到的异常、失败的操作、算法决策、设备自检异常；\n");
        sb.append("          包括手机自身的问题（如下载组件被冻结、无网络、空间不足）。\n");
        sb.append("保存方式：关于 githup → 下载错误日志 → 保存到本地 / 分享。\n");
        sb.append("下载过程：默认关，但一开始下载就会自动临时开启，结束后 5 分钟自动还原；\n");
        sb.append("          下载中的失败会即时落到 Download/githup/错误日志/，不用先去开开关。\n");
        sb.append("保留策略：每两天自动清理一次，只留最近 2 天；只清 `错误日志-YYYY-MM-DD.txt`\n");
        sb.append("          （App 私有按天日志 + Download 里下载中自动镜像的同名日志）。\n");
        sb.append("          手动保存的 `错误日志导出-*.txt`、分享副本、用户下载的文件都不会被清理。\n\n");
        sb.append("设备：").append(Build.MANUFACTURER).append(" ").append(Build.MODEL)
                .append("，Android ").append(Build.VERSION.RELEASE).append("\n");
        sb.append("版本：").append(versionOf(ctx)).append("\n");
        sb.append("------------------------\n\n");
        sb.append("【设备自检】（每次启动都会做，手机侧问题写在这里）\n");
        try { sb.append(Diag.envText(ctx)); } catch (Throwable ignored) { sb.append("  自检失败\n"); }
        sb.append("\n------------------------\n");
        sb.append("【今日记录】\n\n");

        if (today.trim().isEmpty()) {
            sb.append("本时段没有捕获到异常或失败操作。\n");
            sb.append("若你确实遇到了问题：请先复现一次，再回到这里导出，\n");
            sb.append("新记录会自动追加到今天这份日志里。\n");
        } else {
            sb.append(today);
            if (!today.endsWith("\n")) sb.append("\n");
        }
        String recent = readRecent(ctx);
        if (!recent.trim().isEmpty()) {
            sb.append("\n------------------------\n");
            sb.append("【近 2 天历史】（只留最近 2 天，过期自动删；要长期留存请点「保存到本地」）\n");
            sb.append(recent);
        }
        return sb.toString();
    }

    /**
     * 「保存到本地」：把日志写成文件放进 Download/githup/错误日志/。
     * 写不进公共目录就退应用私有目录（至少把这份导出留住）。
     *
     * @return 成功落盘返回 true
     */
    static boolean save(Context ctx) {
        if (ctx == null) return false;
        try {
            String content = buildExportText(ctx);
            if (writeExportToPublic(ctx, content)) return true;

            File dir = logDir(ctx);
            if (dir == null) return false;
            if (!dir.exists() && !dir.mkdirs()) return false;
            File out = new File(dir, "错误日志导出-" + todayStr() + ".txt");
            FileOutputStream fos = null;
            try {
                fos = new FileOutputStream(out, false);
                fos.write(content.getBytes("UTF-8"));
                fos.flush();
            } finally {
                close(fos);
            }
            cleanExports(dir);
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    /**
     * 「分享」：准备一份可交给外部应用的副本，返回它的 content Uri。
     *
     * 为什么不直接把公共目录那份分享出去 ——
     *   Android 7 起 file:// 不能直接交给外部应用（FileUriExposedException），
     *   分享必须走 LogProvider（FileProvider），而它只暴露私有 exports/ 目录；
     *   另外 content uri 里带中文文件名，个别接收方处理不了，所以副本用纯
     *   ASCII 名 githup-errorlog-<日期>.txt。
     *
     * @return 分享用 Uri；写不出来返回 null。
     */
    static android.net.Uri share(Context ctx) {
        if (ctx == null) return null;
        try {
            return writeShareCopy(ctx, buildExportText(ctx));
        } catch (Throwable t) {
            return null;
        }
    }

    /**
     * 兼容旧调用：先保存、再返回分享 Uri（供「既存又分享」的场景）。
     */
    static android.net.Uri export(Context ctx) {
        if (ctx == null) return null;
        try {
            save(ctx);
            return share(ctx);
        } catch (Throwable t) {
            return null;
        }
    }

    /**
     * 把导出内容写进私有 exports/ 目录，返回 LogProvider 的分享 Uri。
     * 文件名用纯 ASCII：content uri 的 path 段里出现中文（未编码），
     * 微信、邮件这类接收方有的会直接拒收。
     */
    private static android.net.Uri writeShareCopy(Context ctx, String content) {
        FileOutputStream fos = null;
        try {
            File dir = new File(ctx.getFilesDir(), "exports");
            if (!dir.exists() && !dir.mkdirs()) return null;
            String name = "githup-errorlog-" + todayStr() + ".txt";
            File f = new File(dir, name);
            fos = new FileOutputStream(f, false);
            fos.write(content.getBytes("UTF-8"));
            fos.flush();
            return LogProvider.uriFor(
                    ctx.getPackageName() + LogProvider.AUTHORITY_SUFFIX, name);
        } catch (Throwable t) {
            return null;
        } finally {
            close(fos);
        }
    }

    /** 把导出文件写进公共目录（MediaStore） */
    private static boolean writeExportToPublic(Context ctx, String content) {
        try {
            if (Build.VERSION.SDK_INT < 29) {
                File pub = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if (pub == null) return false;
                File dir = new File(pub, PUBLIC_SUBDIR);
                if (!dir.exists() && !dir.mkdirs()) return false;
                File f = new File(dir, "错误日志导出-" + todayStr() + ".txt");
                String day = todayStr();
                File[] olds = dir.listFiles();
                if (olds != null) {
                    for (File o : olds) {
                        String n = o.getName();
                        if (n.startsWith("错误日志导出-" + day) && n.endsWith(".txt")
                                && !n.equals(f.getName())) {
                            try { o.delete(); } catch (Throwable ignored) { }
                        }
                    }
                }
                FileOutputStream fos = null;
                try {
                    fos = new FileOutputStream(f, false);
                    fos.write(content.getBytes("UTF-8"));
                    fos.flush();
                } finally {
                    close(fos);
                }
                return true;
            }

            android.content.ContentResolver cr = ctx.getContentResolver();
            if (cr == null) return false;
            android.net.Uri parent = android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI;
            String name = "错误日志导出-" + todayStr() + ".txt";

            /* 先删掉今天所有同名导出（重复点按钮时覆盖，而不是越攒越多）。
             * 系统会给重名文件加 (1)/(2) (1)，精确匹配删不掉，按日期前缀删。 */
            try {
                cr.delete(parent,
                        android.provider.MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?",
                        new String[]{"错误日志导出-" + todayStr() + "%"});
            } catch (Throwable ignored) { }

            android.content.ContentValues cv = new android.content.ContentValues();
            cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
            cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "text/plain");
            cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, PUBLIC_RELATIVE);
            cv.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1);

            android.net.Uri item = cr.insert(parent, cv);
            if (item == null) return false;

            java.io.OutputStream os = null;
            try {
                os = cr.openOutputStream(item, "wt");
                if (os == null) return false;
                os.write(content.getBytes("UTF-8"));
                os.flush();
            } finally {
                close(os);
            }

            android.content.ContentValues done = new android.content.ContentValues();
            done.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0);
            try { cr.update(item, done, null, null); } catch (Throwable ignored) { }
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    /** 手动导出副本只留最近 3 份（**不参与每两天自动清理**，用户要留存） */
    private static void cleanExports(File dir) {
        try {
            if (dir == null) return;
            File[] all = dir.listFiles();
            if (all == null) return;
            List<File> exps = new ArrayList<File>();
            for (File f : all) {
                if (f.isFile() && f.getName().startsWith("错误日志导出-")) exps.add(f);
            }
            if (exps.size() <= 3) return;
            java.util.Collections.sort(exps, new java.util.Comparator<File>() {
                @Override public int compare(File a, File b) {
                    return Long.compare(b.lastModified(), a.lastModified());
                }
            });
            for (int i = 3; i < exps.size(); i++) {
                try { exps.get(i).delete(); } catch (Throwable ignored) { }
            }
        } catch (Throwable ignored) { }
    }

    /* ==================================================================
     *  小工具
     * ================================================================== */

    private static String versionOf(Context ctx) {
        try {
            android.content.pm.PackageInfo pi =
                    ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            return pi.versionName + " (" + pi.versionCode + ")";
        } catch (Throwable t) {
            return "?";
        }
    }

    private static String todayStr() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private static String stamp() {
        return "[" + new SimpleDateFormat("HH:mm:ss", Locale.US).format(new Date()) + "]";
    }

    private static String nz(String s, String def) {
        return (s == null || s.isEmpty()) ? def : s;
    }

    private static boolean isBlank(String s) {
        return s == null || s.trim().isEmpty();
    }

    private static void close(java.io.Closeable c) {
        if (c == null) return;
        try { c.close(); } catch (Throwable ignored) { }
    }
}
