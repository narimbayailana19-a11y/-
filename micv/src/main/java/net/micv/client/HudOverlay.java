package net.micv.client;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import net.minecraft.util.FormattedCharSequence;
import net.minecraftforge.client.gui.overlay.ForgeGui;

import java.util.List;
import java.util.Locale;

/** The small "Listening…" panel above the hotbar with a level meter and the live text. */
final class HudOverlay {
    private static final int PAD = 6;
    private static final int LINE = 10;
    private static final int MAX_TEXT_LINES = 3;
    private static final int BG = 0xB0101014;
    private static final int BORDER = 0x60FFFFFF;

    private HudOverlay() {
    }

    static void render(ForgeGui gui, GuiGraphics g, float partialTick, int width, int height) {
        Minecraft mc = Minecraft.getInstance();
        if (mc.player == null) {
            return;
        }
        SpeechController c = SpeechController.get();
        Font font = mc.font;
        int bottom = height - 72;
        int maxWidth = Math.min(width - 20, 320);

        switch (c.phase()) {
            case RECORDING, FINISHING -> bottom = drawRecording(g, font, c, width, bottom, maxWidth);
            case DOWNLOADING -> bottom = drawDownload(g, font, c, width, bottom, maxWidth);
            case LOADING -> bottom = drawSimple(g, font, Component.translatable("micv.hud.loading"), 0xFFFFD866, width, bottom, maxWidth);
            default -> {
            }
        }

        Component msg = c.message();
        if (msg != null) {
            drawSimple(g, font, msg, 0xFFFFFFFF, width, bottom, maxWidth);
        }
    }

    private static int drawRecording(GuiGraphics g, Font font, SpeechController c, int width, int bottom, int maxWidth) {
        boolean finishing = c.phase() == SpeechController.Phase.FINISHING;
        Component title = Component.translatable(finishing ? "micv.hud.processing" : "micv.hud.listening");
        long ms = c.recordingMillis();
        String timer = String.format(Locale.ROOT, "%d:%02d", ms / 60000, (ms / 1000) % 60);

        String live = c.liveText();
        Component body;
        int bodyColor;
        if (!live.isEmpty()) {
            body = Component.literal(live);
            bodyColor = 0xFFFFFFFF;
        } else if (c.waitingForModel()) {
            body = Component.translatable("micv.hud.loading");
            bodyColor = 0xFFFFD866;
        } else {
            body = Component.translatable(net.micv.MicVConfig.PUSH_TO_TALK.get() ? "micv.hud.release" : "micv.hud.toggle_hint",
                    ClientSetup.keyName());
            bodyColor = 0xFF9A9AA8;
        }

        int innerMax = maxWidth - PAD * 2;
        List<FormattedCharSequence> lines = font.split(body, innerMax);
        if (lines.size() > MAX_TEXT_LINES) {
            lines = lines.subList(lines.size() - MAX_TEXT_LINES, lines.size()); // keep the newest words
        }
        int contentWidth = Math.max(160, 14 + font.width(title) + 12 + font.width(timer));
        for (FormattedCharSequence l : lines) {
            contentWidth = Math.max(contentWidth, font.width(l));
        }
        int w = Math.min(maxWidth, contentWidth + PAD * 2);
        int h = PAD + LINE + 6 + lines.size() * LINE + PAD - 2;
        int x = (width - w) / 2;
        int y = bottom - h;
        panel(g, x, y, w, h);

        // pulsing dot
        long t = System.currentTimeMillis();
        int alpha = finishing ? 0xFF : (int) (150 + 105 * Math.abs(Math.sin(t / 300.0)));
        int dotColor = (alpha << 24) | (finishing ? 0xFFD24A : 0xFF3B3B);
        dot(g, x + PAD, y + PAD + 1, dotColor);
        g.drawString(font, title, x + PAD + 10, y + PAD, 0xFFFFFFFF, false);
        g.drawString(font, timer, x + w - PAD - font.width(timer), y + PAD, 0xFF9A9AA8, false);

        // level meter
        int barY = y + PAD + LINE + 1;
        int barW = w - PAD * 2;
        g.fill(x + PAD, barY, x + PAD + barW, barY + 2, 0x40FFFFFF);
        int filled = (int) (barW * Math.min(1f, c.level()));
        if (filled > 0) {
            float lv = c.level();
            int color = lv > 0.85f ? 0xFFFF5A4A : lv > 0.6f ? 0xFFFFD24A : 0xFF4ADE80;
            g.fill(x + PAD, barY, x + PAD + filled, barY + 2, color);
        }

        int ty = barY + 6;
        for (FormattedCharSequence l : lines) {
            g.drawString(font, l, x + PAD, ty, bodyColor, false);
            ty += LINE;
        }
        return y - 4;
    }

