package id.selatugas.app;

import android.annotation.SuppressLint;
import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    private static final int FILE_PICKER = 10;
    private static final int DICTATION = 11;
    private static final int MEDIA_PERMISSIONS = 12;
    private static final int NOTIFICATIONS = 13;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private WebView webView;
    private MobileApi api;
    private SharedPayloadStore sharedPayloadStore;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest webMediaPermission;
    private String[] webMediaResources;
    private String speechRequest;
    private Runnable notificationGranted;
    private String notificationRequest;

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        api = new MobileApi(this);
        sharedPayloadStore = new SharedPayloadStore(this);
        webView = new WebView(this);
        webView.setBackgroundColor(0xfffaf9f4);
        WebSettings settings = webView.getSettings();
        // Only packaged local HTML can navigate inside this WebView.
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        webView.addJavascriptInterface(new Bridge(), "SelaAndroid");
        webView.addJavascriptInterface(new BridgeV2(), "SelaAndroidV2");
        webView.setWebViewClient(new LocalContent());
        webView.setWebChromeClient(new BrowserChrome());
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            webView.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
        setContentView(webView);
        handleShareIntent(getIntent());
        loadV2BundleOrFallback();
    }

    private void loadV2BundleOrFallback() {
        try (InputStream ignored = getAssets().open("web/index.html")) {
            // Muat via virtual host HTTPS agar ES module (<script type="module" crossorigin>),
            // CSS, IndexedDB, localStorage, dan izin mikrofon berjalan tanpa blokir CORS file://.
            webView.loadUrl(ORIGIN + "/");
        } catch (IOException missingBundle) {
            String html = "<!doctype html><html lang=\"id\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Sela Tugas</title>" +
                "<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f7f7f2;color:#173c36;font:16px system-ui,sans-serif}main{max-width:30rem;padding:2rem}h1{font-size:1.6rem}p{line-height:1.6}</style>" +
                "<main><h1>Sela Tugas</h1><p>Bundle Android v2 belum tersedia pada build ini. Buka aplikasi lagi setelah paket web v2 disertakan.</p></main></html>";
            webView.loadDataWithBaseURL("https://" + HOST + "/", html, "text/html", "UTF-8", null);
        }
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        try {
            SharePayloadV2 payload = ShareIntakeHelper.fromIntent(this, intent);
            if (payload != null) sharedPayloadStore.save(payload.toJson().toString());
        } catch (ShareIntakeHelper.PhotoTooLargeException tooLarge) {
            android.widget.Toast.makeText(this, "Foto yang dibagikan maksimal 6 MiB.", android.widget.Toast.LENGTH_LONG).show();
            try {
                String text = ShareIntakeHelper.textFromIntent(intent);
                if (!text.isEmpty()) sharedPayloadStore.save(SharePayloadV2.textOnly(text).toJson().toString());
            } catch (Exception error) { android.util.Log.e("SelaTugas", "Teks berbagi tidak dapat disimpan", error); }
        } catch (Exception error) {
            android.util.Log.e("SelaTugas", "Konten berbagi tidak dapat dibaca", error);
            android.widget.Toast.makeText(this, "Konten yang dibagikan belum dapat dibaca.", android.widget.Toast.LENGTH_LONG).show();
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    @Override protected void onResume() {
        super.onResume();
        worker.execute(() -> {
            try { ReminderScheduler.schedule(this); }
            catch (Exception error) { android.util.Log.e("SelaTugas", "Scheduling failed", error); }
            AlarmBridgeV2.reschedule(this);
            AndroidAnalytics.flush(this);
        });
    }

    private void reply(String id, Object value, String error) {
        try {
            JSONObject result = new JSONObject().put("ok", error == null);
            if (error == null) result.put("data", value);
            else result.put("error", error);
            String script = "window.SelaNativeReceive && window.SelaNativeReceive(" + JSONObject.quote(id) + "," + result + ");";
            runOnUiThread(() -> { if (!isFinishing() && !isDestroyed()) webView.evaluateJavascript(script, null); });
        } catch (Exception exception) { android.util.Log.e("SelaTugas", "Reply failed", exception); }
    }

    public final class Bridge {
        @JavascriptInterface public void request(String id, String path, String method, String body) {
            if (id == null || id.length() > 80) return;
            if (body == null || body.length() > 34 * 1024 * 1024) { reply(id, null, "Data terlalu besar."); return; }
            worker.execute(() -> {
                try {
                    JSONObject input = new JSONObject(body);
                    if (path.equals("dictate") && method.equals("POST")) {
                        runOnUiThread(() -> startDictation(id));
                        return;
                    }
                    Runnable execute = () -> worker.execute(() -> {
                        try { reply(id, api.call(path, method, input), null); }
                        catch (Exception error) { reply(id, null, message(error)); }
                    });
                    boolean needsNotifications = (path.equals("settings") && method.equals("PATCH") && input.optBoolean("enabled"))
                        || path.equals("alarms/preview");
                    if (needsNotifications && !ReminderScheduler.notificationsAvailable(MainActivity.this))
                        runOnUiThread(() -> requestNotifications(id, execute));
                    else execute.run();
                } catch (Exception error) { reply(id, null, message(error)); }
            });
        }
    }

    public final class BridgeV2 {
        @JavascriptInterface public void syncAlarms(String alarmsJson) {
            worker.execute(() -> {
                try { AlarmBridgeV2.syncAlarms(MainActivity.this, alarmsJson); }
                catch (Exception error) { android.util.Log.e("SelaTugas", "Jadwal alarm v2 tidak valid", error); }
            });
        }

        @JavascriptInterface public void previewTone(String tone) {
            runOnUiThread(() -> {
                try { AlarmBridgeV2.previewTone(MainActivity.this, tone); }
                catch (Exception error) { android.util.Log.e("SelaTugas", "Nada alarm v2 tidak dapat diputar", error); }
            });
        }

        @JavascriptInterface public String drainPendingActions() {
            try { return AlarmBridgeV2.drainPendingActions(MainActivity.this); }
            catch (Exception error) {
                android.util.Log.e("SelaTugas", "Aksi notifikasi v2 tidak dapat dibaca", error);
                return "[]";
            }
        }

        @JavascriptInterface public String consumeSharedPayload() {
            try { return sharedPayloadStore.consume(); }
            catch (Exception error) {
                android.util.Log.e("SelaTugas", "Konten berbagi tidak dapat dikonsumsi", error);
                return null;
            }
        }

        @JavascriptInterface public void updateWidgetSummary(String summaryJson) {
            worker.execute(() -> {
                try { AlarmBridgeV2.updateWidgetSummary(MainActivity.this, summaryJson); }
                catch (Exception error) { android.util.Log.e("SelaTugas", "Ringkasan widget tidak valid", error); }
            });
        }
    }

    private String message(Exception error) {
        if (error instanceof IllegalArgumentException || error instanceof org.json.JSONException) return error.getMessage();
        android.util.Log.e("SelaTugas", "App operation failed", error);
        return "Operasi belum berhasil. Coba lagi.";
    }

    private void requestNotifications(String id, Runnable action) {
        if (notificationRequest != null) { reply(id, null, "Selesaikan permintaan izin yang terbuka."); return; }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            notificationRequest = id;
            notificationGranted = action;
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATIONS);
        } else reply(id, null, "Aktifkan notifikasi Sela Tugas melalui pengaturan aplikasi Android, lalu coba lagi.");
    }

    private void startDictation(String id) {
        if (speechRequest != null) { reply(id, null, "Dikte sedang berlangsung."); return; }
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "id-ID")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Ucapkan catatan tugas");
        speechRequest = id;
        try { startActivityForResult(intent, DICTATION); }
        catch (ActivityNotFoundException error) {
            speechRequest = null;
            reply(id, null, "Layanan pengenalan suara belum tersedia di HP ini. Catatan tetap bisa diketik.");
        }
    }

    private final class LocalContent extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (url == null || !"https".equals(url.getScheme()) || !HOST.equals(url.getHost())) return null;
            String path = url.getPath();
            try {
                if (path != null && path.matches("/api/files/[a-f0-9-]+")) {
                    TaskStore.FileData file = TaskStore.get(MainActivity.this).file(path.substring("/api/files/".length()));
                    if (file == null) return missing();
                    return new WebResourceResponse(file.type, null, 200, "OK",
                        Collections.singletonMap("Content-Length", String.valueOf(file.bytes.length)), new ByteArrayInputStream(file.bytes));
                }
                WebAssetResolver.ResolvedAsset asset = WebAssetResolver.resolveV2(path == null ? "/" : path);
                if (asset == null) return missing();
                InputStream stream = getAssets().open(asset.assetPath);
                Map<String, String> headers = new HashMap<>();
                headers.put("Access-Control-Allow-Origin", ORIGIN);
                headers.put("Cache-Control", "no-cache");
                return new WebResourceResponse(asset.mimeType, asset.encoding, 200, "OK", headers, stream);
            } catch (Exception error) { return missing(); }
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if ("file".equals(url.getScheme()) && url.getPath() != null && url.getPath().startsWith("/android_asset/web/")) return false;
            if ("https".equals(url.getScheme()) && HOST.equals(url.getHost())) return false;
            if ("https".equals(url.getScheme()) || "http".equals(url.getScheme())) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, url)); }
                catch (ActivityNotFoundException ignored) {}
            }
            return true;
        }
    }

    private WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            Collections.emptyMap(), new ByteArrayInputStream("Tidak ditemukan".getBytes(StandardCharsets.UTF_8)));
    }

    private final class BrowserChrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams parameters) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            Intent picker = parameters.createIntent();
            picker.addCategory(Intent.CATEGORY_OPENABLE);
            try { startActivityForResult(picker, FILE_PICKER); }
            catch (ActivityNotFoundException error) { fileCallback = null; callback.onReceiveValue(null); }
            return true;
        }

        @Override public void onPermissionRequest(PermissionRequest request) {
            runOnUiThread(() -> {
                if (request.getOrigin() == null || !"https".equals(request.getOrigin().getScheme()) || !HOST.equals(request.getOrigin().getHost())) {
                    request.deny();
                    return;
                }
                java.util.List<String> requested = java.util.Arrays.asList(request.getResources());
                ArrayList<String> allowed = new ArrayList<>();
                ArrayList<String> missingAndroid = new ArrayList<>();
                if (requested.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) {
                    allowed.add(PermissionRequest.RESOURCE_AUDIO_CAPTURE);
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                        missingAndroid.add(Manifest.permission.RECORD_AUDIO);
                    }
                }
                if (requested.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                    allowed.add(PermissionRequest.RESOURCE_VIDEO_CAPTURE);
                    if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                        missingAndroid.add(Manifest.permission.CAMERA);
                    }
                }
                if (allowed.isEmpty()) {
                    request.deny();
                    return;
                }
                String[] allowedArr = allowed.toArray(new String[0]);
                if (missingAndroid.isEmpty()) {
                    request.grant(allowedArr);
                } else {
                    if (webMediaPermission != null) webMediaPermission.deny();
                    webMediaPermission = request;
                    webMediaResources = allowedArr;
                    requestPermissions(missingAndroid.toArray(new String[0]), MEDIA_PERMISSIONS);
                }
            });
        }

        @Override public boolean onConsoleMessage(ConsoleMessage consoleMessage) {
            if (consoleMessage != null && consoleMessage.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                android.util.Log.e("SelaTugasWeb", consoleMessage.message() + " (" + consoleMessage.sourceId() + ":" + consoleMessage.lineNumber() + ")");
            }
            return super.onConsoleMessage(consoleMessage);
        }

        @Override public void onPermissionRequestCanceled(PermissionRequest request) {
            if (webMediaPermission == request) {
                webMediaPermission = null;
                webMediaResources = null;
            }
        }
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        boolean allGranted = results.length > 0;
        for (int res : results) {
            if (res != PackageManager.PERMISSION_GRANTED) {
                allGranted = false;
                break;
            }
        }
        if (requestCode == MEDIA_PERMISSIONS && webMediaPermission != null) {
            if (allGranted && webMediaResources != null) webMediaPermission.grant(webMediaResources);
            else webMediaPermission.deny();
            webMediaPermission = null;
            webMediaResources = null;
        }
        if (requestCode == NOTIFICATIONS && notificationRequest != null) {
            String id = notificationRequest;
            Runnable action = notificationGranted;
            notificationRequest = null;
            notificationGranted = null;
            if (allGranted) action.run();
            else reply(id, null, "Izin notifikasi belum diberikan. Aktifkan pengingat setelah mengizinkannya.");
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_PICKER && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileCallback = null;
        }
        if (requestCode == DICTATION && speechRequest != null) {
            String id = speechRequest;
            speechRequest = null;
            ArrayList<String> results = data == null ? null : data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            try {
                reply(id, new JSONObject().put("text", resultCode == RESULT_OK && results != null && !results.isEmpty() ? results.get(0) : ""), null);
            } catch (Exception error) { reply(id, null, "Hasil dikte belum dapat dibaca."); }
        }
    }

    @Override public void onBackPressed() {
        webView.evaluateJavascript("(function(){var e=document.getElementById('editor');if(e&&!e.hidden){document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));return true;}return false;})()", handled -> {
            if (!"true".equals(handled)) {
                if (webView.canGoBack()) webView.goBack();
                else finish();
            }
        });
    }

    @Override protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        if (webMediaPermission != null) webMediaPermission.deny();
        webMediaPermission = null;
        webMediaResources = null;
        webView.removeJavascriptInterface("SelaAndroid");
        webView.removeJavascriptInterface("SelaAndroidV2");
        webView.destroy();
        worker.shutdown();
        super.onDestroy();
    }
}
