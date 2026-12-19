package net.micv.client.audio;

import javax.sound.sampled.AudioFormat;
import javax.sound.sampled.AudioSystem;
import javax.sound.sampled.DataLine;
import javax.sound.sampled.Line;
import javax.sound.sampled.Mixer;
import javax.sound.sampled.TargetDataLine;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** Fallback microphone capture through javax.sound. Vosk resamples 44.1/48 kHz input itself. */
final class JavaSoundInput implements AudioInput {
    private static final float[] RATES = {16000f, 48000f, 44100f};

    private final TargetDataLine line;
    private final int rate;
    private final String name;
    private boolean closed;

    JavaSoundInput(String wanted) throws IOException {
        Mixer.Info mixerInfo = null;
        String chosen = AudioInput.match(listDevices(), wanted);
        if (chosen != null) {
            for (Mixer.Info info : AudioSystem.getMixerInfo()) {
                if (info.getName().equals(chosen)) {
                    mixerInfo = info;
                    break;
                }
            }
        }
        Exception last = null;
        TargetDataLine opened = null;
        int openedRate = 0;
        for (float r : RATES) {
            AudioFormat format = new AudioFormat(r, 16, 1, true, false);
            DataLine.Info lineInfo = new DataLine.Info(TargetDataLine.class, format);
            TargetDataLine l = null;
            try {
                l = (TargetDataLine) (mixerInfo != null
                        ? AudioSystem.getMixer(mixerInfo).getLine(lineInfo)
                        : AudioSystem.getLine(lineInfo));
                l.open(format, (int) r); // ~0.5 s buffer
                l.start();
                opened = l;
                openedRate = (int) r;
                break;
            } catch (Exception e) {
                last = e;
                if (l != null) {
                    try {
                        l.close();
                    } catch (Exception ignored) {
                    }
                }
            }
        }
        if (opened == null) {
            throw new IOException("Java Sound could not open the microphone: " + (last != null ? last.getMessage() : "?"), last);
        }
        this.line = opened;
        this.rate = openedRate;
        this.name = mixerInfo != null ? mixerInfo.getName() : "default";
    }

    static List<String> listDevices() {
        List<String> names = new ArrayList<>();
        Line.Info target = new Line.Info(TargetDataLine.class);
        for (Mixer.Info info : AudioSystem.getMixerInfo()) {
            try {
                if (AudioSystem.getMixer(info).isLineSupported(target)) {
                    names.add(info.getName());
                }
            } catch (Exception ignored) {
            }
        }
        return names;
    }

    @Override
    public int sampleRate() {
        return rate;
    }

    @Override
    public String deviceName() {
        return "Java Sound: " + name;
    }

    @Override
    public synchronized int read(byte[] buf) {
        if (closed) {
            return 0;
        }
        int n = Math.min(line.available(), buf.length) & ~1;
        if (n <= 0) {
            return 0;
        }
        return line.read(buf, 0, n) & ~1;
    }

    @Override
    public synchronized void close() {
        if (closed) {
            return;
        }
        closed = true;
        try {
            line.stop();
        } finally {
            line.close();
        }
    }
}
