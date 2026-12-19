package net.micv.client;

import com.mojang.blaze3d.platform.InputConstants;
import net.micv.MicVConfig;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;
import net.minecraftforge.client.event.ClientPlayerNetworkEvent;
import net.minecraftforge.client.event.InputEvent;
import net.minecraftforge.client.event.RegisterClientCommandsEvent;
import net.minecraftforge.client.event.RegisterGuiOverlaysEvent;
import net.minecraftforge.client.event.RegisterKeyMappingsEvent;
import net.minecraftforge.client.settings.KeyConflictContext;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.event.TickEvent;
import net.minecraftforge.eventbus.api.IEventBus;
import net.minecraftforge.fml.event.lifecycle.FMLClientSetupEvent;
import net.minecraftforge.fml.loading.FMLPaths;
import org.lwjgl.glfw.GLFW;

/** Registers the V key, the HUD, the /micv command and the event listeners. */
public final class ClientSetup {
    public static final KeyMapping TALK_KEY = new KeyMapping(
            "key.micv.talk",
            KeyConflictContext.IN_GAME,
            InputConstants.Type.KEYSYM,
            GLFW.GLFW_KEY_V,
            "key.categories.micv");

    private static boolean wasDown;

    private ClientSetup() {
    }

    public static void init(IEventBus modBus) {
        modBus.addListener(ClientSetup::onRegisterKeys);
        modBus.addListener(ClientSetup::onRegisterOverlays);
        modBus.addListener(ClientSetup::onClientSetup);
        MinecraftForge.EVENT_BUS.addListener(ClientSetup::onClientTick);
        MinecraftForge.EVENT_BUS.addListener(ClientSetup::onKey);
        MinecraftForge.EVENT_BUS.addListener(ClientSetup::onMouse);
        MinecraftForge.EVENT_BUS.addListener(ClientSetup::onRegisterCommands);
        MinecraftForge.EVENT_BUS.addListener(ClientSetup::onLogout);
    }

    public static Component keyName() {
        return TALK_KEY.getTranslatedKeyMessage();
    }

    private static void onRegisterKeys(RegisterKeyMappingsEvent event) {
        event.register(TALK_KEY);
    }

    private static void onRegisterOverlays(RegisterGuiOverlaysEvent event) {
        event.registerAboveAll("speech", HudOverlay::render);
    }

    private static void onClientSetup(FMLClientSetupEvent event) {
        SpeechController.get().init(FMLPaths.GAMEDIR.get());
    }

    private static void onClientTick(TickEvent.ClientTickEvent event) {
        if (event.phase == TickEvent.Phase.END) {
            SpeechController.get().tick();
            update(true);
        }
    }

    // Key/mouse events react on the exact frame the key goes up or down; the tick is a safety net.
    private static void onKey(InputEvent.Key event) {
        update(false);
    }

    private static void onMouse(InputEvent.MouseButton.Post event) {
        update(false);
    }

    private static void onRegisterCommands(RegisterClientCommandsEvent event) {
        MicVCommands.register(event.getDispatcher());
    }

    private static void onLogout(ClientPlayerNetworkEvent.LoggingOut event) {
        SpeechController.get().cancel();
        wasDown = false;
    }

    private static void update(boolean tick) {
        Minecraft mc = Minecraft.getInstance();
        SpeechController controller = SpeechController.get();
        boolean inGame = mc.player != null && mc.screen == null;

        if (MicVConfig.PUSH_TO_TALK.get()) {
            if (tick) {
                while (TALK_KEY.consumeClick()) {
                    // presses are handled through isDown()
                }
            }
            boolean down = inGame && TALK_KEY.isDown();
            if (down && !wasDown) {
                controller.startRecording();
            } else if (!down && wasDown) {
                controller.stopRecording();
            }
            wasDown = down;
        } else if (tick) {
            while (TALK_KEY.consumeClick()) {
                if (inGame) {
                    controller.toggle();
                }
            }
            if (!inGame && controller.isRecording()) {
                controller.stopRecording();
            }
        }
    }
}
