package id.selatugas.app;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Set;

final class ReminderRules {
    static final ZoneId ZONE = ZoneId.of("Asia/Jakarta");

    static int stage(String due, Instant now) {
        ZonedDateTime local = now.atZone(ZONE);
        if (local.getHour() < 9) return 0;
        long days = ChronoUnit.DAYS.between(local.toLocalDate(), LocalDate.parse(due));
        return days >= 1 && days <= 3 ? (int) days : 0;
    }

    static long nextTriggerMillis(String due, Instant now, Set<Integer> deliveredStages) {
        LocalDate deadline = LocalDate.parse(due);
        LocalDate today = now.atZone(ZONE).toLocalDate();
        // Visit H-3, H-2, H-1 in chronological order; never replay an older day.
        for (int stage = 3; stage >= 1; stage--) {
            if (deliveredStages.contains(stage)) continue;
            LocalDate reminderDay = deadline.minusDays(stage);
            if (reminderDay.isBefore(today)) continue;
            Instant trigger = reminderDay.atTime(9, 0).atZone(ZONE).toInstant();
            return trigger.isAfter(now) ? trigger.toEpochMilli() : now.toEpochMilli() + 2000;
        }
        return Long.MAX_VALUE;
    }

    static String today() {
        return LocalDate.now(ZONE).toString();
    }

    static String key(String id, String due, int stage) {
        return id + "/" + due + "/" + stage;
    }
}
