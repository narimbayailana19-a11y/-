package net.micv.client.audio;

import net.micv.MicV;
import org.lwjgl.openal.AL10;
import org.lwjgl.openal.ALC10;
import org.lwjgl.openal.ALC11;
import org.lwjgl.openal.ALUtil;
import org.lwjgl.system.MemoryUtil;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;

/** Microphone capture through OpenAL Soft, which Minecraft already ships (LWJGL). Always 16 kHz mono. */
final class OpenALInput implements AudioInput {
    private static final int RATE = 16000;
    private static final int RING_SAMPLES = RATE; // 1 second device buffer

    private final long device;
    private final String name;
    private final ByteBuffer buffer;
    private boolean closed;

    OpenALInput(String wanted) throws IOException {
        String chosen = AudioInput.match(listDevices(), wanted);
        if (wanted != null && !wanted.isBlank() && chosen == null) {
            MicV.LOG.warn("Microphone '{}' not found, using the default one", wanted);
        }
        long dev = chosen != null
                ? ALC11.alcCaptureOpenDevice(chosen, RATE, AL10.AL_FORMAT_MONO16, RING_SAMPLES)
                : ALC11.alcCaptureOpenDevice((ByteBuffer) null, RATE, AL10.AL_FORMAT_MONO16, RING_SAMPLES);
        if (dev == MemoryUtil.NULL) {
            throw new IOException("OpenAL could not open the microphone" + (chosen != null ? " '" + chosen + "'" : ""));
        }
        this.device = dev;
        String n = chosen;
        if (n == null) {
            try {
                n = ALC10.alcGetString(dev, ALC11.ALC_CAPTURE_DEVICE_SPECIFIER);
            } catch (Throwable ignored) {
            }
        }
        this.name = n != null ? n : "default";
        this.buffer = MemoryUtil.memAlloc(RING_SAMPLES * 2);
        ALC11.alcCaptureStart(dev);
    }

    static List<String> listDevices() {
        List<String> list = ALUtil.getStringList(MemoryUtil.NULL, ALC11.ALC_CAPTURE_DEVICE_SPECIFIER);
        return list != null ? list : new ArrayList<>();
    }

    @Override
    public int sampleRate() {
        return RATE;
    }

    @Override
    public String deviceName() {
        return "OpenAL: " + name;
    }

    @Override
    public synchronized int read(byte[] out) {
        if (closed) {
            return 0;
        }
        int available = ALC10.alcGetInteger(device, ALC11.ALC_CAPTURE_SAMPLES);
        int samples = Math.min(Math.min(available, out.length / 2), RING_SAMPLES);
        if (samples <= 0) {
            return 0;
        }
        buffer.clear();
        ALC11.alcCaptureSamples(device, buffer, samples);
        int bytes = samples * 2;
        buffer.position(0).limit(bytes);
        buffer.get(out, 0, bytes);
        return bytes;
    }

    @Override
    public synchronized void close() {
        if (closed) {
            return;
        }
        closed = true;
        try {
            ALC11.alcCaptureStop(device);
        } finally {
            ALC11.alcCaptureCloseDevice(device);
            MemoryUtil.memFree(buffer);
        }
    }
}
