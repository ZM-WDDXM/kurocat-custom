package com.kurocat.pet

import android.content.Context
import org.json.JSONObject

data class KuroSkinOption(
    val id: String,
    val emoji: String,
    val name: String,
    val accentHex: Int
)

object KuroPrefs {
    private const val PREF_NAME = "kurocat_prefs"

    // Must stay in sync with `preset_cats()` in src-tauri/src/cats.rs and
    // FALLBACK_CATS in src/catSkins.ts (same ids, same order).
    val SKINS = listOf(
        KuroSkinOption("puff", "🤍", "泡芙", 0xFFA58BD6.toInt()),
        KuroSkinOption("black", "🐈‍⬛", "小黑", 0xFFD2F244.toInt()),
        KuroSkinOption("calico", "🌸", "三花", 0xFFFFA6C1.toInt()),
        KuroSkinOption("cow", "🐄", "奶牛", 0xFF7EE8A6.toInt()),
        KuroSkinOption("siamese", "🤎", "暹罗", 0xFF72C4FF.toInt()),
        KuroSkinOption("orange", "🍊", "大橘", 0xFFFFB347.toInt()),
        KuroSkinOption("ragdoll", "🐱", "布偶", 0xFF7AC7FF.toInt()),
    )

    private fun sp(ctx: Context) = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)

    fun getBreed(ctx: Context): String = sp(ctx).getString("breed", SKINS[0].id) ?: SKINS[0].id
    fun setBreed(ctx: Context, v: String) = sp(ctx).edit().putString("breed", v).apply()

    fun getLayout(ctx: Context): String = sp(ctx).getString("layout", "65") ?: "65"
    fun setLayout(ctx: Context, v: String) = sp(ctx).edit().putString("layout", v).apply()

    fun getOrientation(ctx: Context): String = sp(ctx).getString("orientation", "cat") ?: "cat"
    fun setOrientation(ctx: Context, v: String) = sp(ctx).edit().putString("orientation", v).apply()

    fun getScale(ctx: Context): Float = sp(ctx).getFloat("scale", 0.78f).coerceIn(0.35f, 1.40f)
    fun setScale(ctx: Context, v: Float) =
        sp(ctx).edit().putFloat("scale", v.coerceIn(0.35f, 1.40f)).apply()

    fun isShowKeyBubbles(ctx: Context): Boolean = sp(ctx).getBoolean("show_bubbles", true)
    fun setShowKeyBubbles(ctx: Context, v: Boolean) =
        sp(ctx).edit().putBoolean("show_bubbles", v).apply()

    fun isSoundEnabled(ctx: Context): Boolean = sp(ctx).getBoolean("sound_enabled", true)
    fun setSoundEnabled(ctx: Context, v: Boolean) =
        sp(ctx).edit().putBoolean("sound_enabled", v).apply()

    fun isPrivacyGuardEnabled(ctx: Context): Boolean = sp(ctx).getBoolean("privacy_guard", true)
    fun setPrivacyGuardEnabled(ctx: Context, v: Boolean) =
        sp(ctx).edit().putBoolean("privacy_guard", v).apply()

    fun isTouchThroughLocked(ctx: Context): Boolean = sp(ctx).getBoolean("touch_through", false)
    fun setTouchThroughLocked(ctx: Context, v: Boolean) =
        sp(ctx).edit().putBoolean("touch_through", v).apply()

    fun getOverlayX(ctx: Context, defaultX: Int): Int = sp(ctx).getInt("overlay_x", defaultX)
    fun getOverlayY(ctx: Context, defaultY: Int): Int = sp(ctx).getInt("overlay_y", defaultY)
    fun setOverlayPos(ctx: Context, x: Int, y: Int) =
        sp(ctx).edit().putInt("overlay_x", x).putInt("overlay_y", y).apply()

    fun nextBreed(ctx: Context): String {
        val cur = getBreed(ctx)
        val idx = SKINS.indexOfFirst { it.id == cur }
        val next = SKINS[(idx + 1) % SKINS.size].id
        setBreed(ctx, next)
        return next
    }

    fun toJsJson(ctx: Context, privacyActive: Boolean = false): String {
        return JSONObject().apply {
            put("catBreed", getBreed(ctx))
            put("keyboardLayout", getLayout(ctx))
            put("keyboardOrientation", getOrientation(ctx))
            put("showKeyBubbles", isShowKeyBubbles(ctx))
            put("soundEnabled", isSoundEnabled(ctx))
            put("privacyMode", privacyActive && isPrivacyGuardEnabled(ctx))
        }.toString()
    }
}
