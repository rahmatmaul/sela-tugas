package id.selatugas.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

final class AlarmBridgeV2 {
    static final String ACTION_ALARM = "id.selatugas.app.V2_ALARM";
    static final String ACTION_SNOOZE = "id.selatugas.app.V2_SNOOZE_2H";
    static final String ACTION_MARK_DONE = "id.selatugas.app.V2_MARK_DONE";
    static final String EXTRA_ALARM = "sela.v2.alarm";
    static final String EXTRA_TASK_ID = "sela.v2.taskId";
    static final String EXTRA_NOTIFICATION_ID = "sela.v2.notificationId";

    private static final String TAG = "SelaAlarmV2";
    private static final String PREFS = "sela_v2_native";
    private static final String KEY_ALARMS = "scheduled_alarms";
    private static final String KEY_SNOOZES = "snoozed_alarms";
    private static final String KEY_ACTIONS = "pending_actions";
    private static final long SNOOZE_MILLIS = 2 * 60 * 60 * 1000L;
    private static final String[] TONES = {"gentle", "medium", "urgent"};
    private static final String[] STAGES = {"h3", "h2", "h1", "before_due", "snooze"};
    private static MediaPlayer previewPlayer;

    private AlarmBridgeV2() {}

    static List<ScheduledAlarmV2> parseAlarmsJson(String rawJson) throws JSONException {
        JSONArray input = new JSONArray(rawJson);
        List<ScheduledAlarmV2> parsed = new ArrayList<>();
        for (int i = 0; i < input.length(); i++) {
            JSONObject item = input.optJSONObject(i);
            if (item == null) throw new JSONException("Jadwal alarm harus berupa objek.");
            String alarmId = item.optString("alarmId", "");
            String taskId = item.optString("taskId", "");
            long triggerAtEpochMs = item.optLong("triggerAtEpochMs", -1L);
            String stage = item.optString("stage", "");
            String tone = item.optString("tone", "");
            String title = item.optString("title", "");
            String body = item.optString("body", "");
            if (alarmId.trim().isEmpty() || taskId.trim().isEmpty() || triggerAtEpochMs <= 0L ||
                    !contains(STAGES, stage) || !contains(TONES, tone) || title.trim().isEmpty() ||
                    title.length() > 140 || body.trim().isEmpty() || body.length() > 300) {
                throw new JSONException("Jadwal alarm tidak sesuai kontrak.");
            }
            parsed.add(new ScheduledAlarmV2(alarmId, taskId, triggerAtEpochMs, stage, tone, title, body));
        }
        return parsed;
    }

    static List<ScheduledAlarmV2> uniqueByAlarmId(List<ScheduledAlarmV2> alarms) {
        Map<String, ScheduledAlarmV2> unique = new LinkedHashMap<>();
        for (ScheduledAlarmV2 alarm : alarms) unique.put(alarm.alarmId, alarm);
        return new ArrayList<>(unique.values());
    }

    static int soundResourceForTone(String tone) {
        if ("gentle".equals(tone)) return R.raw.alarm_1;
        if ("medium".equals(tone)) return R.raw.alarm_2;
        if ("urgent".equals(tone)) return R.raw.alarm_3;
        throw new IllegalArgumentException("Nada alarm tidak dikenal.");
    }

    static synchronized void previewTone(Context context, String tone) {
        int sound = soundResourceForTone(tone);
        if (previewPlayer != null) {
            previewPlayer.release();
            previewPlayer = null;
        }
        previewPlayer = MediaPlayer.create(context.getApplicationContext(), sound);
        if (previewPlayer == null) throw new IllegalStateException("Nada alarm tidak dapat diputar.");
        previewPlayer.setOnCompletionListener(player -> {
            synchronized (AlarmBridgeV2.class) {
                if (previewPlayer == player) previewPlayer = null;
            }
            player.release();
        });
        previewPlayer.start();
    }

