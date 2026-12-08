package id.selatugas.app;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

final class ShareIntakeHelper {
    static final int MAX_IMAGE_BYTES = 6 * 1024 * 1024;

    private ShareIntakeHelper() {}

    static SharePayloadV2 fromIntent(Context context, Intent intent) throws IOException {
        String text = textFromIntent(intent);
        Uri image = sharedUri(intent);
        if (image == null) return text.isEmpty() ? null : SharePayloadV2.textOnly(text);

        ContentResolver resolver = context.getContentResolver();
        String mimeType = resolver.getType(image);
        if (mimeType == null || !mimeType.toLowerCase(java.util.Locale.ROOT).startsWith("image/")) {
            String hinted = intent.getType();
            if (hinted == null || !hinted.toLowerCase(java.util.Locale.ROOT).startsWith("image/"))
                return text.isEmpty() ? null : SharePayloadV2.textOnly(text);
            mimeType = hinted;
        }
        long declaredSize = declaredSize(resolver, image);
        if (declaredSize > MAX_IMAGE_BYTES) throw new PhotoTooLargeException();

        byte[] bytes;
        try (InputStream input = resolver.openInputStream(image)) {
            if (input == null) throw new IOException("Foto yang dibagikan tidak dapat dibuka.");
            bytes = readBounded(input, MAX_IMAGE_BYTES);
        }
        if (!isWithinPhotoLimit(bytes.length)) throw new PhotoTooLargeException();
        String fileName = displayName(resolver, image);
        String dataUrl = "data:" + mimeType + ";base64," + Base64.encodeToString(bytes, Base64.NO_WRAP);
        return new SharePayloadV2(text, dataUrl, mimeType, fileName);
    }

    static String textFromIntent(Intent intent) {
        if (intent == null) return "";
        CharSequence shared = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        return normalizeWhatsAppText(shared == null ? "" : shared.toString());
    }

    static String normalizeWhatsAppText(String value) {
        if (value == null || value.isEmpty()) return "";
        String normalizedLines = value.replace("\r\n", "\n").replace('\r', '\n');
        StringBuilder clean = new StringBuilder(normalizedLines.length());
        for (int i = 0; i < normalizedLines.length(); i++) {
            char character = normalizedLines.charAt(i);
            if (character == '\n' || character == '\t' ||
                    (character >= 0x20 && !(character >= 0x7f && character <= 0x9f))) {
                clean.append(character);
            }
        }
        return clean.toString().trim();
    }

    static boolean isWithinPhotoLimit(long sizeBytes) {
        return sizeBytes > 0 && sizeBytes <= MAX_IMAGE_BYTES;
    }

    private static Uri sharedUri(Intent intent) {
        if (intent == null) return null;
        Uri uri = null;
        if (Build.VERSION.SDK_INT >= 33) uri = intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        else {
            Object extra = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (extra instanceof Uri) uri = (Uri) extra;
        }
        if (uri != null) return uri;
        if (intent.getClipData() != null && intent.getClipData().getItemCount() > 0)
            return intent.getClipData().getItemAt(0).getUri();
        return intent.getData();
    }

    private static long declaredSize(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[]{OpenableColumns.SIZE}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int column = cursor.getColumnIndex(OpenableColumns.SIZE);
                if (column >= 0 && !cursor.isNull(column)) return cursor.getLong(column);
            }
        } catch (RuntimeException ignored) {
            // Providers may omit size metadata; readBounded enforces the same limit while streaming.
        }
        return -1L;
    }

    private static String displayName(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int column = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (column >= 0 && !cursor.isNull(column)) {
                    String name = cursor.getString(column);
                    if (name != null && !name.trim().isEmpty()) return name;
                }
            }
        } catch (RuntimeException ignored) {
            // Use a neutral name if the provider does not expose display metadata.
        }
        return "gambar-berbagi";
    }

    private static byte[] readBounded(InputStream input, int maxBytes) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream(Math.min(maxBytes, 32 * 1024));
        byte[] buffer = new byte[8 * 1024];
        int read;
        int total = 0;
        while ((read = input.read(buffer)) != -1) {
            total += read;
            if (total > maxBytes) throw new PhotoTooLargeException();
            output.write(buffer, 0, read);
        }
        if (total == 0) throw new IOException("Foto yang dibagikan kosong.");
        return output.toByteArray();
    }

    static final class PhotoTooLargeException extends IOException {
        PhotoTooLargeException() { super("Foto yang dibagikan melebihi 6 MiB."); }
    }
}
