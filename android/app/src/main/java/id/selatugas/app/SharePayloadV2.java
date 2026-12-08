package id.selatugas.app;

import org.json.JSONException;
import org.json.JSONObject;

final class SharePayloadV2 {
    final String text;
    final String imageDataUrl;
    final String mimeType;
    final String fileName;

    SharePayloadV2(String text, String imageDataUrl, String mimeType, String fileName) {
        this.text = text == null ? "" : text;
        this.imageDataUrl = imageDataUrl;
        this.mimeType = mimeType;
        this.fileName = fileName;
    }

    static SharePayloadV2 textOnly(String text) {
        return new SharePayloadV2(text, null, null, null);
    }

    JSONObject toJson() throws JSONException {
        JSONObject result = new JSONObject();
        if (!text.isEmpty()) result.put("text", text);
        if (imageDataUrl != null) result.put("imageDataUrl", imageDataUrl);
        if (mimeType != null) result.put("mimeType", mimeType);
        if (fileName != null) result.put("fileName", fileName);
        return result;
    }
}
