package id.selatugas.app;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONException;
import org.json.JSONObject;

final class SharedPayloadStore {
    interface Storage {
        String read();
        boolean write(String value);
    }

    private static final Object LOCK = new Object();
    private final Storage storage;

    SharedPayloadStore(Context context) {
        SharedPreferences prefs = context.getApplicationContext().getSharedPreferences("sela_v2_native", Context.MODE_PRIVATE);
        storage = new Storage() {
            @Override public String read() { return prefs.getString("shared_payload", ""); }
            @Override public boolean write(String value) { return prefs.edit().putString("shared_payload", value).commit(); }
        };
    }

    SharedPayloadStore(Storage storage) {
        this.storage = storage;
    }

    void save(String payloadJson) throws JSONException {
        if (payloadJson == null || payloadJson.length() > 12 * 1024 * 1024)
            throw new IllegalArgumentException("Konten berbagi tidak valid.");
        new JSONObject(payloadJson);
        synchronized (LOCK) {
            if (!storage.write(payloadJson)) throw new IllegalStateException("Konten berbagi belum tersimpan.");
        }
    }

    String consume() {
        synchronized (LOCK) {
            String payload = storage.read();
            if (payload == null || payload.isEmpty()) return null;
            if (!storage.write("")) throw new IllegalStateException("Konten berbagi belum dapat dikonsumsi.");
            return payload;
        }
    }
}
