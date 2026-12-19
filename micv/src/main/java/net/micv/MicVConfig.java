package net.micv;

import net.minecraftforge.common.ForgeConfigSpec;

/** Client settings, stored in config/micv-client.toml. */
public final class MicVConfig {
    public enum AudioBackend { AUTO, OPENAL, JAVASOUND }

    public static final ForgeConfigSpec SPEC;

    public static final ForgeConfigSpec.BooleanValue PUSH_TO_TALK;
    public static final ForgeConfigSpec.BooleanValue AUTO_SEND;
    public static final ForgeConfigSpec.ConfigValue<String> LANGUAGE;
    public static final ForgeConfigSpec.ConfigValue<String> CUSTOM_MODEL;
    public static final ForgeConfigSpec.ConfigValue<String> MICROPHONE;
    public static final ForgeConfigSpec.EnumValue<AudioBackend> AUDIO_BACKEND;
    public static final ForgeConfigSpec.BooleanValue CAPITALIZE;
    public static final ForgeConfigSpec.BooleanValue SHOW_PARTIAL;
    public static final ForgeConfigSpec.IntValue MAX_RECORD_SECONDS;
    public static final ForgeConfigSpec.BooleanValue PRELOAD_MODEL;

    static {
        ForgeConfigSpec.Builder b = new ForgeConfigSpec.Builder();

        b.push("controls");
        PUSH_TO_TALK = b.comment(
                        "true: hold the key (V by default) while speaking, release to put the text in the chat.",
                        "false: press once to start, press again to stop.")
                .define("pushToTalk", true);
        AUTO_SEND = b.comment(
                        "false: open the chat with the recognized text so you can check/edit it and press Enter.",
                        "true: send the recognized text to the chat immediately.")
                .define("autoSend", false);
        MAX_RECORD_SECONDS = b.comment("Recording stops automatically after this many seconds.")
                .defineInRange("maxRecordSeconds", 60, 5, 300);
        b.pop();

        b.push("recognition");
        LANGUAGE = b.comment(
                        "Speech model to download and use: " + String.join(", ", ModelPresets.all().keySet()),
                        "ru / en / ... are small fast models (~40-130 MB).",
                        "en-large is more accurate (~128 MB). ru-large is the most accurate Russian model",
                        "but is ~1.8 GB and needs several GB of free RAM.")
                .define("language", "ru", o -> o instanceof String s && ModelPresets.has(s));
        CUSTOM_MODEL = b.comment(
                        "Optional: URL of any Vosk model .zip (https://alphacephei.com/vosk/models),",
                        "or a path to an already unpacked Vosk model folder. Overrides 'language' when set.")
                .define("customModel", "");
        CAPITALIZE = b.comment("Start the recognized text with a capital letter.")
                .define("capitalize", true);
        SHOW_PARTIAL = b.comment("Show the words on screen live while you speak.")
                .define("showPartial", true);
        PRELOAD_MODEL = b.comment("Load the speech model when the game starts, so the first press is instant.")
                .define("preloadModel", true);
        b.pop();

        b.push("audio");
        MICROPHONE = b.comment(
                        "Microphone name. Empty = system default.",
                        "Use the in-game command /micv mics to list them and /micv mic <number> to pick one.")
                .define("microphone", "");
        AUDIO_BACKEND = b.comment(
                        "AUTO: OpenAL (the sound library Minecraft already uses), falling back to Java Sound.")
                .defineEnum("audioBackend", AudioBackend.AUTO);
        b.pop();

        SPEC = b.build();
    }

    private MicVConfig() {
    }
}