    static void syncAlarms(Context context, String rawJson) throws JSONException {
        Context app = context.getApplicationContext();
        List<ScheduledAlarmV2> incoming = uniqueByAlarmId(parseAlarmsJson(rawJson));
        List<ScheduledAlarmV2> previous = readAlarms(preferences(app).getString(KEY_ALARMS, "[]"));
        for (ScheduledAlarmV2 alarm : previous) cancelAlarm(app, alarm.alarmId);
        for (ScheduledAlarmV2 alarm : incoming) scheduleAlarm(app, alarm);
        if (!preferences(app).edit().putString(KEY_ALARMS, toJson(incoming).toString()).commit())
            throw new IllegalStateException("Jadwal alarm belum tersimpan.");
    }

    static void reschedule(Context context) {
        Context app = context.getApplicationContext();
        try {
            for (ScheduledAlarmV2 alarm : readAlarms(preferences(app).getString(KEY_ALARMS, "[]")))
                scheduleAlarm(app, alarm);
            for (ScheduledAlarmV2 alarm : readAlarms(preferences(app).getString(KEY_SNOOZES, "[]")))
                scheduleAlarm(app, alarm);
        } catch (Exception error) {
            Log.e(TAG, "Jadwal alarm v2 tidak dapat dipasang ulang.", error);
        }
    }

    static String drainPendingActions(Context context) throws JSONException {
        SharedPreferences prefs = preferences(context.getApplicationContext());
        return queue(prefs).drainJson();
    }

    static void handleAlarm(Context context, Intent intent) {
        Context app = context.getApplicationContext();
        String raw = intent == null ? null : intent.getStringExtra(EXTRA_ALARM);
        if (raw == null) return;
        try {
            List<ScheduledAlarmV2> parsed = parseAlarmsJson("[" + raw + "]");
            if (parsed.isEmpty()) return;
            ScheduledAlarmV2 alarm = parsed.get(0);
            removeAlarm(app, alarm);
            showNotification(app, alarm);
        } catch (Exception error) {
            Log.e(TAG, "Alarm v2 tidak dapat ditampilkan.", error);
        }
    }

    static void handleNotificationAction(Context context, Intent intent) {
        if (intent == null) return;
        Context app = context.getApplicationContext();
        String action = intent.getAction();
        String taskId = intent.getStringExtra(EXTRA_TASK_ID);
        int notificationId = intent.getIntExtra(EXTRA_NOTIFICATION_ID, 0);
        String raw = intent.getStringExtra(EXTRA_ALARM);
        try {
            if (taskId == null || taskId.trim().isEmpty()) return;
            SharedPreferences prefs = preferences(app);
            PendingActionQueue queue = queue(prefs);
            if (ACTION_SNOOZE.equals(action)) {
                queue.enqueue(taskId, "snooze_2h", Instant.now().toString());
                ScheduledAlarmV2 original = raw == null ? null : parseAlarmsJson("[" + raw + "]").get(0);
                if (original != null) scheduleSnooze(app, original);
            } else if (ACTION_MARK_DONE.equals(action)) {
                queue.enqueue(taskId, "mark_done", Instant.now().toString());
                cancelTask(app, taskId);
            } else return;
            app.getSystemService(NotificationManager.class).cancel(notificationId);
        } catch (Exception error) {
            Log.e(TAG, "Aksi notifikasi v2 tidak dapat disimpan.", error);
        }
    }

    static void cancelTask(Context context, String taskId) {
        Context app = context.getApplicationContext();
        SharedPreferences prefs = preferences(app);
        cancelAndRemoveTaskAlarms(app, prefs, KEY_ALARMS, taskId);
        cancelAndRemoveTaskAlarms(app, prefs, KEY_SNOOZES, taskId);
    }

