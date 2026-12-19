package net.micv.client.audio;

import net.micv.MicV;
import net.micv.MicVConfig.AudioBackend;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** A started microphone that delivers 16-bit little-endian mono PCM. */
public interface AudioInput extends AutoCloseable {

    int sampleRate();

    /** Human-readable device name (for /micv). */
    String deviceName();

    /**
     * Copies the audio captured so far into {@code buf}. Never blocks.
     *
     * @return number of bytes written (always even), 0 if nothing is available yet
     */
    int read(byte[] buf) throws IOException;

    @Override
    void close();

    static AudioInput open(AudioBackend backend, String device) throws IOException {
        IOException openAlError = null;
        if (backend != AudioBackend.JAVASOUND) {
            try {
                return new OpenALInput(device);
            } catch (Throwable t) {
                openAlError = t instanceof IOException io ? io : new IOException(t.toString(), t);
                if (backend == AudioBackend.OPENAL) {
                    throw openAlError;
                }
                MicV.LOG.warn("OpenAL microphone failed, trying Java Sound: {}", t.toString());
            }
        }
        try {
            return new JavaSoundInput(device);
        } catch (Throwable t) {
            IOException e = t instanceof IOException io ? io : new IOException(t.toString(), t);
            if (openAlError != null) {
                e.addSuppressed(openAlError);
            }
            throw e;
        }
    }

    static List<String> listDevices(AudioBackend backend) {
        List<String> names = new ArrayList<>();
        if (backend != AudioBackend.JAVASOUND) {
            try {
                names.addAll(OpenALInput.listDevices());
            } catch (Throwable t) {
                MicV.LOG.warn("Could not list OpenAL microphones", t);
            }
        }
        if (names.isEmpty() && backend != AudioBackend.OPENAL) {
            try {
                names.addAll(JavaSoundInput.listDevices());
            } catch (Throwable t) {
                MicV.LOG.warn("Could not list Java Sound microphones", t);
            }
        }
        return names;
    }

    /** Picks the configured device: exact name first, then a case-insensitive substring match. */
    static String match(List<String> available, String wanted) {
        if (wanted == null || wanted.isBlank()) {
            return null;
        }
        for (String n : available) {
            if (n.equals(wanted)) return n;
        }
        String w = wanted.toLowerCase();
        for (String n : available) {
            if (n.toLowerCase().contains(w) || w.contains(n.toLowerCase())) return n;
        }
        return null;
    }
}
