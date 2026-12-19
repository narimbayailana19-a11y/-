package net.micv.client;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.micv.MicV;
import net.micv.MicVConfig;
import net.micv.client.audio.AudioInput;
import net.micv.vosk.VoskModel;
import net.micv.vosk.VoskNative;
import net.micv.vosk.VoskRecognizer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.ChatScreen;
import net.minecraft.network.chat.Component;
import net.minecraftforge.fml.ModList;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Owns the speech model and the recording sessions.
 * Main thread: start/stop/tick/deliver. Worker thread: natives + model. Audio thread: capture + recognition.
 */
public final class SpeechController {
    private static final SpeechController INSTANCE = new SpeechController();
    private static final int CHAT_LIMIT = 256;

    public static SpeechController get() {
        return INSTANCE;
    }

    private final ExecutorService worker = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "MicV-Worker");
        t.setDaemon(true);
        return t;
    });

    private ModelManager manager;

    // model state (written by the worker thread)
    private volatile VoskModel model;
    private volatile String modelSource;
    private volatile boolean modelBusy;
    private volatile boolean downloading;
    private volatile long downloadDone;
    private volatile long downloadTotal = -1;
    private volatile String busySource = "";

    private VoskRecognizer cachedRecognizer;
    private VoskModel cachedRecognizerModel;

    // current recording
    private volatile Session session;

    // one-line message under the HUD
    private volatile Component message;
    private volatile long messageUntil;

    private SpeechController() {
    }

    // ------------------------------------------------------------------ setup

    public void init(Path gameDir) {
        manager = new ModelManager(ModelManager.chooseRoot(gameDir));
        MicV.LOG.info("MicV data folder: {}", manager.root());
        if (MicVConfig.PRELOAD_MODEL.get() && manager.findInstalled(ModelManager.currentSource()) != null) {
            prepareModel(false);
        }
    }

    private void ensureNatives() throws IOException {
        if (VoskNative.isLoaded()) {
            return;
        }
        VoskNative.load(manager.nativesDir(), SpeechController::openNative);
        MicV.LOG.info("libvosk loaded ({})", VoskNative.platformFolder());
    }

    private static InputStream openNative(String relative) throws IOException {
        try {
            Path p = ModList.get().getModFileById(MicV.MOD_ID).getFile().findResource("micv_natives", relative);
            if (Files.isRegularFile(p)) {
                return Files.newInputStream(p);
            }
        } catch (Throwable ignored) {
        }
        InputStream in = MicV.class.getResourceAsStream("/micv_natives/" + relative);
        if (in == null) {
            in = MicV.class.getClassLoader().getResourceAsStream("micv_natives/" + relative);
        }
        return in;
    }

    /** Makes sure the configured model is loaded; downloads it first if needed. Asynchronous. */
    public synchronized void prepareModel(boolean announce) {
        String source = ModelManager.currentSource();
        if (modelBusy || (model != null && source.equals(modelSource))) {
            return;
        }
        modelBusy = true;
        busySource = ModelManager.displayName(source);
        worker.submit(() -> loadModel(source, announce));
    }

    private void loadModel(String source, boolean announce) {
        try {
            ensureNatives();
            Path dir = manager.findInstalled(source);
            if (dir == null) {
                if (!ModelManager.isUrl(source)) {
                    throw new IOException("folder is not a Vosk model: " + source);
                }
                downloadDone = 0;
                downloadTotal = -1;
                downloading = true;
                dir = manager.download(source, (done, total) -> {
                    downloadDone = done;
                    downloadTotal = total;
                });
                downloading = false;
                announce = true;
            }
            long t = System.currentTimeMillis();
            VoskModel loaded = VoskModel.load(dir);
            MicV.LOG.info("Speech model {} loaded in {} ms", dir.getFileName(), System.currentTimeMillis() - t);

            VoskModel old;
            synchronized (this) {
                old = model;
                model = loaded;
                modelSource = source;
                dropCachedRecognizer();
            }
            if (old != null) {
                old.close();
            }
            releaseRecognizer(new VoskRecognizer(loaded, 16000f), loaded); // warm up: first press is instant
            if (announce) {
                showMessage(Component.translatable("micv.msg.model_ready", ClientSetup.keyName()), 6000);
            }
        } catch (Throwable e) {
            MicV.LOG.error("Could not prepare the speech model", e);
            showMessage(Component.translatable("micv.msg.model_error", describe(e)), 10000);
        } finally {
            downloading = false;
            modelBusy = false;
        }
    }

    private synchronized VoskRecognizer acquireRecognizer(VoskModel m, int rate) throws IOException {
        VoskRecognizer r = cachedRecognizer;
        if (r != null && cachedRecognizerModel == m && r.sampleRate() == rate) {
            cachedRecognizer = null;
            r.reset();
            return r;
        }
        return new VoskRecognizer(m, rate);
    }

    private synchronized void releaseRecognizer(VoskRecognizer r, VoskModel m) {
        if (model == m && cachedRecognizer == null) {
            cachedRecognizer = r;
            cachedRecognizerModel = m;
        } else {
            r.close();
        }
    }

    private void dropCachedRecognizer() {
        if (cachedRecognizer != null) {
            cachedRecognizer.close();
            cachedRecognizer = null;
            cachedRecognizerModel = null;
        }
    }

    // ------------------------------------------------------------------ recording (main thread)

    public boolean isRecording() {
        Session s = session;
        return s != null && !s.stopRequested;
    }

    public void toggle() {
        if (isRecording()) {
            stopRecording();
        } else {
            startRecording();
        }
    }

    public void startRecording() {
        if (session != null || manager == null) {
            return;
        }
        String source = ModelManager.currentSource();
        if (model == null || !source.equals(modelSource)) {
            prepareModel(false);
        }
        // No model yet: it is being downloaded (the HUD shows the progress) or it failed (error on screen).
        // If it is only being read from disk, record anyway: the audio is recognized as soon as it is ready.
        if (model == null && (downloading || !modelBusy || manager.findInstalled(source) == null)) {
            return;
        }
        AudioInput input;
        try {
            input = AudioInput.open(MicVConfig.AUDIO_BACKEND.get(), MicVConfig.MICROPHONE.get());
        } catch (Throwable e) {
            MicV.LOG.error("Could not open the microphone", e);
            showMessage(Component.translatable("micv.msg.mic_error", describe(e)), 8000);
            return;
        }
        message = null;
        Session s = new Session(input);
        session = s;
        Thread t = new Thread(s, "MicV-Audio");
        t.setDaemon(true);
        t.start();
    }

    public void stopRecording() {
        Session s = session;
        if (s != null) {
            s.stopRequested = true;
        }
    }

    public void cancel() {
        Session s = session;
        if (s != null) {
            s.cancelled = true;
            s.stopRequested = true;
        }
    }

    /** Called every client tick. */
    public void tick() {
        Session s = session;
        if (s != null && !s.stopRequested
                && System.currentTimeMillis() - s.startedAt > MicVConfig.MAX_RECORD_SECONDS.get() * 1000L) {
            s.stopRequested = true;
        }
    }

    private void deliver(Session s, String text) {
        if (session == s) {
            session = null;
        }
        Minecraft mc = Minecraft.getInstance();
        if (s.cancelled || s.reported || mc.player == null) {
            return;
        }
        if (text.isEmpty()) {
            showMessage(Component.translatable(s.peak == 0 ? "micv.msg.no_audio" : "micv.msg.nothing"), 4000);
            return;
        }
        if (text.length() > CHAT_LIMIT) {
            text = text.substring(0, CHAT_LIMIT);
        }
        if (mc.screen == null && MicVConfig.AUTO_SEND.get()) {
            mc.gui.getChat().addRecentChat(text);
            mc.player.connection.sendChat(text);
        } else if (mc.screen == null) {
            mc.setScreen(new ChatScreen(text));
        } else if (mc.screen instanceof ChatScreen chat) {
            // the chat is already open: type the words into its input line (leading spaces are trimmed on send)
            for (char ch : (" " + text).toCharArray()) {
                chat.charTyped(ch, 0);
            }
        } else {
            mc.keyboardHandler.setClipboard(text);
            showMessage(Component.translatable("micv.msg.copied", text), 5000);
        }
    }

    // ------------------------------------------------------------------ HUD state

    public enum Phase { IDLE, DOWNLOADING, LOADING, RECORDING, FINISHING }

    public Phase phase() {
        Session s = session;
        if (s != null) {
            return s.stopRequested ? Phase.FINISHING : Phase.RECORDING;
        }
        if (downloading) return Phase.DOWNLOADING;
        if (modelBusy) return Phase.LOADING;
        return Phase.IDLE;
    }

    /** Text recognized so far in the current recording. */
    public String liveText() {
        Session s = session;
        if (s == null) {
            return "";
        }
        String committed = s.committedView;
        String partial = s.partial;
        return postProcess(committed.isEmpty() ? partial : committed + " " + partial);
    }

    public float level() {
        Session s = session;
        return s == null ? 0f : s.level;
    }

    public long recordingMillis() {
        Session s = session;
        return s == null ? 0 : System.currentTimeMillis() - s.startedAt;
    }

    public boolean waitingForModel() {
        Session s = session;
        return s != null && s.recognizer == null;
    }

    public long downloadDone() {
        return downloadDone;
    }

    public long downloadTotal() {
        return downloadTotal;
    }

    public String busyModelName() {
        return busySource;
    }

    public Component message() {
        return System.currentTimeMillis() < messageUntil ? message : null;
    }

    public void showMessage(Component text, long millis) {
        message = text;
        messageUntil = System.currentTimeMillis() + millis;
    }

    public String statusLine() {
        String state;
        if (model != null) state = "ready: " + ModelManager.displayName(modelSource);
        else if (downloading) state = "downloading " + busySource;
        else if (modelBusy) state = "loading " + busySource;
        else state = "not loaded";
        return state + (manager != null ? " | folder: " + manager.root() : "");
    }

    public void reloadModel() {
        synchronized (this) {
            modelSource = null; // forces prepareModel to load again
        }
        prepareModel(true);
    }

    // ------------------------------------------------------------------ helpers

    static String postProcess(String raw) {
        String s = raw.replace("[unk]", " ").replaceAll("\\s+", " ").trim();
        if (s.isEmpty()) {
            return s;
        }
        if (MicVConfig.CAPITALIZE.get()) {
            s = s.substring(0, 1).toUpperCase(Locale.ROOT) + s.substring(1);
        }
        return s;
    }

    private static String field(String json, String key) {
        try {
            JsonObject o = JsonParser.parseString(json).getAsJsonObject();
            JsonElement e = o.get(key);
            return e == null ? "" : e.getAsString().trim();
        } catch (Exception e) {
            return "";
        }
    }

    private static String describe(Throwable e) {
        Throwable root = e;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        String msg = root.getMessage();
        return msg == null || msg.isBlank() ? root.getClass().getSimpleName() : msg;
    }

    // ------------------------------------------------------------------ audio thread

    private final class Session implements Runnable {
        final AudioInput input;
        final long startedAt = System.currentTimeMillis();
        final List<byte[]> backlog = new ArrayList<>();
        final StringBuilder committed = new StringBuilder();

        volatile boolean stopRequested;
        volatile boolean cancelled;
        volatile boolean reported; // an error message is already on screen
        volatile String committedView = "";
        volatile String partial = "";
        volatile float level;
        volatile int peak;
        volatile VoskRecognizer recognizer;
        VoskModel recognizerModel;

        Session(AudioInput input) {
            this.input = input;
        }

        @Override
        public void run() {
            String text = "";
            try {
                // ~40 ms chunks keep the live text responsive
                byte[] buf = new byte[Math.max(640, input.sampleRate() / 25 * 2)];
                while (!stopRequested) {
                    int n = input.read(buf);
                    if (n > 0) {
                        process(buf, n);
                    } else {
                        Thread.sleep(8);
                    }
                }
                int n;
                while ((n = input.read(buf)) > 0) { // what was captured right before the key was released
                    process(buf, n);
                }
                input.close();
                if (!cancelled) {
                    text = finish();
                }
            } catch (Throwable e) {
                MicV.LOG.error("Speech recognition failed", e);
                showMessage(Component.translatable("micv.msg.model_error", describe(e)), 8000);
                reported = true;
            } finally {
                input.close();
                VoskRecognizer r = recognizer;
                if (r != null) {
                    recognizer = null;
                    releaseRecognizer(r, recognizerModel);
                }
            }
            String result = text;
            Minecraft.getInstance().execute(() -> deliver(this, result));
        }

        private void process(byte[] buf, int n) throws IOException {
            measure(buf, n);
            if (recognizer == null && !attachRecognizer()) {
                backlog.add(Arrays.copyOf(buf, n));
                return;
            }
            feed(buf, n);
        }

        private boolean attachRecognizer() throws IOException {
            VoskModel m = model;
            if (m == null) {
                return false;
            }
            recognizerModel = m;
            recognizer = acquireRecognizer(m, input.sampleRate());
            for (byte[] b : backlog) {
                feed(b, b.length);
            }
            backlog.clear();
            return true;
        }

        private void feed(byte[] buf, int n) {
            VoskRecognizer r = recognizer;
            if (r.acceptWaveform(buf, n)) {
                commit(field(r.result(), "text"));
                partial = "";
            } else if (MicVConfig.SHOW_PARTIAL.get()) {
                partial = field(r.partialResult(), "partial");
            }
        }

        private void commit(String words) {
            if (words.isEmpty()) {
                return;
            }
            if (committed.length() > 0) {
                committed.append(' ');
            }
            committed.append(words);
            committedView = committed.toString();
        }

        private String finish() throws Exception {
            if (recognizer == null) {
                // the model was still loading while the player talked: wait for it a little
                long deadline = System.currentTimeMillis() + 20000;
                while (model == null && modelBusy && !downloading && System.currentTimeMillis() < deadline) {
                    Thread.sleep(50);
                }
                if (!attachRecognizer()) {
                    showMessage(Component.translatable("micv.msg.model_not_ready"), 5000);
                    reported = true;
                    return "";
                }
            }
            commit(field(recognizer.finalResult(), "text"));
            partial = "";
            return postProcess(committed.toString());
        }

        private void measure(byte[] buf, int n) {
            long sum = 0;
            int max = peak;
            for (int i = 0; i + 1 < n; i += 2) {
                int v = (short) ((buf[i] & 0xFF) | (buf[i + 1] << 8));
                sum += (long) v * v;
                int a = Math.abs(v);
                if (a > max) max = a;
            }
            peak = max;
            double rms = Math.sqrt(sum / (double) Math.max(1, n / 2)) / 32768.0;
            float l = (float) Math.min(1.0, Math.sqrt(rms) * 2.0);
            level = Math.max(l, level * 0.8f);
        }
    }
}