    static void updateWidgetSummary(Context context, String summaryJson) throws JSONException {
        Context app = context.getApplicationContext();
        if (summaryJson != null && summaryJson.length() > 4096)
            throw new IllegalArgumentException("Ringkasan widget terlalu besar.");
        String saved = summaryJson == null || "null".equals(summaryJson.trim()) ? "" :
            WidgetSummaryV2.parse(summaryJson).toJson().toString();
        if (!preferences(app).edit().putString("widget_summary", saved).commit())
            throw new IllegalStateException("Ringkasan widget belum tersimpan.");
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        int[] ids = manager.getAppWidgetIds(new ComponentName(app, SelaCountdownWidgetProvider.class));
        if (ids.length > 0) SelaCountdownWidgetProvider.update(app, manager, ids);
    }

    static WidgetSummaryV2 readWidgetSummary(Context context) {
        String saved = preferences(context.getApplicationContext()).getString("widget_summary", "");
        if (saved == null || saved.isEmpty()) return null;
        try { return WidgetSummaryV2.parse(saved); }
        catch (JSONException error) { return null; }
    }

    private static void scheduleSnooze(Context context, ScheduledAlarmV2 original) throws JSONException {
        String alarmId = "snooze:" + original.taskId;
        ScheduledAlarmV2 snooze = new ScheduledAlarmV2(alarmId, original.taskId,
            System.currentTimeMillis() + SNOOZE_MILLIS, "snooze", original.tone,
            original.title, original.body);
        SharedPreferences prefs = preferences(context);
        List<ScheduledAlarmV2> snoozes = readAlarms(prefs.getString(KEY_SNOOZES, "[]"));
        for (ScheduledAlarmV2 previous : snoozes) {
            if (original.taskId.equals(previous.taskId)) cancelAlarm(context, previous.alarmId);
        }
        snoozes.removeIf(previous -> original.taskId.equals(previous.taskId));
        snoozes.add(snooze);
        scheduleAlarm(context, snooze);
        if (!prefs.edit().putString(KEY_SNOOZES, toJson(snoozes).toString()).commit())
            throw new IllegalStateException("Alarm snooze belum tersimpan.");
    }

    private static void cancelAndRemoveTaskAlarms(Context context, SharedPreferences prefs, String key, String taskId) {
        try {
            List<ScheduledAlarmV2> alarms = readAlarms(prefs.getString(key, "[]"));
            List<ScheduledAlarmV2> retained = new ArrayList<>();
            NotificationManager notifications = context.getSystemService(NotificationManager.class);
            for (ScheduledAlarmV2 alarm : alarms) {
                if (taskId.equals(alarm.taskId)) {
                    cancelAlarm(context, alarm.alarmId);
                    notifications.cancel(notificationId(alarm.alarmId));
                } else retained.add(alarm);
            }
            prefs.edit().putString(key, toJson(retained).toString()).commit();
        } catch (Exception error) {
            Log.e(TAG, "Alarm tugas tidak dapat dibatalkan.", error);
        }
    }

    private static void removeAlarm(Context context, ScheduledAlarmV2 fired) {
        SharedPreferences prefs = preferences(context);
        String key = "snooze".equals(fired.stage) ? KEY_SNOOZES : KEY_ALARMS;
        try {
            List<ScheduledAlarmV2> alarms = readAlarms(prefs.getString(key, "[]"));
            List<ScheduledAlarmV2> retained = new ArrayList<>();
            for (ScheduledAlarmV2 alarm : alarms) {
                if (!fired.alarmId.equals(alarm.alarmId)) retained.add(alarm);
            }
            prefs.edit().putString(key, toJson(retained).toString()).commit();
        } catch (JSONException error) {
            Log.e(TAG, "Alarm yang sudah aktif tidak dapat dihapus dari penyimpanan.", error);
        }
    }

    private static void scheduleAlarm(Context context, ScheduledAlarmV2 alarm) {
        Intent intent = new Intent(context, ReminderReceiver.class).setAction(ACTION_ALARM)
            .setData(Uri.parse("sela-tugas://alarm/" + Uri.encode(alarm.alarmId)))
            .putExtra(EXTRA_ALARM, alarm.toJsonString());
        PendingIntent pending = PendingIntent.getBroadcast(context, requestCode(alarm.alarmId), intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager manager = context.getSystemService(AlarmManager.class);
        manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, alarm.triggerAtEpochMs, pending);
    }

