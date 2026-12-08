package id.selatugas.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import org.json.JSONObject;
import org.junit.Test;

public class ShareIntakeHelperTest {
    @Test public void normalizesWhatsAppLineEndingsAndKeepsSeparateLines() {
        assertEquals("Tugas IMK\nDikumpulkan Jumat\n\n#IMK", ShareIntakeHelper.normalizeWhatsAppText(
            "  Tugas IMK\r\nDikumpulkan Jumat\r\n\r\n#IMK  "));
    }

    @Test public void removesControlCharactersWithoutFlatteningText() {
        assertEquals("A\nB\tC", ShareIntakeHelper.normalizeWhatsAppText("A\u0000\nB\u007f\tC"));
    }

    @Test public void acceptsOnlyNonEmptyImagesUpToSixMebibytes() {
        assertTrue(ShareIntakeHelper.isWithinPhotoLimit(1));
        assertTrue(ShareIntakeHelper.isWithinPhotoLimit(ShareIntakeHelper.MAX_IMAGE_BYTES));
        assertFalsePhotoSize(0);
        assertFalsePhotoSize(ShareIntakeHelper.MAX_IMAGE_BYTES + 1L);
    }

    @Test public void textPayloadKeepsNormalizedMultiLineText() throws Exception {
        SharePayloadV2 payload = SharePayloadV2.textOnly(ShareIntakeHelper.normalizeWhatsAppText("A\r\nB"));
        JSONObject json = payload.toJson();
        assertEquals("A\nB", json.getString("text"));
        assertEquals(1, json.length());
    }

    private static void assertFalsePhotoSize(long bytes) {
        if (ShareIntakeHelper.isWithinPhotoLimit(bytes)) throw new AssertionError("Photo size should be rejected: " + bytes);
    }
}
