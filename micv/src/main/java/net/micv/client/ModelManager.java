package net.micv.client;

import net.micv.MicV;
import net.micv.MicVConfig;
import net.micv.ModelPresets;
import net.micv.vosk.VoskNative;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Finds, downloads and unpacks Vosk models; picks a folder libvosk can open. */
public final class ModelManager {
    public static final String VOSK_VERSION = "0.3.45";

    public interface Progress {
        void update(long done, long total);
    }

    private final Path root;

    public ModelManager(Path root) {
        this.root = root;
    }

    public Path root() {
        return root;
    }

    public Path modelsDir() {
        return root.resolve("models");
    }

    public Path nativesDir() {
        return root.resolve("natives").resolve(VOSK_VERSION);
    }

    /**
     * Uses {@code <game dir>/micv} unless libvosk could not open that path (Windows user names with
     * characters outside the system code page); then falls back to an ASCII-only location.
     */
    public static Path chooseRoot(Path gameDir) {
        List<Path> candidates = new ArrayList<>();
        candidates.add(gameDir.resolve("micv"));
        if (VoskNative.isWindows()) {
            addEnv(candidates, "ProgramData");
            addEnv(candidates, "PUBLIC");
            addEnv(candidates, "SystemDrive");
        }
        for (Path c : candidates) {
            try {
                Files.createDirectories(c);
                if (VoskNative.nativePath(c) != null && Files.isWritable(c)) {
                    return c.toAbsolutePath();
                }
            } catch (Exception ignored) {
            }
        }
        return candidates.get(0).toAbsolutePath();
    }

    private static void addEnv(List<Path> out, String var) {
        String v = System.getenv(var);
        if (v != null && !v.isBlank()) {
            Path base = Paths.get(v.endsWith(":") ? v + "\\" : v);
            out.add(base.resolve("micv"));
        }
    }

    /** What the config asks for: a model URL or a local folder. */
    public static String currentSource() {
        String custom = MicVConfig.CUSTOM_MODEL.get().trim();
        if (!custom.isEmpty()) {
            return custom;
        }
        return ModelPresets.url(MicVConfig.LANGUAGE.get());
    }

    public static boolean isUrl(String source) {
        String s = source.toLowerCase();
        return s.startsWith("http://") || s.startsWith("https://");
    }

    /** Short name for messages, e.g. "vosk-model-small-ru-0.22". */
    public static String displayName(String source) {
        String s = source.replace('\\', '/');
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        int q = s.indexOf('?');
        if (q >= 0) s = s.substring(0, q);
        s = s.substring(s.lastIndexOf('/') + 1);
        if (s.toLowerCase().endsWith(".zip")) s = s.substring(0, s.length() - 4);
        return s.isEmpty() ? "model" : s;
    }

    /** @return the model folder if it is already on disk, otherwise null */
    public Path findInstalled(String source) {
        if (!isUrl(source)) {
            Path p = Paths.get(source);
            return isModelDir(p) ? p : null;
        }
        Path dir = modelsDir().resolve(safeName(displayName(source)));
        return isModelDir(dir) ? dir : null;
    }

    static boolean isModelDir(Path dir) {
        return Files.isDirectory(dir)
                && (Files.isDirectory(dir.resolve("am")) || Files.isRegularFile(dir.resolve("final.mdl")))
                && (Files.isDirectory(dir.resolve("conf")) || Files.isDirectory(dir.resolve("graph")));
    }

    private static String safeName(String name) {
        return name.replaceAll("[^A-Za-z0-9._-]", "_");
    }

    /** Downloads and unpacks the model zip. Blocking; call from a worker thread. */
    public Path download(String url, Progress progress) throws IOException, InterruptedException {
        String name = safeName(displayName(url));
        Path models = modelsDir();
        Files.createDirectories(models);
        Path part = models.resolve(name + ".zip.part");
        Path staging = models.resolve(".unpack-" + name);
        Path target = models.resolve(name);

        HttpClient client = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NORMAL)
                .connectTimeout(Duration.ofSeconds(20))
                .build();
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .header("User-Agent", "MicV-Minecraft-mod")
                .GET()
                .build();
        HttpResponse<InputStream> response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
        if (response.statusCode() != 200) {
            response.body().close();
            throw new IOException("HTTP " + response.statusCode() + " for " + url);
        }
        long total = response.headers().firstValueAsLong("Content-Length").orElse(-1L);
        try (InputStream in = response.body(); OutputStream out = Files.newOutputStream(part)) {
            byte[] buf = new byte[64 * 1024];
            long done = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                done += n;
                progress.update(done, total);
                if (Thread.currentThread().isInterrupted()) {
                    throw new InterruptedException();
                }
            }
        }

        deleteRecursively(staging);
        unzip(part, staging);
        Files.deleteIfExists(part);

        Path unpacked = staging;
        if (!isModelDir(staging)) {
            unpacked = null;
            try (DirectoryStream<Path> ds = Files.newDirectoryStream(staging)) {
                for (Path p : ds) {
                    if (isModelDir(p)) {
                        unpacked = p;
                        break;
                    }
                }
            }
        }
        if (unpacked == null) {
            deleteRecursively(staging);
            throw new IOException("The downloaded archive does not contain a Vosk model");
        }
        deleteRecursively(target);
        Files.move(unpacked, target, StandardCopyOption.REPLACE_EXISTING);
        deleteRecursively(staging);
        MicV.LOG.info("Speech model installed to {}", target);
        return target;
    }

    private static void unzip(Path zip, Path dest) throws IOException {
        Files.createDirectories(dest);
        Path base = dest.toAbsolutePath().normalize();
        try (ZipInputStream zin = new ZipInputStream(Files.newInputStream(zip))) {
            ZipEntry e;
            while ((e = zin.getNextEntry()) != null) {
                Path out = base.resolve(e.getName()).normalize();
                if (!out.startsWith(base)) {
                    throw new IOException("Bad entry in archive: " + e.getName());
                }
                if (e.isDirectory()) {
                    Files.createDirectories(out);
                } else {
                    Files.createDirectories(out.getParent());
                    Files.copy(zin, out, StandardCopyOption.REPLACE_EXISTING);
                }
            }
        }
    }

    static void deleteRecursively(Path p) throws IOException {
        if (!Files.exists(p)) {
            return;
        }
        try (Stream<Path> walk = Files.walk(p)) {
            for (Path x : walk.sorted(Comparator.reverseOrder()).toList()) {
                Files.deleteIfExists(x);
            }
        }
    }
}
