package id.selatugas.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import org.junit.Test;

public class SharedPayloadStoreTest {
    @Test public void payloadCanOnlyBeConsumedOnce() throws Exception {
        MemoryStorage storage = new MemoryStorage();
        SharedPayloadStore store = new SharedPayloadStore(storage);
        store.save("{\"text\":\"Makalah IMK\\nJumat\"}");
        assertEquals("{\"text\":\"Makalah IMK\\nJumat\"}", store.consume());
        assertNull(store.consume());
        assertEquals("", storage.value);
    }

    @Test public void rejectsMalformedSharedJson() {
        SharedPayloadStore store = new SharedPayloadStore(new MemoryStorage());
        try { store.save("["); }
        catch (org.json.JSONException expected) { return; }
        throw new AssertionError("Expected malformed payload to be rejected");
    }

    private static final class MemoryStorage implements SharedPayloadStore.Storage {
        private String value = "";
        @Override public String read() { return value; }
        @Override public boolean write(String next) { value = next; return true; }
    }
}
