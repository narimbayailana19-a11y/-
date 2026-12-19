package net.micv;

import com.mojang.logging.LogUtils;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.fml.ModLoadingContext;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.config.ModConfig;
import net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext;
import net.minecraftforge.fml.loading.FMLEnvironment;
import org.slf4j.Logger;

/**
 * MicV — hold V, speak, and the recognized text appears in the chat.
 * Client-only: speech recognition runs locally with Vosk, nothing is sent to any server.
 */
@Mod(MicV.MOD_ID)
public final class MicV {
    public static final String MOD_ID = "micv";
    public static final Logger LOG = LogUtils.getLogger();

    public MicV() {
        ModLoadingContext.get().registerConfig(ModConfig.Type.CLIENT, MicVConfig.SPEC);
        if (FMLEnvironment.dist == Dist.CLIENT) {
            net.micv.client.ClientSetup.init(FMLJavaModLoadingContext.get().getModEventBus());
        }
    }
}
