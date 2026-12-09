package id.selatugas.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;

public class AlarmBridgeV2Test {
    private static final String ALARM = "{\"alarmId\":\"a-1\",\"taskId\":\"task-1\",\"triggerAtEpochMs\":1796760000000,\"stage\":\"h1\",\"tone\":\"urgent\",\"title\":\"Deadline\",\"body\":\"Kumpulkan tugas\"}";

    @Test public void parsesScheduledAlarmArray() throws Exception {
        List<ScheduledAlarmV2> alarms = AlarmBridgeV2.parseAlarmsJson("[" + ALARM + "]");
        assertEquals(1, alarms.size());
        assertEquals("a-1", alarms.get(0).alarmId);
        assertEquals("task-1", alarms.get(0).taskId);
        assertEquals("h1", alarms.get(0).stage);
        assertEquals("urgent", alarms.get(0).tone);
        assertEquals("Kumpulkan tugas", alarms.get(0).body);
    }

    @Test public void rejectsMalformedOrOutOfContractAlarmJson() {
        assertThrows(JSONException.class, () -> AlarmBridgeV2.parseAlarmsJson("{"));
        assertThrows(JSONException.class, () -> AlarmBridgeV2.parseAlarmsJson("[{\"alarmId\":\"a\"}]"));
        assertThrows(JSONException.class, () -> AlarmBridgeV2.parseAlarmsJson("[{\"alarmId\":\"a\",\"taskId\":\"t\",\"triggerAtEpochMs\":1,\"stage\":\"h1\",\"tone\":\"loud\",\"title\":\"x\",\"body\":\"y\"}]"));
    }

    @Test public void mapsEveryContractToneToItsExistingWaveFile() {
        assertEquals(R.raw.alarm_1, AlarmBridgeV2.soundResourceForTone("gentle"));
        assertEquals(R.raw.alarm_2, AlarmBridgeV2.soundResourceForTone("medium"));
        assertEquals(R.raw.alarm_3, AlarmBridgeV2.soundResourceForTone("urgent"));
        assertThrows(IllegalArgumentException.class, () -> AlarmBridgeV2.soundResourceForTone("unknown"));
    }

    @Test public void duplicateAlarmIdsKeepOnlyTheLatestSchedule() throws Exception {
        List<ScheduledAlarmV2> parsed = AlarmBridgeV2.parseAlarmsJson("[" + ALARM + "," +
            ALARM.replace("1796760000000", "1796763600000").replace("Kumpulkan tugas", "Jadwal baru") + "]");
        List<ScheduledAlarmV2> unique = AlarmBridgeV2.uniqueByAlarmId(parsed);
        assertEquals(1, unique.size());
        assertEquals(1796763600000L, unique.get(0).triggerAtEpochMs);
        assertEquals("Jadwal baru", unique.get(0).body);
    }

    @Test public void parserAcceptsEmptyArrayAndSupportedStages() throws Exception {
        assertTrue(AlarmBridgeV2.parseAlarmsJson("[]").isEmpty());
        String beforeDue = ALARM.replace("\"h1\"", "\"before_due\"");
        assertEquals("before_due", AlarmBridgeV2.parseAlarmsJson("[" + beforeDue + "]").get(0).stage);
    }

    @Test public void pendingActionsDrainAtomicallyAndOnlyOnce() throws Exception {
        MemoryStorage storage = new MemoryStorage();
        PendingActionQueue queue = new PendingActionQueue(storage);
        queue.enqueue("task-1", "snooze_2h", "2026-12-08T10:00:00Z");
        String first = queue.drainJson();
        JSONArray actions = new JSONArray(first);
        assertEquals(1, actions.length());
        JSONObject action = actions.getJSONObject(0);
        assertEquals("task-1", action.getString("taskId"));
        assertEquals("snooze_2h", action.getString("action"));
        assertEquals("2026-12-08T10:00:00Z", action.getString("triggeredAt"));
        assertEquals("[]", queue.drainJson());
        assertEquals("[]", storage.value);
    }

    @Test public void duplicateUndrainedActionsAreNotQueuedTwice() throws Exception {
        MemoryStorage storage = new MemoryStorage();
        PendingActionQueue queue = new PendingActionQueue(storage);
        queue.enqueue("task-1", "mark_done", "2026-12-08T10:00:00Z");
        queue.enqueue("task-1", "mark_done", "2026-12-08T10:00:05Z");
        assertEquals(1, new JSONArray(queue.drainJson()).length());
    }

    @Test public void actionQueueRejectsUnknownContractActions() {
        PendingActionQueue queue = new PendingActionQueue(new MemoryStorage());
        assertThrows(IllegalArgumentException.class,
            () -> queue.enqueue("task-1", "complete", "2026-12-08T10:00:00Z"));
    }

    private static void assertThrows(Class<? extends Throwable> expected, ThrowingRunnable action) {
        try {
            action.run();
        } catch (Throwable actual) {
            if (expected.isInstance(actual)) return;
            throw new AssertionError("Unexpected exception", actual);
        }
        throw new AssertionError("Expected " + expected.getSimpleName());
    }

    private interface ThrowingRunnable { void run() throws Exception; }

    private static final class MemoryStorage implements PendingActionQueue.Storage {
        private String value = "[]";
        @Override public String read() { return value; }
        @Override public boolean write(String next) { value = next; return true; }
    }
}
