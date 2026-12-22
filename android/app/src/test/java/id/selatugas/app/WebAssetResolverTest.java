package id.selatugas.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import org.junit.Test;

public class WebAssetResolverTest {
    @Test public void resolvesRootAndIndexToBundledWebIndexHtml() {
        WebAssetResolver.ResolvedAsset root = WebAssetResolver.resolveV2("/");
        assertNotNull(root);
        assertEquals("web/index.html", root.assetPath);
        assertEquals("text/html", root.mimeType);
        assertEquals("UTF-8", root.encoding);

        WebAssetResolver.ResolvedAsset index = WebAssetResolver.resolveV2("/index.html?tab=focus");
        assertNotNull(index);
        assertEquals("web/index.html", index.assetPath);
        assertEquals("text/html", index.mimeType);
    }

    @Test public void resolvesViteEsModuleAndStylesheetAssetsWithProperMimeTypes() {
        WebAssetResolver.ResolvedAsset js = WebAssetResolver.resolveV2("/assets/index-Dr_dUgOP.js");
        assertNotNull(js);
        assertEquals("web/assets/index-Dr_dUgOP.js", js.assetPath);
        assertEquals("text/javascript", js.mimeType);
        assertEquals("UTF-8", js.encoding);

        WebAssetResolver.ResolvedAsset css = WebAssetResolver.resolveV2("/assets/index-_lEZ6poO.css");
        assertNotNull(css);
        assertEquals("web/assets/index-_lEZ6poO.css", css.assetPath);
        assertEquals("text/css", css.mimeType);
        assertEquals("UTF-8", css.encoding);
    }

    @Test public void resolvesBinaryImagesAndManifestCorrectly() {
        WebAssetResolver.ResolvedAsset png = WebAssetResolver.resolveV2("/icons/icon-192.png");
        assertNotNull(png);
        assertEquals("web/icons/icon-192.png", png.assetPath);
        assertEquals("image/png", png.mimeType);
        assertNull(png.encoding);

        WebAssetResolver.ResolvedAsset svg = WebAssetResolver.resolveV2("/icons/icon.svg");
        assertNotNull(svg);
        assertEquals("image/svg+xml", svg.mimeType);
        assertEquals("UTF-8", svg.encoding);

        WebAssetResolver.ResolvedAsset manifest = WebAssetResolver.resolveV2("/manifest.webmanifest");
        assertNotNull(manifest);
        assertEquals("application/manifest+json", manifest.mimeType);
        assertEquals("UTF-8", manifest.encoding);
    }

    @Test public void blocksDirectoryTraversalAndInvalidPaths() {
        assertNull(WebAssetResolver.resolveV2(null));
        assertNull(WebAssetResolver.resolveV2("/../secret.txt"));
        assertNull(WebAssetResolver.resolveV2("/assets/../../etc/passwd"));
        assertNull(WebAssetResolver.resolveV2("/assets/%2e%2e/index.html"));
        assertNull(WebAssetResolver.resolveV2("/assets\\index.js"));
        assertNull(WebAssetResolver.resolveV2("/./index.html"));
    }
}
