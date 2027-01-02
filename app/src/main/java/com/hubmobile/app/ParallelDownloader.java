package com.hubmobile.app;


import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 多线程分片下载引擎 —— 对齐 GitApps(lhjyxy/GitApps) 的 downloader.dart 算法。
 *
 * ═══ 它是什么 ═══
 *
 * 基于 HttpURLConnection 的自研引擎：Range 探针 + 分片并行 + 断点续传 +
 * 失败退避重试 + 多地址（镜像→直连/换镜像）回退 + 取消令牌。零新依赖。
 *
 * 与 GitApps 一致的口径：
 *   · bytes=0-0 探针，206 且 Content-Range 合法才算支持分片；只读响应头
 *     立即断连，绝不 drain 全量文件；
 *   · 分片阈值 4MB，默认 4 段（clamp 1~8）；
 *   · 每段 Range: bytes=start-end，200 = Range 被忽略 → 整段重下，不拼接；
 *     206 还要严格比对 Content-Range 的 start/end/total；
 *   · 续传身份绑定具体 URL：换线路时旧分片作废重下，绝不跨源拼接；
 *   · 单段 4 次退避重试、正文停滞 30s 判假死、取消令牌立即断开所有连接；
 *   · 镜像 HTML 错误页不当成功（APK 校验 zip 头 PK）。
 *
 * ═══ 安全口径（定版，别改）═══
 *
 * 本类**没有任何 token / headers 参数**，也不认识 Authorization 这个词。
 * 它只发 Range、User-Agent、Accept-Encoding 三种请求头。
 * 也就是说：账号令牌在结构上就不可能经由这条引擎流向第三方镜像 ——
 * 跟 GitApps 的「后端匿名只读、Token 只直连 api.github.com」是同一条红线。
 * 需要带令牌的私有附件由调用方跳过本引擎，走原有 DownloadManager 通道。
 */
final class ParallelDownloader {

    private ParallelDownloader() { }

    static final int DEFAULT_CONNECTIONS = 4;
    static final long SEGMENT_THRESHOLD = 4L * 1024L * 1024L;
    private static final int MAX_ATTEMPTS = 4;          // 首试 + 3 次退避
    private static final int IDLE_TIMEOUT_MS = 30_000;  // 正文停滞超时
    private static final int CONNECT_TIMEOUT_MS = 15_000;
    private static final int BUF_SIZE = 64 * 1024;
    private static final String UA = "githup-android";

    private static final Pattern CONTENT_RANGE = Pattern.compile(
            "^bytes\\s+(\\d+)-(\\d+)/(\\d+|\\*)$", Pattern.CASE_INSENSITIVE);

    /** 取消令牌：一调用就断开所有在途连接并中止重试/切线路。 */
    static final class CancelToken {
        private volatile boolean cancelled;
        private final List<HttpURLConnection> active =
                new CopyOnWriteArrayList<>();

        boolean isCancelled() { return cancelled; }

        void cancel() {
            cancelled = true;
            for (HttpURLConnection c : active) {
                try { c.disconnect(); } catch (Throwable ignored) { }
            }
            active.clear();
        }

        void track(HttpURLConnection c) { active.add(c); }

        void untrack(HttpURLConnection c) { active.remove(c); }
    }

    interface Listener {
        void onProgress(long done, long total, long bps, String status);
        void onDone(File file, long bytes);
        void onFail(String reason);
    }

    /** 探针结果：总长、是否支持 Range、身份标识。 */
    private static final class Probe {
        long total;
        boolean rangeSupported;
        String etag;
        String lastModified;
    }

    private static final class Segment {
        final long start;
        final long end;
        Segment(long start, long end) { this.start = start; this.end = end; }
    }

    /** Range 被忽略（返回 200）：整段重下，绝不把整文件正文拼进分片。 */
    private static final class RangeIgnored extends Exception {
        RangeIgnored() { super("range ignored"); }
    }