    private static int drawDownload(GuiGraphics g, Font font, SpeechController c, int width, int bottom, int maxWidth) {
        Component title = Component.translatable("micv.hud.downloading", c.busyModelName());
        long done = c.downloadDone();
        long total = c.downloadTotal();
        String info = total > 0
                ? String.format(Locale.ROOT, "%.1f / %.1f MB  -  %d%%", done / 1048576.0, total / 1048576.0, done * 100 / total)
                : String.format(Locale.ROOT, "%.1f MB", done / 1048576.0);

        int w = Math.min(maxWidth, Math.max(200, font.width(title) + PAD * 2));
        int h = PAD + LINE + 6 + LINE + PAD - 2;
        int x = (width - w) / 2;
        int y = bottom - h;
        panel(g, x, y, w, h);
        List<FormattedCharSequence> titleLines = font.split(title, w - PAD * 2);
        if (!titleLines.isEmpty()) {
            g.drawString(font, titleLines.get(0), x + PAD, y + PAD, 0xFFFFFFFF, false);
        }
        int barY = y + PAD + LINE + 1;
        int barW = w - PAD * 2;
        g.fill(x + PAD, barY, x + PAD + barW, barY + 3, 0x40FFFFFF);
        if (total > 0) {
            g.fill(x + PAD, barY, x + PAD + (int) (barW * (done / (double) total)), barY + 3, 0xFF4ADE80);
        } else {
            int seg = barW / 4;
            int off = (int) ((System.currentTimeMillis() / 8) % (barW + seg)) - seg;
            g.fill(x + PAD + Math.max(0, off), barY, x + PAD + Math.min(barW, off + seg), barY + 3, 0xFF4ADE80);
        }
        g.drawString(font, info, x + PAD, barY + 6, 0xFF9A9AA8, false);
        return y - 4;
    }

    private static int drawSimple(GuiGraphics g, Font font, Component text, int color, int width, int bottom, int maxWidth) {
        List<FormattedCharSequence> lines = font.split(text, maxWidth - PAD * 2);
        if (lines.size() > 4) {
            lines = lines.subList(0, 4);
        }
        int contentWidth = 0;
        for (FormattedCharSequence l : lines) {
            contentWidth = Math.max(contentWidth, font.width(l));
        }
        int w = contentWidth + PAD * 2;
        int h = lines.size() * LINE + PAD * 2 - 2;
        int x = (width - w) / 2;
        int y = bottom - h;
        panel(g, x, y, w, h);
        int ty = y + PAD;
        for (FormattedCharSequence l : lines) {
            g.drawString(font, l, x + PAD, ty, color, false);
            ty += LINE;
        }
        return y - 4;
    }

    private static void panel(GuiGraphics g, int x, int y, int w, int h) {
        g.fill(x, y, x + w, y + h, BG);
        g.fill(x, y, x + w, y + 1, BORDER);
        g.fill(x, y + h - 1, x + w, y + h, BORDER);
        g.fill(x, y + 1, x + 1, y + h - 1, BORDER);
        g.fill(x + w - 1, y + 1, x + w, y + h - 1, BORDER);
    }

    /** 6x6 round-ish dot. */
    private static void dot(GuiGraphics g, int x, int y, int color) {
        g.fill(x + 1, y, x + 5, y + 6, color);
        g.fill(x, y + 1, x + 6, y + 5, color);
    }
}
