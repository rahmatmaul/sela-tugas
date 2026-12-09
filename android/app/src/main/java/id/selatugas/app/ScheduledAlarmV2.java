package id.selatugas.app;

import org.json.JSONException;
import org.json.JSONObject;

final class ScheduledAlarmV2 {
    final String alarmId;
    final String taskId;
    final long triggerAtEpochMs;
    final String stage;
    final String tone;
    final String title;
    final String body;

    ScheduledAlarmV2(String alarmId, String taskId, long triggerAtEpochMs, String stage,
            String tone, String title, String body) {
        this.alarmId = alarmId;
        this.taskId = taskId;
        this.triggerAtEpochMs = triggerAtEpochMs;
        this.stage = stage;
        this.tone = tone;
        this.title = title;
        this.body = body;
    }

    JSONObject toJson() throws JSONException {
        return new JSONObject().put("alarmId", alarmId).put("taskId", taskId)
            .put("triggerAtEpochMs", triggerAtEpochMs).put("stage", stage)
            .put("tone", tone).put("title", title).put("body", body);
    }

    String toJsonString() {
        try {
            return toJson().toString();
        } catch (JSONException error) {
            throw new IllegalStateException("Alarm tidak dapat diserialisasi.", error);
        }
    }
}