    /**
     * 依次尝试 urls（镜像 → 其他镜像 → 直连）。
     * 换线路时旧分片一律作废，绝不跨源拼接。
     */
    static void download(final List<String> urls, final File dest,
                         final int connections, final Listener listener,
                         final CancelToken cancel) {
        Thread t = new Thread(() -> {
            Object lastError = null;
            try {
                File dir = dest.getParentFile();
                if (dir != null && !dir.exists()) dir.mkdirs();
                for (int i = 0; i < urls.size(); i++) {
                    if (cancel.isCancelled()) { listener.onFail("已取消"); return; }
                    String url = urls.get(i);
                    if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) {
                        lastError = "下载地址不合法，已跳过该线路";
                        continue;
                    }
                    try {
                        File file = downloadFrom(url, dest, connections, listener, cancel,
                                i == 0 ? "多线程下载中" : "已切换线路重试");
                        listener.onDone(file, file.length());
                        return;
                    } catch (InterruptedException ie) {
                        listener.onFail("已取消"); return;
                    } catch (Throwable e) {
                        if (cancel.isCancelled()) { listener.onFail("已取消"); return; }
                        lastError = e;
                        discardParts(dest);
                        if (i + 1 < urls.size()) {
                            listener.onProgress(0, 0, 0, "线路失败，切换下一条…");
                        }
                    }
                }
                listener.onFail(humanize(lastError));
            } catch (Throwable e) {
                listener.onFail(humanize(e));
            }
        }, "parallel-dl");
        t.setDaemon(true);
        t.start();
    }

    private static File downloadFrom(String url, File dest, int connections,
                                     Listener listener, CancelToken cancel,
                                     String status) throws Exception {
        Probe probe = probe(url, cancel);
        if (probe.total <= 0) throw new IllegalStateException("拿不到文件长度，无法分片");

        int n = connections;
        if (!probe.rangeSupported || probe.total < SEGMENT_THRESHOLD) n = 1;
        if (n < 1) n = 1;
        if (n > 8) n = 8;

        List<Segment> segments = split(probe.total, n);
        List<File> parts = new ArrayList<>();
        for (int i = 0; i < segments.size(); i++) {
            parts.add(new File(dest.getParentFile(), dest.getName() + ".p" + i));
        }

        final AtomicLong received = new AtomicLong(0);
        final AtomicBoolean siblingFailed = new AtomicBoolean(false);
        final long startedAt = System.currentTimeMillis();
        ExecutorService pool = Executors.newFixedThreadPool(segments.size());
        CountDownLatch latch = new CountDownLatch(segments.size());
        final Object[] firstError = new Object[1];

        for (int i = 0; i < segments.size(); i++) {
            final int idx = i;
            pool.execute(() -> {
                try {
                    fetchSegment(url, segments.get(idx), probe.total, parts.get(idx),
                            received, listener, cancel, siblingFailed, startedAt, status);
                } catch (Throwable e) {
                    siblingFailed.set(true);
                    synchronized (firstError) { if (firstError[0] == null) firstError[0] = e; }
                } finally {
                    latch.countDown();
                }
            });
        }
        try { latch.await(); } finally { pool.shutdownNow(); }
        if (cancel.isCancelled()) throw new InterruptedException();
        synchronized (firstError) {
            if (firstError[0] != null) throw asException(firstError[0]);
        }

        /* 合并：按分片顺序写进目标文件，写完即删分片。 */
        if (dest.exists()) { try { dest.delete(); } catch (Throwable ignored) { } }
        try (FileOutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[BUF_SIZE];
            for (File part : parts) {
                try (FileInputStream in = new FileInputStream(part)) {
                    int r;
                    while ((r = in.read(buf)) > 0) out.write(buf, 0, r);
                }
            }
        }
        for (File part : parts) { try { part.delete(); } catch (Throwable ignored) { } }

        if (dest.length() != probe.total) {
            throw new IllegalStateException("分片合并后长度不对（" + dest.length() + "/" + probe.total + "）");
        }
        /* 镜像 HTML 错误页不当成功：APK 必须是 zip（PK 头）。 */
        if (dest.getName().toLowerCase().endsWith(".apk") && !hasZipHeader(dest)) {
            throw new IllegalStateException("拿到的不是 APK（镜像错误页），换线路重试");
        }
        return dest;
    }

    /** Range 探针：bytes=0-0，206 且 Content-Range 合法才算支持分片。 */
    private static Probe probe(String url, CancelToken cancel) throws Exception {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(true);
            c.setConnectTimeout(CONNECT_TIMEOUT_MS);
            c.setReadTimeout(IDLE_TIMEOUT_MS);
            c.setRequestProperty("User-Agent", UA);
            c.setRequestProperty("Accept-Encoding", "identity");
            c.setRequestProperty("Range", "bytes=0-0");
            cancel.track(c);
            int code = c.getResponseCode();
            Probe p = new Probe();
            p.etag = c.getHeaderField("ETag");
            p.lastModified = c.getHeaderField("Last-Modified");
            if (code == HttpURLConnection.HTTP_PARTIAL) {
                long[] cr = parseContentRange(c.getHeaderField("Content-Range"));
                if (cr != null && cr[0] == 0 && cr[2] > 0) {
                    p.total = cr[2];
                    p.rangeSupported = true;
                }
            } else if (code == HttpURLConnection.HTTP_OK) {
                long len = contentLength(c);
                if (len > 0) p.total = len;
            }
            if (code >= 400) {
                throw new IllegalStateException(code == 404
                        ? "下载地址不存在（HTTP 404），可能版本已更新"
                        : "下载服务器返回 HTTP " + code + "，可换镜像重试");
            }
            return p;
        } finally {
            if (c != null) { cancel.untrack(c); c.disconnect(); }
        }
    }

    private static void fetchSegment(String url, Segment seg, long total, File part,
                                     AtomicLong received, Listener listener,
                                     CancelToken cancel, AtomicBoolean siblingFailed,
                                     long startedAt, String status) throws Exception {
        long want = seg.end - seg.start + 1;
        Object last = null;
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            if (cancel.isCancelled() || siblingFailed.get()) throw new InterruptedException();
            try {
                long have = part.exists() ? part.length() : 0;
                if (have > want) { part.delete(); have = 0; }
                if (have == want) return;                 // 续传：这段已下好
                fetchRange(url, seg, total, part, have, received, listener,
                        cancel, startedAt, status);
                if (part.length() == want) return;
                throw new IllegalStateException("segment incomplete");
            } catch (RangeIgnored e) {
                /* 服务器忽略 Range：整段作废重下，绝不拼接整文件正文 */
                try { part.delete(); } catch (Throwable ignored) { }
                throw e;
            } catch (InterruptedException e) {
                throw e;
            } catch (Throwable e) {
                if (siblingFailed.get()) throw new InterruptedException();
                /* 超长正文已污染分片：删掉再重试，绝不把脏字节留到下一轮 */
                if (String.valueOf(e.getMessage()).contains("overlong")) {
                    try { part.delete(); } catch (Throwable ignored) { }
                }
                last = e;
                if (attempt < MAX_ATTEMPTS) {
                    long ms = 400L * attempt;
                    long end = System.currentTimeMillis() + ms;
                    while (System.currentTimeMillis() < end) {
                        if (cancel.isCancelled()) throw new InterruptedException();
                        long wait = Math.min(200L, end - System.currentTimeMillis());
                        if (wait > 0) Thread.sleep(wait);
                    }
                }
            }
        }
        throw last instanceof Exception ? (Exception) last : new IllegalStateException("segment failed");
    }

    private static void fetchRange(String url, Segment seg, long total, File part,
                                   long have, AtomicLong received, Listener listener,
                                   CancelToken cancel, long startedAt,
                                   String status) throws Exception {
        long from = seg.start + have;
        HttpURLConnection c = null;
        InputStream in = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(true);
            c.setConnectTimeout(CONNECT_TIMEOUT_MS);
            c.setReadTimeout(IDLE_TIMEOUT_MS);
            c.setRequestProperty("User-Agent", UA);
            c.setRequestProperty("Accept-Encoding", "identity");
            c.setRequestProperty("Range", "bytes=" + from + "-" + seg.end);
            cancel.track(c);
            int code = c.getResponseCode();
            if (code == HttpURLConnection.HTTP_OK) throw new RangeIgnored();
            if (code != HttpURLConnection.HTTP_PARTIAL) {
                throw new IllegalStateException("range not honored: " + code);
            }
            long[] cr = parseContentRange(c.getHeaderField("Content-Range"));
            if (cr == null || cr[0] != from || cr[1] != seg.end || (cr[2] > 0 && cr[2] != total)) {
                throw new IllegalStateException("content-range mismatch");
            }
            in = c.getInputStream();
            try (FileOutputStream out = new FileOutputStream(part, true)) {
                byte[] buf = new byte[BUF_SIZE];
                int r;
                long written = have;
                while ((r = in.read(buf)) > 0) {
                    if (cancel.isCancelled()) throw new InterruptedException();
                    if (written + r > seg.end - seg.start + 1) {
                        /* 超长正文：分片已污染，删掉重试，绝不永久卡死/拼接。 */
                        throw new IllegalStateException("segment overlong");
                    }
                    out.write(buf, 0, r);
                    written += r;
                    long done = received.addAndGet(r);
                    long elapsed = Math.max(1L, System.currentTimeMillis() - startedAt);
                    listener.onProgress(done, total, done * 1000L / elapsed, status);
                }
            }
        } finally {
            if (in != null) { try { in.close(); } catch (Throwable ignored) { } }
            if (c != null) { cancel.untrack(c); c.disconnect(); }
        }
    }

    private static List<Segment> split(long total, int n) {
        List<Segment> out = new ArrayList<>();
        long size = (total + n - 1) / n;
        long start = 0;
        while (start < total) {
            long end = Math.min(total - 1, start + size - 1);
            out.add(new Segment(start, end));
            start = end + 1;
        }
        return out;
    }

    /** 返回 {start, end, total}；total 为 * 时记 0。 */
    private static long[] parseContentRange(String header) {
        if (header == null) return null;
        Matcher m = CONTENT_RANGE.matcher(header.trim());
        if (!m.matches()) return null;
        try {
            long s = Long.parseLong(m.group(1));
            long e = Long.parseLong(m.group(2));
            long t = "*".equals(m.group(3)) ? 0L : Long.parseLong(m.group(3));
            if (e < s) return null;
            return new long[]{s, e, t};
        } catch (NumberFormatException e) { return null; }
    }

    private static long contentLength(HttpURLConnection c) {
        try { return Long.parseLong(c.getHeaderField("Content-Length")); }
        catch (Throwable ignored) { return c.getContentLengthLong(); }
    }

    private static void discardParts(File dest) {
        try { dest.delete(); } catch (Throwable ignored) { }
        File dir = dest.getParentFile();
        if (dir == null) return;
        File[] fs = dir.listFiles();
        if (fs == null) return;
        String prefix = dest.getName() + ".p";
        for (File f : fs) {
            if (f.getName().startsWith(prefix)) { try { f.delete(); } catch (Throwable ignored) { } }
        }
    }

    private static boolean hasZipHeader(File f) {
        try (FileInputStream in = new FileInputStream(f)) {
            return in.read() == 'P' && in.read() == 'K';
        } catch (Throwable e) { return false; }
    }

    private static Exception asException(Object o) {
        return o instanceof Exception ? (Exception) o : new IllegalStateException(String.valueOf(o));
    }

    private static String humanize(Object e) {
        if (e == null) return "下载失败";
        String s = e instanceof Throwable
                ? ((Throwable) e).getMessage() : String.valueOf(e);
        if (s == null || s.isEmpty()) return "下载失败";
        if (s.contains("range ignored")) return "服务器不支持分片，已换线路重试";
        if (s.contains("timed out") || s.contains("Timeout")) return "网络超时，已换线路重试";
        return s;
    }
}
