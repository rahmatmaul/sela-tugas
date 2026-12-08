package id.selatugas.app;

import org.json.JSONException;
import org.json.JSONObject;

final class WidgetSummaryV2 {
    final String title;
    final String course;
    final String dueLabel;
    final int progressPercent;
    final int activeCount;

    WidgetSummaryV2(String title, String course, String dueLabel, int progressPercent, int activeCount) {
        this.title = title;
        this.course = course;
        this.dueLabel = dueLabel;
        this.progressPercent = progressPercent;
        this.activeCount = activeCount;
    }

    static WidgetSummaryV2 parse(String rawJson) throws JSONException {
        JSONObject input = new JSONObject(rawJson);
        String title = input.optString("title", "");
        String course = input.optString("course", "");
        String dueLabel = input.optString("dueLabel", "");
        Object rawProgress = input.opt("progressPercent");
        Object rawCount = input.opt("activeCount");
        if (title.trim().isEmpty() || title.length() > 140 || course.length() > 100 ||
                dueLabel.length() > 100 || !(rawProgress instanceof Number) || !(rawCount instanceof Number))
            throw new JSONException("Ringkasan widget tidak sesuai kontrak.");
        Number progressNumber = (Number) rawProgress;
        Number countNumber = (Number) rawCount;
        int progress = progressNumber.intValue();
        int activeCount = countNumber.intValue();
        if (progressNumber.doubleValue() != progress || progress < 0 || progress > 100 ||
                countNumber.doubleValue() != activeCount || activeCount < 0)
            throw new JSONException("Nilai progres atau jumlah tugas tidak valid.");
        return new WidgetSummaryV2(title, course, dueLabel, progress, activeCount);
    }

    JSONObject toJson() throws JSONException {
        return new JSONObject().put("title", title).put("course", course).put("dueLabel", dueLabel)
            .put("progressPercent", progressPercent).put("activeCount", activeCount);
    }
}
