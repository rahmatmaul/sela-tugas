package id.selatugas.app;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class PendingActionQueue {
    interface Storage {
        String read();
        boolean write(String value);
    }

    private static final Object LOCK = new Object();
    private final Storage storage;

    PendingActionQueue(Storage storage) {
        this.storage = storage;
    }

    void enqueue(String taskId, String action, String triggeredAt) throws JSONException {
        if (taskId == null || taskId.trim().isEmpty()) throw new IllegalArgumentException("ID tugas kosong.");
        if (!"snooze_2h".equals(action) && !"mark_done".equals(action))
            throw new IllegalArgumentException("Aksi notifikasi tidak dikenal.");
        if (triggeredAt == null || triggeredAt.trim().isEmpty())
            throw new IllegalArgumentException("Waktu aksi kosong.");

        synchronized (LOCK) {
            JSONArray current = readActions();
            for (int i = 0; i < current.length(); i++) {
                JSONObject item = current.getJSONObject(i);
                if (taskId.equals(item.optString("taskId")) && action.equals(item.optString("action"))) return;
            }
            current.put(new JSONObject().put("taskId", taskId).put("action", action).put("triggeredAt", triggeredAt));
            writeOrThrow(current.toString());
        }
    }

    String drainJson() throws JSONException {
        synchronized (LOCK) {
            JSONArray current = readActions();
            writeOrThrow("[]");
            return current.toString();
        }
    }

    private JSONArray readActions() throws JSONException {
        String saved = storage.read();
        if (saved == null || saved.trim().isEmpty()) return new JSONArray();
        return new JSONArray(saved);
    }

    private void writeOrThrow(String value) {
        if (!storage.write(value)) throw new IllegalStateException("Aksi notifikasi belum tersimpan.");
    }
}
