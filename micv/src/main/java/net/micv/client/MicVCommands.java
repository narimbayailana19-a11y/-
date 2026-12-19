package net.micv.client;

import com.mojang.brigadier.CommandDispatcher;
import com.mojang.brigadier.arguments.BoolArgumentType;
import com.mojang.brigadier.arguments.IntegerArgumentType;
import com.mojang.brigadier.arguments.StringArgumentType;
import net.micv.MicVConfig;
import net.micv.ModelPresets;
import net.micv.client.audio.AudioInput;
import net.minecraft.ChatFormatting;
import net.minecraft.client.Minecraft;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.commands.SharedSuggestionProvider;
import net.minecraft.network.chat.ClickEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.HoverEvent;
import net.minecraft.network.chat.MutableComponent;
import net.minecraft.network.chat.Style;

import java.util.List;

/** Client-side /micv command: status, microphone, language, modes. */
final class MicVCommands {
    private MicVCommands() {
    }

    static void register(CommandDispatcher<CommandSourceStack> d) {
        d.register(Commands.literal("micv")
                .executes(c -> status())
                .then(Commands.literal("mics").executes(c -> listMics()))
                .then(Commands.literal("mic")
                        .then(Commands.literal("default").executes(c -> setMic(0)))
                        .then(Commands.argument("number", IntegerArgumentType.integer(1))
                                .executes(c -> setMic(IntegerArgumentType.getInteger(c, "number")))))
                .then(Commands.literal("lang")
                        .then(Commands.argument("code", StringArgumentType.word())
                                .suggests((c, b) -> SharedSuggestionProvider.suggest(ModelPresets.all().keySet(), b))
                                .executes(c -> setLanguage(StringArgumentType.getString(c, "code")))))
                .then(Commands.literal("autosend")
                        .then(Commands.argument("enabled", BoolArgumentType.bool())
                                .executes(c -> setAutoSend(BoolArgumentType.getBool(c, "enabled")))))
                .then(Commands.literal("mode")
                        .then(Commands.literal("hold").executes(c -> setPushToTalk(true)))
                        .then(Commands.literal("toggle").executes(c -> setPushToTalk(false))))
                .then(Commands.literal("reload").executes(c -> reload())));
    }

    private static void say(Component c) {
        Minecraft.getInstance().gui.getChat().addMessage(
                Component.literal("[MicV] ").withStyle(ChatFormatting.AQUA).append(c));
    }

    private static int status() {
        String mic = MicVConfig.MICROPHONE.get();
        say(Component.translatable("micv.cmd.status",
                ClientSetup.keyName(),
                Component.literal(MicVConfig.CUSTOM_MODEL.get().isBlank() ? MicVConfig.LANGUAGE.get() : MicVConfig.CUSTOM_MODEL.get()),
                Component.literal(mic.isBlank() ? "default" : mic),
                Component.translatable(MicVConfig.PUSH_TO_TALK.get() ? "micv.cmd.mode.hold" : "micv.cmd.mode.toggle"),
                Component.literal(String.valueOf(MicVConfig.AUTO_SEND.get()))));
        say(Component.literal(SpeechController.get().statusLine()).withStyle(ChatFormatting.GRAY));
        say(Component.translatable("micv.cmd.help").withStyle(ChatFormatting.GRAY));
        return 1;
    }

    private static int listMics() {
        List<String> mics = AudioInput.listDevices(MicVConfig.AUDIO_BACKEND.get());
        if (mics.isEmpty()) {
            say(Component.translatable("micv.cmd.no_mics"));
            return 0;
        }
        say(Component.translatable("micv.cmd.mics"));
        String current = MicVConfig.MICROPHONE.get();
        for (int i = 0; i < mics.size(); i++) {
            String name = mics.get(i);
            String cmd = "/micv mic " + (i + 1);
            MutableComponent line = Component.literal("  " + (i + 1) + ". " + name)
                    .withStyle(Style.EMPTY
                            .withColor(name.equals(current) ? ChatFormatting.GREEN : ChatFormatting.WHITE)
                            .withClickEvent(new ClickEvent(ClickEvent.Action.RUN_COMMAND, cmd))
                            .withHoverEvent(new HoverEvent(HoverEvent.Action.SHOW_TEXT, Component.literal(cmd))));
            say(line);
        }
        say(Component.translatable("micv.cmd.mics_hint").withStyle(ChatFormatting.GRAY));
        return 1;
    }

    private static int setMic(int number) {
        if (number == 0) {
            MicVConfig.MICROPHONE.set("");
            MicVConfig.SPEC.save();
            say(Component.translatable("micv.cmd.mic_set", "default"));
            return 1;
        }
        List<String> mics = AudioInput.listDevices(MicVConfig.AUDIO_BACKEND.get());
        if (number > mics.size()) {
            say(Component.translatable("micv.cmd.no_such_mic", number));
            return 0;
        }
        MicVConfig.MICROPHONE.set(mics.get(number - 1));
        MicVConfig.SPEC.save();
        say(Component.translatable("micv.cmd.mic_set", mics.get(number - 1)));
        return 1;
    }

    private static int setLanguage(String code) {
        if (!ModelPresets.has(code)) {
            say(Component.translatable("micv.cmd.bad_lang", String.join(", ", ModelPresets.all().keySet())));
            return 0;
        }
        MicVConfig.LANGUAGE.set(code);
        MicVConfig.CUSTOM_MODEL.set("");
        MicVConfig.SPEC.save();
        say(Component.translatable("micv.cmd.lang_set", code));
        SpeechController.get().prepareModel(true);
        return 1;
    }

    private static int setAutoSend(boolean enabled) {
        MicVConfig.AUTO_SEND.set(enabled);
        MicVConfig.SPEC.save();
        say(Component.translatable(enabled ? "micv.cmd.autosend_on" : "micv.cmd.autosend_off"));
        return 1;
    }

    private static int setPushToTalk(boolean hold) {
        MicVConfig.PUSH_TO_TALK.set(hold);
        MicVConfig.SPEC.save();
        say(Component.translatable("micv.cmd.mode_set",
                Component.translatable(hold ? "micv.cmd.mode.hold" : "micv.cmd.mode.toggle")));
        return 1;
    }

    private static int reload() {
        SpeechController.get().reloadModel();
        say(Component.translatable("micv.cmd.reloading"));
        return 1;
    }
}
