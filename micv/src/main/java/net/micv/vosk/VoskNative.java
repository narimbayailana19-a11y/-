package net.micv.vosk;

import com.sun.jna.Library;
import com.sun.jna.Native;
import com.sun.jna.NativeLibrary;
import com.sun.jna.Pointer;
import com.sun.jna.WString;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Loads libvosk (bundled inside the mod jar) through JNA.
 * Has no Minecraft dependencies, so it can be tested on its own.
 */
public final class VoskNative {

    /** Minimal mapping of the Vosk C API (vosk_api.h). */
    public interface Lib extends Library {
        void vosk_set_log_level(int level);

        /** @param path null-terminated path in the native file-system encoding */
        Pointer vosk_model_new(byte[] path);

        void vosk_model_free(Pointer model);

        Pointer vosk_recognizer_new(Pointer model, float sampleRate);

        int vosk_recognizer_accept_waveform(Pointer recognizer, byte[] data, int length);

        Pointer vosk_recognizer_result(Pointer recognizer);

        Pointer vosk_recognizer_partial_result(Pointer recognizer);

        Pointer vosk_recognizer_final_result(Pointer recognizer);

        void vosk_recognizer_reset(Pointer recognizer);

        void vosk_recognizer_free(Pointer recognizer);
    }

    /** Opens a resource bundled with the natives, e.g. "win32-x86-64/libvosk.dll". */
    @FunctionalInterface
    public interface ResourceOpener {
        InputStream open(String relativePath) throws IOException;
    }

    private interface Kernel32 extends Library {
        int GetShortPathNameW(WString longPath, char[] shortPath, int bufferLength);
    }

    private static volatile Lib lib;
    private static final List<NativeLibrary> KEEP_ALIVE = new ArrayList<>();

    private VoskNative() {
    }

    public static boolean isLoaded() {
        return lib != null;
    }

    public static Lib lib() {
        Lib l = lib;
        if (l == null) {
            throw new IllegalStateException("libvosk is not loaded");
        }
        return l;
    }

    /** Folder name used inside the vosk jar for the current platform. */
    public static String platformFolder() {
        String os = System.getProperty("os.name", "").toLowerCase(Locale.ROOT);
        String arch = System.getProperty("os.arch", "").toLowerCase(Locale.ROOT);
        boolean x64 = arch.equals("amd64") || arch.equals("x86_64");
        if (os.contains("win")) {
            if (x64) return "win32-x86-64";
        } else if (os.contains("mac") || os.contains("darwin")) {
            return "darwin"; // universal binary: x86_64 + arm64
        } else if (os.contains("linux")) {
            if (x64) return "linux-x86-64";
        }
        throw new UnsupportedOperationException(
                "Speech recognition is not available for " + System.getProperty("os.name") + " / " + arch
                        + ". Supported: Windows x64, Linux x64, macOS.");
    }

    /** Native files for the current platform, in load order (dependencies first). */
    public static String[] platformFiles(String folder) {
        switch (folder) {
            case "win32-x86-64":
                return new String[]{"libwinpthread-1.dll", "libgcc_s_seh-1.dll", "libstdc++-6.dll", "libvosk.dll"};
            case "darwin":
                return new String[]{"libvosk.dylib"};
            default:
                return new String[]{"libvosk.so"};
        }
    }

    public static boolean isWindows() {
        return System.getProperty("os.name", "").toLowerCase(Locale.ROOT).contains("win");
    }

    /**
     * Extracts the natives into {@code targetDir} (if they are not there yet) and loads them.
     */
    public static synchronized void load(Path targetDir, ResourceOpener opener) throws IOException {
        if (lib != null) {
            return;
        }
        String folder = platformFolder();
        String[] files = platformFiles(folder);
        Path dir = targetDir.resolve(folder);
        Files.createDirectories(dir);

        Path last = null;
        for (String name : files) {
            Path out = dir.resolve(name);
            extract(opener, folder + "/" + name, out);
            last = out;
        }

        // Windows: preload the MinGW runtime so libvosk.dll finds it no matter what the DLL search path is.
        for (int i = 0; i < files.length - 1; i++) {
            KEEP_ALIVE.add(NativeLibrary.getInstance(dir.resolve(files[i]).toAbsolutePath().toString()));
        }

        Map<String, Object> options = new HashMap<>();
        options.put(Library.OPTION_STRING_ENCODING, "UTF-8");
        Lib loaded = Native.load(last.toAbsolutePath().toString(), Lib.class, options);
        try {
            loaded.vosk_set_log_level(-1); // keep Kaldi quiet in the game log
        } catch (Throwable ignored) {
        }
        lib = loaded;
    }

    private static void extract(ResourceOpener opener, String resource, Path out) throws IOException {
        try (InputStream in = opener.open(resource)) {
            if (in == null) {
                throw new IOException("Native library not found in the mod jar: " + resource);
            }
            byte[] data = in.readAllBytes();
            if (Files.isRegularFile(out) && Files.size(out) == data.length) {
                return; // already extracted (and maybe in use by another game instance)
            }
            Path tmp = out.resolveSibling(out.getFileName() + ".tmp");
            Files.write(tmp, data);
            try {
                Files.move(tmp, out, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (IOException e) {
                Files.move(tmp, out, StandardCopyOption.REPLACE_EXISTING);
            }
        }
    }

    /**
     * Encodes a path the way libvosk expects it: UTF-8 on Linux/macOS, the ANSI code page on Windows
     * (Kaldi opens files with narrow-char APIs). Falls back to the 8.3 short name on Windows.
     *
     * @return null-terminated bytes, or {@code null} if the path cannot be represented
     */
    public static byte[] nativePath(Path path) {
        String s = path.toAbsolutePath().toString();
        Charset cs = StandardCharsets.UTF_8;
        if (isWindows()) {
            try {
                cs = Charset.forName(System.getProperty("sun.jnu.encoding", Charset.defaultCharset().name()));
            } catch (Exception e) {
                cs = Charset.defaultCharset();
            }
        }
        if (cs.newEncoder().canEncode(s)) {
            return terminate(s.getBytes(cs));
        }
        if (isWindows()) {
            String shortPath = windowsShortPath(s);
            if (shortPath != null && cs.newEncoder().canEncode(shortPath)) {
                return terminate(shortPath.getBytes(cs));
            }
        }
        return null;
    }

    private static String windowsShortPath(String longPath) {
        try {
            Kernel32 k32 = Native.load("kernel32", Kernel32.class);
            char[] buf = new char[1024];
            int n = k32.GetShortPathNameW(new WString(longPath), buf, buf.length);
            if (n > 0 && n < buf.length) {
                return new String(buf, 0, n);
            }
        } catch (Throwable ignored) {
        }
        return null;
    }

    private static byte[] terminate(byte[] b) {
        byte[] r = new byte[b.length + 1];
        System.arraycopy(b, 0, r, 0, b.length);
        return r;
    }

    static String str(Pointer p) {
        return p == null ? "" : p.getString(0, "UTF-8");
    }
}
