package net.micv.vosk;

import com.sun.jna.Pointer;

import java.io.IOException;

/**
 * Streaming recognizer. Feed 16-bit little-endian mono PCM; use from one thread at a time.
 * All result methods return the raw JSON produced by Vosk.
 */
public final class VoskRecognizer implements AutoCloseable {
    private final Pointer handle;
    private final float sampleRate;
    private boolean closed;

    public VoskRecognizer(VoskModel model, float sampleRate) throws IOException {
        Pointer p = VoskNative.lib().vosk_recognizer_new(model.handle, sampleRate);
        if (p == null) {
            throw new IOException("libvosk could not create a recognizer (" + sampleRate + " Hz)");
        }
        this.handle = p;
        this.sampleRate = sampleRate;
    }

    public float sampleRate() {
        return sampleRate;
    }

    /** @return true when Vosk detected the end of an utterance; call {@link #result()} then. */
    public boolean acceptWaveform(byte[] pcm, int length) {
        return VoskNative.lib().vosk_recognizer_accept_waveform(handle, pcm, length) == 1;
    }

    public String result() {
        return VoskNative.str(VoskNative.lib().vosk_recognizer_result(handle));
    }

    public String partialResult() {
        return VoskNative.str(VoskNative.lib().vosk_recognizer_partial_result(handle));
    }

    /** Flushes buffered audio and returns the last utterance. The recognizer can be reused afterwards. */
    public String finalResult() {
        return VoskNative.str(VoskNative.lib().vosk_recognizer_final_result(handle));
    }

    public void reset() {
        VoskNative.lib().vosk_recognizer_reset(handle);
    }

    @Override
    public void close() {
        if (!closed) {
            closed = true;
            VoskNative.lib().vosk_recognizer_free(handle);
        }
    }
}
