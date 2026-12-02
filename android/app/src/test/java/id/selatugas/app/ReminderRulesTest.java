package id.selatugas.app;

import static org.junit.Assert.*;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import org.junit.Test;

public class ReminderRulesTest {
    @Test public void stagesUseJakartaCalendarAndDailyCutoff() {
        assertEquals(0, ReminderRules.stage("2026-11-20", Instant.parse("2026-11-17T01:59:00Z")));
        assertEquals(3, ReminderRules.stage("2026-11-20", Instant.parse("2026-11-17T02:00:00Z")));
        assertEquals(2, ReminderRules.stage("2026-11-20", Instant.parse("2026-11-18T02:00:00Z")));
        assertEquals(1, ReminderRules.stage("2026-11-20", Instant.parse("2026-11-19T02:00:00Z")));
        assertEquals(0, ReminderRules.stage("2026-11-20", Instant.parse("2026-11-20T02:00:00Z")));
    }
    @Test public void calendarCrossesMonthAndYearBoundaries() {
        assertEquals(1, ReminderRules.stage("2027-01-01", Instant.parse("2026-12-31T02:00:00Z")));
        assertEquals(1, ReminderRules.stage("2026-12-01", Instant.parse("2026-11-30T02:00:00Z")));
    }

    @Test public void beforeFirstReminderDaySchedulesH3() {
        assertNext("2026-12-05", "2026-12-01T10:00:00Z", Set.of(), "2026-12-02T02:00:00Z");
    }

    @Test public void beforeCutoffSchedulesEachStageAtNineJakarta() {
        assertNext("2026-12-05", "2026-12-02T01:59:00Z", Set.of(), "2026-12-02T02:00:00Z");
        assertNext("2026-12-05", "2026-12-03T01:59:00Z", Set.of(), "2026-12-03T02:00:00Z");
        assertNext("2026-12-05", "2026-12-04T01:59:00Z", Set.of(), "2026-12-04T02:00:00Z");
    }

    @Test public void exactlyAtCutoffCatchesUpEachStageAfterTwoSeconds() {
        assertNext("2026-12-05", "2026-12-02T02:00:00Z", Set.of(), "2026-12-02T02:00:02Z");
        assertNext("2026-12-05", "2026-12-03T02:00:00Z", Set.of(), "2026-12-03T02:00:02Z");
        assertNext("2026-12-05", "2026-12-04T02:00:00Z", Set.of(), "2026-12-04T02:00:02Z");
    }

    @Test public void afternoonCatchesUpTodayWithoutReplayingOlderStages() {
        assertNext("2026-12-05", "2026-12-03T08:00:00Z", Set.of(), "2026-12-03T08:00:02Z");
    }

    @Test public void claimedTodayAdvancesToNextUnclaimedDay() {
        assertNext("2026-12-05", "2026-12-02T02:00:00Z", Set.of(3), "2026-12-03T02:00:00Z");
        assertNext("2026-12-05", "2026-12-02T02:00:00Z", Set.of(3, 2), "2026-12-04T02:00:00Z");
        assertNext("2026-12-05", "2026-12-03T08:00:00Z", Set.of(2), "2026-12-04T02:00:00Z");
    }

    @Test public void claimedFutureStageDoesNotSuppressToday() {
        assertNext("2026-12-05", "2026-12-02T02:00:00Z", Set.of(1), "2026-12-02T02:00:02Z");
    }

    @Test public void claimedLastStageLeavesNoReminder() {
        assertEquals(Long.MAX_VALUE, ReminderRules.nextTriggerMillis(
            "2026-12-05", Instant.parse("2026-12-04T02:00:00Z"), Set.of(1)));
    }

    @Test public void allStagesClaimedLeavesNoReminderEvenBeforeCutoff() {
        assertEquals(Long.MAX_VALUE, ReminderRules.nextTriggerMillis(
            "2026-12-05", Instant.parse("2026-12-02T01:59:00Z"), Set.of(1, 2, 3)));
    }

    @Test public void dueDayAndOverdueDoNotReplayMissedStages() {
        assertEquals(Long.MAX_VALUE, ReminderRules.nextTriggerMillis(
            "2026-12-05", Instant.parse("2026-12-04T17:00:00Z"), Set.of()));
        assertEquals(Long.MAX_VALUE, ReminderRules.nextTriggerMillis(
            "2026-12-05", Instant.parse("2026-12-05T02:00:00Z"), Set.of()));
        assertEquals(Long.MAX_VALUE, ReminderRules.nextTriggerMillis(
            "2026-12-05", Instant.parse("2026-12-06T02:00:00Z"), Set.of()));
    }

    @Test public void nextTriggerCrossesMonthYearAndLeapDay() {
        assertNext("2026-12-01", "2026-11-30T01:59:00Z", Set.of(), "2026-11-30T02:00:00Z");
        assertNext("2027-01-01", "2026-12-31T01:59:00Z", Set.of(), "2026-12-31T02:00:00Z");
        assertNext("2028-03-01", "2028-02-29T01:59:00Z", Set.of(), "2028-02-29T02:00:00Z");
    }

    @Test public void scheduleUsesJakartaEvenWhenUtcCalendarIsYesterday() {
        assertNext("2026-12-05", "2026-12-02T18:30:00Z", Set.of(), "2026-12-03T02:00:00Z");
    }

    @Test public void schedulePreservesSubsecondCatchUpTime() {
        assertNext("2026-12-05", "2026-12-03T08:00:00.123Z", Set.of(), "2026-12-03T08:00:02.123Z");
    }

    @Test public void schedulingDoesNotMutateDeliveredStages() {
        Set<Integer> delivered = new HashSet<>(Set.of(3));
        assertNext("2026-12-05", "2026-12-02T02:00:00Z", delivered, "2026-12-03T02:00:00Z");
        assertEquals(Set.of(3), delivered);
    }

    @Test public void changedDeadlineUsesFreshClaimsWithoutClearingOtherTasksHistory() {
        Set<String> history = new HashSet<>(Set.of(
            ReminderRules.key("task-a", "2026-12-05", 3),
            ReminderRules.key("task-b", "2026-12-06", 3)));
        Set<Integer> deliveredForNewDeadline = new HashSet<>();
        for (int stage = 1; stage <= 3; stage++) {
            if (history.contains(ReminderRules.key("task-a", "2026-12-06", stage))) {
                deliveredForNewDeadline.add(stage);
            }
        }
        assertNext("2026-12-06", "2026-12-03T02:00:00Z", deliveredForNewDeadline,
            "2026-12-03T02:00:02Z");
        assertEquals(Set.of("task-a/2026-12-05/3", "task-b/2026-12-06/3"), history);
    }

    private static void assertNext(String due, String now, Set<Integer> delivered, String expected) {
        assertEquals(Instant.parse(expected).toEpochMilli(),
            ReminderRules.nextTriggerMillis(due, Instant.parse(now), delivered));
    }
}
