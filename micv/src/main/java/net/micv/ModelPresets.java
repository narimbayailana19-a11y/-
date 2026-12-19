package net.micv;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** Ready-made Vosk models the mod can download by language code. */
public final class ModelPresets {
    private static final String BASE = "https://alphacephei.com/vosk/models/";
    private static final Map<String, String> URLS;

    static {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("ru", BASE + "vosk-model-small-ru-0.22.zip");         // ~45 MB
        m.put("en", BASE + "vosk-model-small-en-us-0.15.zip");      // ~40 MB
        m.put("uk", BASE + "vosk-model-small-uk-v3-small.zip");
        m.put("de", BASE + "vosk-model-small-de-0.15.zip");
        m.put("fr", BASE + "vosk-model-small-fr-0.22.zip");
        m.put("es", BASE + "vosk-model-small-es-0.42.zip");
        m.put("en-large", BASE + "vosk-model-en-us-0.22-lgraph.zip"); // ~128 MB, more accurate
        m.put("ru-large", BASE + "vosk-model-ru-0.42.zip");          // ~1.8 GB, most accurate, needs a lot of RAM
        URLS = Collections.unmodifiableMap(m);
    }

    private ModelPresets() {
    }

    public static Map<String, String> all() {
        return URLS;
    }

    public static boolean has(String code) {
        return URLS.containsKey(code);
    }

    public static String url(String code) {
        String u = URLS.get(code);
        return u != null ? u : URLS.get("ru");
    }
}
