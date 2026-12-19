package net.micv.vosk;

import com.sun.jna.Pointer;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/** A loaded Vosk acoustic + language model. Thread-safe; share it between recognizers. */
public final class VoskModel implements AutoCloseable {
    final Pointer handle;
    private final Path dir;
    private boolean closed;

    private VoskModel(Pointer handle, Path dir) {
        this.handle = handle;
        this.dir = dir;
    }

    public static VoskModel load(Path dir) throws IOException {
        if (!Files.isDirectory(dir)) {
            throw new IOException("Model folder does not exist: " + dir);
        }
        byte[] path = VoskNative.nativePath(dir);
        if (path == null) {
            throw new IOException("Model path contains characters libvosk cannot open: " + dir);
        }
        Pointer p = VoskNative.lib().vosk_model_new(path);
        if (p == null) {
            throw new IOException("libvosk could not load the model from " + dir);
        }
        return new VoskModel(p, dir);
    }

    public Path dir() {
        return dir;
    }

    @Override
    public synchronized void close() {
        if (!closed) {
            closed = true;
            VoskNative.lib().vosk_model_free(handle);
        }
    }
}
