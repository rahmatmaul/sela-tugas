package id.selatugas.app;

import static org.junit.Assert.assertEquals;
import org.json.JSONException;
import org.junit.Test;

public class WidgetSummaryV2Test {
    @Test public void parsesWidgetSummaryWithinContractBounds() throws Exception {
        WidgetSummaryV2 summary = WidgetSummaryV2.parse(
            "{\"title\":\"Makalah IMK\",\"course\":\"IMK\",\"dueLabel\":\"H-1 · 23:59\",\"progressPercent\":75,\"activeCount\":3}");
        assertEquals("Makalah IMK", summary.title);
        assertEquals(75, summary.progressPercent);
        assertEquals(3, summary.activeCount);
    }

    @Test public void rejectsInvalidProgressAndMissingRequiredFields() {
        assertThrows(() -> WidgetSummaryV2.parse(
            "{\"title\":\"Tugas\",\"course\":\"IMK\",\"dueLabel\":\"H-1\",\"progressPercent\":101,\"activeCount\":1}"));
        assertThrows(() -> WidgetSummaryV2.parse("{}"));
    }

    private static void assertThrows(ThrowingRunnable action) {
        try { action.run(); }
        catch (JSONException expected) { return; }
        catch (Exception unexpected) { throw new AssertionError(unexpected); }
        throw new AssertionError("Expected JSON validation to fail");
    }

    private interface ThrowingRunnable { void run() throws Exception; }
}