    private static void cancelAlarm(Context context, String alarmId) {
        Intent intent = new Intent(context, ReminderReceiver.class).setAction(ACTION_ALARM)
            .setData(Uri.parse("sela-tugas://alarm/" + Uri.encode(alarmId)));
        PendingIntent pending = PendingIntent.getBroadcast(context, requestCode(alarmId), intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        context.getSystemService(AlarmManager.class).cancel(pending);
        pending.cancel();
    }

    private static void showNotification(Context context, ScheduledAlarmV2 alarm) {
        if (!ReminderScheduler.notificationsAvailable(context)) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        String channelId = "sela_v2_alarm_" + alarm.tone;
        String channelName = "Pengingat " + toneLabel(alarm.tone);
        NotificationChannel channel = new NotificationChannel(channelId, channelName, NotificationManager.IMPORTANCE_HIGH);
        AudioAttributes attributes = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        Uri sound = Uri.parse("android.resource://" + context.getPackageName() + "/" + soundResourceForTone(alarm.tone));
        channel.setSound(sound, attributes);
        channel.enableVibration(true);
        manager.createNotificationChannel(channel);

        Intent open = new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent content = PendingIntent.getActivity(context, requestCode("open:" + alarm.alarmId), open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = new Notification.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(0xff22675e)
            .setContentTitle(alarm.title)
            .setContentText(alarm.body)
            .setStyle(new Notification.BigTextStyle().bigText(alarm.body))
            .setContentIntent(content)
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_REMINDER)
            .addAction(action(context, alarm, ACTION_SNOOZE, "Snooze 2 Jam"))
            .addAction(action(context, alarm, ACTION_MARK_DONE, "Selesai"));
        manager.notify(notificationId(alarm.alarmId), builder.build());
    }

    private static Notification.Action action(Context context, ScheduledAlarmV2 alarm, String action, String label) {
        int id = requestCode(action + ":" + alarm.alarmId);
        Intent intent = new Intent(context, ReminderReceiver.class).setAction(action)
            .setData(Uri.parse("sela-tugas://action/" + Uri.encode(action) + "/" + Uri.encode(alarm.alarmId)))
            .putExtra(EXTRA_TASK_ID, alarm.taskId)
            .putExtra(EXTRA_ALARM, alarm.toJsonString())
            .putExtra(EXTRA_NOTIFICATION_ID, notificationId(alarm.alarmId));
        PendingIntent pending = PendingIntent.getBroadcast(context, id, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(R.drawable.ic_notification, label, pending).build();
    }

    private static PendingActionQueue queue(SharedPreferences prefs) {
        return new PendingActionQueue(new PendingActionQueue.Storage() {
            @Override public String read() { return prefs.getString(KEY_ACTIONS, "[]"); }
            @Override public boolean write(String value) { return prefs.edit().putString(KEY_ACTIONS, value).commit(); }
        });
    }

    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static List<ScheduledAlarmV2> readAlarms(String json) throws JSONException {
        return parseAlarmsJson(json == null || json.trim().isEmpty() ? "[]" : json);
    }

    private static JSONArray toJson(List<ScheduledAlarmV2> alarms) throws JSONException {
        JSONArray result = new JSONArray();
        for (ScheduledAlarmV2 alarm : alarms) result.put(alarm.toJson());
        return result;
    }

    private static String toneLabel(String tone) {
        if ("gentle".equals(tone)) return "ringan";
        if ("medium".equals(tone)) return "sedang";
        return "tegas";
    }

    private static int requestCode(String key) { return key.hashCode() & 0x7fffffff; }
    private static int notificationId(String alarmId) { return requestCode("notification:" + alarmId); }

    private static boolean contains(String[] values, String candidate) {
        for (String value : values) if (value.equals(candidate)) return true;
        return false;
    }
}
