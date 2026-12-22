package id.selatugas.app;

import java.util.Locale;

final class WebAssetResolver {
    static final class ResolvedAsset {
        final String assetPath;
        final String mimeType;
        final String encoding;

        ResolvedAsset(String assetPath, String mimeType, String encoding) {
            this.assetPath = assetPath;
            this.mimeType = mimeType;
            this.encoding = encoding;
        }
    }

    private WebAssetResolver() {}

    /**
     * Memetakan path URL pada virtual host HTTPS (`https://appassets.androidplatform.net/...`)
     * ke path aset lokal di dalam folder `assets/web/` dengan validasi keamanan ketat.
     */
    static ResolvedAsset resolveV2(String rawPath) {
        if (rawPath == null) return null;
        if (rawPath.indexOf('\\') >= 0 || rawPath.indexOf('\0') >= 0) return null;

        String trimmed = rawPath;
        int queryIdx = trimmed.indexOf('?');
        if (queryIdx >= 0) trimmed = trimmed.substring(0, queryIdx);
        int hashIdx = trimmed.indexOf('#');
        if (hashIdx >= 0) trimmed = trimmed.substring(0, hashIdx);

        while (trimmed.startsWith("/")) {
            trimmed = trimmed.substring(1);
        }

        if (trimmed.isEmpty()) {
            trimmed = "index.html";
        } else if (trimmed.endsWith("/")) {
            trimmed = trimmed + "index.html";
        }

        String[] segments = trimmed.split("/");
        for (String segment : segments) {
            if (segment.isEmpty() || ".".equals(segment) || "..".equals(segment)) {
                return null;
            }
            if (segment.contains("%2e") || segment.contains("%2E")) {
                return null;
            }
        }

        String mimeType = mimeTypeFor(trimmed);
        String encoding = isTextMime(mimeType) ? "UTF-8" : null;
        return new ResolvedAsset("web/" + trimmed, mimeType, encoding);
    }

    static String mimeTypeFor(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "text/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".webmanifest")) return "application/manifest+json";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".wasm")) return "application/wasm";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".wav")) return "audio/wav";
        return "application/octet-stream";
    }

    private static boolean isTextMime(String mimeType) {
        return mimeType.startsWith("text/")
            || "image/svg+xml".equals(mimeType)
            || "application/json".equals(mimeType)
            || "application/manifest+json".equals(mimeType);
    }
}
