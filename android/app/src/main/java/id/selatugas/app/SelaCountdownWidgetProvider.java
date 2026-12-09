package id.selatugas.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;

public final class SelaCountdownWidgetProvider extends AppWidgetProvider {
    private static final int WIDGET_REQUEST = 24018;
    private static final int EXPANDED_MIN_HEIGHT_DP = 120;

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        update(context, manager, widgetIds);
    }

    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager,
            int widgetId, Bundle options) {
        update(context, manager, new int[]{widgetId});
    }

    static void update(Context context, AppWidgetManager manager, int[] widgetIds) {
        for (int widgetId : widgetIds) {
            Bundle options = manager.getAppWidgetOptions(widgetId);
            int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
            int layout = height >= EXPANDED_MIN_HEIGHT_DP
                ? R.layout.widget_sela_expanded : R.layout.widget_sela_compact;
            RemoteViews views = new RemoteViews(context.getPackageName(), layout);
            bindSummary(context, views);
            Intent open = new Intent(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent content = PendingIntent.getActivity(context, WIDGET_REQUEST + widgetId, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            views.setOnClickPendingIntent(R.id.widget_root, content);
            manager.updateAppWidget(widgetId, views);
        }
    }

    private static void bindSummary(Context context, RemoteViews views) {
        WidgetSummaryV2 summary = AlarmBridgeV2.readWidgetSummary(context);
        if (summary == null || summary.activeCount == 0) {
            String title = context.getString(R.string.widget_empty_title);
            String body = context.getString(R.string.widget_empty_body);
            views.setTextViewText(R.id.widget_title, title);
            views.setTextViewText(R.id.widget_course, body);
            views.setTextViewText(R.id.widget_due, context.getString(R.string.widget_due_empty));
            views.setTextViewText(R.id.widget_count, context.getString(R.string.widget_active_count_zero));
            views.setTextViewText(R.id.widget_progress_label, context.getString(R.string.widget_progress, 0));
            views.setProgressBar(R.id.widget_progress, 100, 0, false);
            views.setContentDescription(R.id.widget_root, context.getString(R.string.widget_accessibility_empty));
            return;
        }

        views.setTextViewText(R.id.widget_title, summary.title);
        views.setTextViewText(R.id.widget_course, summary.course);
        views.setTextViewText(R.id.widget_due, summary.dueLabel.isEmpty()
            ? context.getString(R.string.widget_due_empty) : summary.dueLabel);
        views.setTextViewText(R.id.widget_count, context.getResources().getQuantityString(
            R.plurals.widget_active_count, summary.activeCount, summary.activeCount));
        views.setTextViewText(R.id.widget_progress_label, context.getString(R.string.widget_progress, summary.progressPercent));
        views.setProgressBar(R.id.widget_progress, 100, summary.progressPercent, false);
        views.setContentDescription(R.id.widget_root,
            context.getString(R.string.widget_accessibility_summary, summary.title, summary.course, summary.dueLabel));
    }
}
