use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatSpot {
    /// "head" | "body" | "leftArm" | "rightArm"
    pub part: String,
    /// Normalized offset (-1..1 for head/body; 0..1 along arm from shoulder to paw)
    pub x: f64,
    /// Normalized vertical offset (-1..1 for head/body; lateral px for arm)
    pub y: f64,
    pub rx: f64,
    pub ry: f64,
    #[serde(default)]
    pub rotation: f64,
    pub color: String,
    #[serde(default = "default_opacity")]
    pub opacity: f64,
}

fn default_opacity() -> f64 {
    0.85
}

/// Per-cat face/ear tuning snapshot: switching cats swaps the whole look.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct CatFaceTuning {
    pub face_width: f64,
    pub cheek_full: f64,
    pub crown_lift: f64,
    pub ear_lift: f64,
    pub ear_spread: f64,
    pub ear_scale: f64,
    pub ear_angle: f64,
}

impl Default for CatFaceTuning {
    fn default() -> Self {
        Self {
            face_width: 1.0,
            cheek_full: 0.0,
            crown_lift: 0.0,
            ear_lift: 0.0,
            ear_spread: 0.0,
            ear_scale: 1.0,
            ear_angle: 10.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatSkinConfig {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub emoji: Option<String>,

    // Core fur & outline
    pub fur_color: String,
    #[serde(default)]
    pub fur_secondary_color: Option<String>,
    #[serde(default)]
    pub outline_color: Option<String>,
    #[serde(default)]
    pub leg_line_color: Option<String>,

    // Pattern preset: "solid" | "bicolor" | "tuxedo" | "tabby" | "calico" | "siamese"
    #[serde(default)]
    pub pattern: Option<String>,
    #[serde(default)]
    pub mask_color: Option<String>,
    #[serde(default)]
    pub forehead_bridge_color: Option<String>,
    #[serde(default)]
    pub flank_color: Option<String>,
    #[serde(default)]
    pub belly_bib_color: Option<String>,
    #[serde(default)]
    pub stripe_color: Option<String>,
    #[serde(default)]
    pub calico_patch_color: Option<String>,

    // Ears
    #[serde(default)]
    pub ear_outer_color: Option<String>,
    #[serde(default)]
    pub ear_tip_color: Option<String>,
    #[serde(default)]
    pub ear_inner_color: Option<String>,
    #[serde(default)]
    pub ear_tuft_color: Option<String>,

    // Tail
    #[serde(default)]
    pub tail_color: Option<String>,
    #[serde(default)]
    pub tail_tip_color: Option<String>,
    #[serde(default)]
    pub tail_fluffy: Option<bool>,
    #[serde(default)]
    pub tail_stripes: Option<bool>,

    // Eyes & face
    #[serde(default = "default_eye_top")]
    pub eye_color_top: String,
    #[serde(default)]
    pub eye_color_bottom: Option<String>,
    #[serde(default)]
    pub pupil_color: Option<String>,
    #[serde(default)]
    pub eye_catchlight: Option<bool>,
    #[serde(default)]
    pub eye_rim_color: Option<String>,
    #[serde(default)]
    pub squint_color: Option<String>,
    #[serde(default)]
    pub squint_glow_color: Option<String>,
    #[serde(default)]
    pub nose_color: Option<String>,
    #[serde(default)]
    pub mouth_color: Option<String>,
    #[serde(default)]
    pub blush_color: Option<String>,
    #[serde(default)]
    pub whisker_color: Option<String>,

    // Arms & paws
    #[serde(default)]
    pub arm_color: Option<String>,
    #[serde(default)]
    pub paw_color: Option<String>,
    #[serde(default)]
    pub paw_outline_color: Option<String>,
    #[serde(default)]
    pub arm_crease_color: Option<String>,

    // Keyboard & mouse accent theme
    #[serde(default)]
    pub accent_color: Option<String>,
    #[serde(default)]
    pub accent_side_color: Option<String>,

    // Unique pet birthmarks / patches
    #[serde(default)]
    pub spots: Vec<CatSpot>,

    // Mouse right-click highlight override (falls back to an auto complementary colour)
    #[serde(default)]
    pub rmb_color: Option<String>,

    // Knit collar / scarf: None = no scarf
    #[serde(default)]
    pub scarf_color: Option<String>,

    // Bass-clef charm dangling from the scarf (ignored when there is no scarf)
    #[serde(default)]
    pub scarf_pendant: bool,

    // Charm metal: "gold" (default) or "black". Unknown values fall back to gold.
    #[serde(default = "default_pendant_color")]
    pub pendant_color: String,

    // Bell collar strap colour: None = no collar (the bell itself is always gold)
    #[serde(default)]
    pub bell_collar_color: Option<String>,

    // Key-press bubble colour (top face of the floating key bubble)
    #[serde(default)]
    pub bubble_color: Option<String>,

    // Saved face/ear tuning for this cat (None = renderer defaults)
    #[serde(default)]
    pub face_tuning: Option<CatFaceTuning>,
}

fn default_eye_top() -> String {
    "#d4f044".to_string()
}

fn default_pendant_color() -> String {
    "gold".to_string()
}

pub fn cats_path() -> PathBuf {
    crate::config::app_data_dir().join("cats.json")
}

pub fn sanitize_cat_id(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .to_lowercase()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "custom-cat".to_string()
    } else {
        trimmed.chars().take(36).collect()
    }
}

/// Shipped colour presets: plain custom skins, fully editable like any other cat
/// (an edit is stored as an override with the same id, so it wins over the preset).
pub fn preset_cats() -> Vec<CatSkinConfig> {
    vec![
        CatSkinConfig {
            face_tuning: None,
            scarf_color: None,
            scarf_pendant: false,
            pendant_color: default_pendant_color(),
            bell_collar_color: None,
            rmb_color: None,
            bubble_color: Some("#ffffff".to_string()),
            id: "black".to_string(),
            name: "小黑猫".to_string(),
            emoji: Some("🐈‍⬛".to_string()),
            fur_color: "#141314".to_string(),
            fur_secondary_color: None,
            outline_color: None,
            leg_line_color: Some("rgba(210, 212, 216, 0.64)".to_string()),
            pattern: Some("solid".to_string()),
            mask_color: None,
            forehead_bridge_color: None,
            flank_color: None,
            belly_bib_color: None,
            stripe_color: None,
            calico_patch_color: None,
            ear_outer_color: Some("#141314".to_string()),
            ear_tip_color: None,
            ear_inner_color: None,
            ear_tuft_color: None,
            tail_color: Some("#141314".to_string()),
            tail_tip_color: None,
            tail_fluffy: Some(false),
            tail_stripes: Some(false),
            eye_color_top: "#d4f044".to_string(),
            eye_color_bottom: Some("#d4f044".to_string()),
            pupil_color: Some("#0e0e10".to_string()),
            eye_catchlight: Some(false),
            eye_rim_color: None,
            squint_color: Some("#d4f044".to_string()),
            squint_glow_color: None,
            nose_color: None,
            mouth_color: None,
            blush_color: None,
            whisker_color: Some("rgba(205, 208, 214, 0.54)".to_string()),
            arm_color: Some("#141314".to_string()),
            paw_color: Some("#141314".to_string()),
            paw_outline_color: None,
            arm_crease_color: Some("rgba(216, 218, 222, 0.64)".to_string()),
            accent_color: Some("#d2f244".to_string()),
            accent_side_color: Some("#8cb014".to_string()),
            spots: vec![],
        },
        CatSkinConfig {
            face_tuning: None,
            scarf_color: None,
            scarf_pendant: false,
            pendant_color: default_pendant_color(),
            bell_collar_color: None,
            rmb_color: None,
            bubble_color: Some("#ffffff".to_string()),
            id: "ragdoll".to_string(),
            name: "布偶猫".to_string(),
            emoji: Some("🐱".to_string()),
            fur_color: "#fbf9f3".to_string(),
            fur_secondary_color: Some("#e8e2d6".to_string()),
            outline_color: Some("#5d5148".to_string()),
            leg_line_color: Some("rgba(93, 81, 72, 0.65)".to_string()),
            pattern: Some("bicolor".to_string()),
            mask_color: Some("#9e8e7f".to_string()),
            forehead_bridge_color: Some("#d0c2b0".to_string()),
            flank_color: Some("#8a7b6c".to_string()),
            belly_bib_color: Some("#fbf9f3".to_string()),
            stripe_color: None,
            calico_patch_color: None,
            ear_outer_color: Some("#8b7c6e".to_string()),
            ear_tip_color: Some("#463b33".to_string()),
            ear_inner_color: Some("#dec4be".to_string()),
            ear_tuft_color: Some("#fcf9f2".to_string()),
            tail_color: Some("#726356".to_string()),
            tail_tip_color: Some("#584b40".to_string()),
            tail_fluffy: Some(true),
            tail_stripes: Some(false),
            eye_color_top: "#2c5594".to_string(),
            eye_color_bottom: Some("#a3d2f2".to_string()),
            pupil_color: Some("#101624".to_string()),
            eye_catchlight: Some(true),
            eye_rim_color: Some("rgba(34, 39, 54, 0.85)".to_string()),
            squint_color: Some("#212533".to_string()),
            squint_glow_color: Some("rgba(174, 224, 255, 0.72)".to_string()),
            nose_color: Some("#ee8e9e".to_string()),
            mouth_color: Some("rgba(72, 77, 92, 0.80)".to_string()),
            blush_color: Some("#f492a6".to_string()),
            whisker_color: Some("rgba(98, 86, 76, 0.52)".to_string()),
            arm_color: Some("#f9f6ef".to_string()),
            paw_color: Some("#fcfaf4".to_string()),
            paw_outline_color: Some("#5d5148".to_string()),
            arm_crease_color: None,
            accent_color: Some("#7ac7ff".to_string()),
            accent_side_color: Some("#4690d8".to_string()),
            spots: vec![],
        },
        CatSkinConfig {
            face_tuning: None,
            scarf_color: None,
            scarf_pendant: false,
            pendant_color: default_pendant_color(),
            bell_collar_color: None,
            rmb_color: None,
            bubble_color: Some("#ffffff".to_string()),
            id: "orange-tabby".to_string(),
            name: "大橘猫".to_string(),
            emoji: Some("🍊".to_string()),
            fur_color: "#f2a452".to_string(),
            fur_secondary_color: Some("#e38c38".to_string()),
            outline_color: Some("#6b4322".to_string()),
            leg_line_color: Some("rgba(107, 67, 34, 0.60)".to_string()),
            pattern: Some("tabby".to_string()),
            mask_color: None,
            forehead_bridge_color: None,
            flank_color: None,
            belly_bib_color: Some("#fdf6e8".to_string()),
            stripe_color: Some("#b85d19".to_string()),
            calico_patch_color: None,
            ear_outer_color: Some("#e38c38".to_string()),
            ear_tip_color: None,
            ear_inner_color: Some("#f3b9b5".to_string()),
            ear_tuft_color: None,
            tail_color: Some("#eb9640".to_string()),
            tail_tip_color: Some("#b85d19".to_string()),
            tail_fluffy: Some(false),
            tail_stripes: Some(true),
            eye_color_top: "#b86b14".to_string(),
            eye_color_bottom: Some("#ffd369".to_string()),
            pupil_color: Some("#141210".to_string()),
            eye_catchlight: Some(true),
            eye_rim_color: Some("rgba(82, 52, 24, 0.78)".to_string()),
            squint_color: Some("#523318".to_string()),
            squint_glow_color: None,
            nose_color: Some("#ee8d98".to_string()),
            mouth_color: Some("rgba(92, 62, 36, 0.80)".to_string()),
            blush_color: Some("#f596a2".to_string()),
            whisker_color: Some("rgba(107, 67, 34, 0.56)".to_string()),
            arm_color: Some("#f2a452".to_string()),
            paw_color: Some("#fdf6e8".to_string()),
            paw_outline_color: Some("#6b4322".to_string()),
            arm_crease_color: None,
            accent_color: Some("#ffb347".to_string()),
            accent_side_color: Some("#cc7a16".to_string()),
            spots: vec![],
        },
        CatSkinConfig {
            face_tuning: None,
            scarf_color: None,
            scarf_pendant: false,
            pendant_color: default_pendant_color(),
            bell_collar_color: None,
            rmb_color: None,
            bubble_color: Some("#ffffff".to_string()),
            id: "calico".to_string(),
            name: "三花猫".to_string(),
            emoji: Some("🌸".to_string()),
            fur_color: "#fcfaf5".to_string(),
            fur_secondary_color: Some("#f1ece2".to_string()),
            outline_color: Some("#4f4640".to_string()),
            leg_line_color: Some("rgba(79, 70, 64, 0.60)".to_string()),
            pattern: Some("calico".to_string()),
            mask_color: Some("#ea9446".to_string()),
            forehead_bridge_color: None,
            flank_color: None,
            belly_bib_color: None,
            stripe_color: None,
            calico_patch_color: Some("#3c3634".to_string()),
            ear_outer_color: Some("#3c3634".to_string()),
            ear_tip_color: None,
            ear_inner_color: Some("#f2bfc4".to_string()),
            ear_tuft_color: None,
            tail_color: Some("#3c3634".to_string()),
            tail_tip_color: Some("#ea9446".to_string()),
            tail_fluffy: Some(false),
            tail_stripes: Some(false),
            eye_color_top: "#5a8f3d".to_string(),
            eye_color_bottom: Some("#c9e87c".to_string()),
            pupil_color: Some("#101412".to_string()),
            eye_catchlight: Some(true),
            eye_rim_color: Some("rgba(46, 44, 42, 0.80)".to_string()),
            squint_color: Some("#383230".to_string()),
            squint_glow_color: None,
            nose_color: Some("#ef95a2".to_string()),
            mouth_color: Some("rgba(76, 68, 66, 0.80)".to_string()),
            blush_color: Some("#f498a8".to_string()),
            whisker_color: Some("rgba(86, 76, 70, 0.56)".to_string()),
            arm_color: Some("#fcfaf5".to_string()),
            paw_color: Some("#fcfaf5".to_string()),
            paw_outline_color: Some("#4f4640".to_string()),
            arm_crease_color: None,
            accent_color: Some("#ffa6c1".to_string()),
            accent_side_color: Some("#cc6c8b".to_string()),
            spots: vec![],
        },
        CatSkinConfig {
            face_tuning: None,
            scarf_color: None,
            scarf_pendant: false,
            pendant_color: default_pendant_color(),
            bell_collar_color: None,
            rmb_color: None,
            bubble_color: Some("#ffffff".to_string()),
            id: "tuxedo".to_string(),
            name: "奶牛猫".to_string(),
            emoji: Some("🐄".to_string()),
            fur_color: "#1d1f24".to_string(),
            fur_secondary_color: Some("#15171b".to_string()),
            outline_color: Some("#141519".to_string()),
            leg_line_color: Some("rgba(120, 126, 138, 0.58)".to_string()),
            pattern: Some("tuxedo".to_string()),
            mask_color: None,
            forehead_bridge_color: None,
            flank_color: None,
            belly_bib_color: Some("#faf9f5".to_string()),
            stripe_color: None,
            calico_patch_color: None,
            ear_outer_color: Some("#1d1f24".to_string()),
            ear_tip_color: None,
            ear_inner_color: Some("#dfb6bc".to_string()),
            ear_tuft_color: None,
            tail_color: Some("#1d1f24".to_string()),
            tail_tip_color: Some("#faf9f5".to_string()),
            tail_fluffy: Some(false),
            tail_stripes: Some(false),
            eye_color_top: "#6db840".to_string(),
            eye_color_bottom: Some("#d8f568".to_string()),
            pupil_color: Some("#0e1012".to_string()),
            eye_catchlight: Some(true),
            eye_rim_color: None,
            squint_color: Some("#c8f052".to_string()),
            squint_glow_color: None,
            nose_color: Some("#ee9aa6".to_string()),
            mouth_color: Some("rgba(56, 60, 68, 0.78)".to_string()),
            blush_color: Some("#f492a6".to_string()),
            whisker_color: Some("rgba(214, 218, 224, 0.62)".to_string()),
            arm_color: Some("#1d1f24".to_string()),
            paw_color: Some("#faf9f5".to_string()),
            paw_outline_color: Some("#2c2f38".to_string()),
            arm_crease_color: Some("rgba(216, 218, 222, 0.56)".to_string()),
            accent_color: Some("#7ee8a6".to_string()),
            accent_side_color: Some("#3aa666".to_string()),
            spots: vec![],
        },
        CatSkinConfig {
            face_tuning: None,
            scarf_color: None,
            scarf_pendant: false,
            pendant_color: default_pendant_color(),
            bell_collar_color: None,
            rmb_color: None,
            bubble_color: Some("#ffffff".to_string()),
            id: "siamese".to_string(),
            name: "暹罗猫".to_string(),
            emoji: Some("🤎".to_string()),
            fur_color: "#f3eadb".to_string(),
            fur_secondary_color: Some("#e2d4be".to_string()),
            outline_color: Some("#4c3b30".to_string()),
            leg_line_color: Some("rgba(76, 59, 48, 0.58)".to_string()),
            pattern: Some("siamese".to_string()),
            mask_color: Some("#4a382c".to_string()),
            forehead_bridge_color: None,
            flank_color: Some("#cbb9a0".to_string()),
            belly_bib_color: None,
            stripe_color: None,
            calico_patch_color: None,
            ear_outer_color: Some("#3e2e24".to_string()),
            ear_tip_color: Some("#2c2018".to_string()),
            ear_inner_color: Some("#bfa494".to_string()),
            ear_tuft_color: None,
            tail_color: Some("#4a382c".to_string()),
            tail_tip_color: Some("#2c2018".to_string()),
            tail_fluffy: Some(false),
            tail_stripes: Some(false),
            eye_color_top: "#245ab8".to_string(),
            eye_color_bottom: Some("#8ad4ff".to_string()),
            pupil_color: Some("#0e1320".to_string()),
            eye_catchlight: Some(true),
            eye_rim_color: Some("rgba(28, 22, 18, 0.80)".to_string()),
            squint_color: Some("#8ad4ff".to_string()),
            squint_glow_color: None,
            nose_color: Some("#3c2b22".to_string()),
            mouth_color: Some("rgba(56, 42, 34, 0.78)".to_string()),
            blush_color: Some("#e89aa6".to_string()),
            whisker_color: Some("rgba(98, 82, 70, 0.58)".to_string()),
            arm_color: Some("#5a4638".to_string()),
            paw_color: Some("#3c2c22".to_string()),
            paw_outline_color: Some("#2c2018".to_string()),
            arm_crease_color: Some("rgba(220, 208, 194, 0.45)".to_string()),
            accent_color: Some("#72c4ff".to_string()),
            accent_side_color: Some("#3a84c8".to_string()),
            spots: vec![],
        },
        CatSkinConfig {
            face_tuning: None,
            rmb_color: None,
            id: "xiaopaofu".to_string(),
            name: "小泡芙".to_string(),
            emoji: Some("🤍".to_string()),
            fur_color: "#fffdfb".to_string(),
            fur_secondary_color: Some("#f5f1ec".to_string()),
            outline_color: Some("#8a8178".to_string()),
            leg_line_color: Some("rgba(140, 130, 120, 0.45)".to_string()),
            pattern: Some("solid".to_string()),
            mask_color: None,
            forehead_bridge_color: None,
            flank_color: None,
            belly_bib_color: Some("#ffffff".to_string()),
            stripe_color: None,
            calico_patch_color: None,
            ear_outer_color: Some("#fefaf5".to_string()),
            ear_tip_color: Some("#f7ded4".to_string()),
            ear_inner_color: Some("#f9c8ce".to_string()),
            ear_tuft_color: Some("#ffffff".to_string()),
            tail_color: Some("#fffefd".to_string()),
            tail_tip_color: Some("#f3ede4".to_string()),
            tail_fluffy: Some(true),
            tail_stripes: Some(false),
            eye_color_top: "#93bdd4".to_string(),
            eye_color_bottom: Some("#e4f6fd".to_string()),
            pupil_color: Some("#1a232e".to_string()),
            eye_catchlight: Some(true),
            eye_rim_color: Some("rgba(58, 74, 90, 0.80)".to_string()),
            squint_color: Some("#2a3340".to_string()),
            squint_glow_color: Some("rgba(150, 206, 236, 0.70)".to_string()),
            nose_color: Some("#f4a9b4".to_string()),
            mouth_color: Some("rgba(96, 88, 90, 0.72)".to_string()),
            blush_color: Some("#fadfe2".to_string()),
            whisker_color: Some("rgba(140, 130, 122, 0.58)".to_string()),
            arm_color: Some("#fffefd".to_string()),
            paw_color: Some("#ffffff".to_string()),
            paw_outline_color: Some("#8a8178".to_string()),
            arm_crease_color: Some("rgba(160, 150, 140, 0.40)".to_string()),
            accent_color: Some("#a58bd6".to_string()),
            accent_side_color: Some("#7a63b8".to_string()),
            spots: vec![],
            scarf_color: Some("#5b4fa8".to_string()),
            scarf_pendant: false,
            pendant_color: default_pendant_color(),
            bell_collar_color: None,
            bubble_color: Some("#ffffff".to_string()),
        },
    ]
}

pub fn load_custom_cats() -> Vec<CatSkinConfig> {
    let path = cats_path();
    if let Ok(content) = fs::read_to_string(&path) {
        if let Ok(mut parsed) = serde_json::from_str::<Vec<CatSkinConfig>>(&content) {
            for c in &mut parsed {
                c.id = sanitize_cat_id(&c.id);
                normalize_accessories(c);
            }
            return parsed;
        }
    }
    vec![]
}

pub fn save_custom_cats(cats: &[CatSkinConfig]) -> Result<(), String> {
    let path = cats_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(cats).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())
}

pub fn all_cats() -> Vec<CatSkinConfig> {
    let mut list = preset_cats();
    let custom = load_custom_cats();
    for c in custom {
        match list.iter_mut().find(|x| x.id == c.id) {
            Some(existing) => *existing = c,
            None => list.push(c),
        }
    }
    list
}

/// The knit scarf and the bell collar occupy the same spot on the neck, so only
/// one of them may be on. Callers that bypass the UI (MCP, hand-edited JSON) get
/// the same result here: the bell collar wins, the scarf and its charm are dropped.
pub fn normalize_accessories(cat: &mut CatSkinConfig) {
    let has_collar = cat
        .bell_collar_color
        .as_deref()
        .map(|c| !c.trim().is_empty())
        .unwrap_or(false);
    if has_collar {
        cat.scarf_color = None;
        cat.scarf_pendant = false;
    }
    if cat.scarf_color.is_none() {
        cat.scarf_pendant = false;
    }
    if cat.pendant_color.trim() != "black" {
        cat.pendant_color = "gold".to_string();
    }
}

pub fn upsert_custom_cat(mut cat: CatSkinConfig) -> Result<CatSkinConfig, String> {
    cat.id = sanitize_cat_id(&cat.id);
    if cat.name.trim().is_empty() {
        cat.name = cat.id.clone();
    }
    normalize_accessories(&mut cat);
    let mut custom = load_custom_cats();
    if let Some(existing) = custom.iter_mut().find(|c| c.id == cat.id) {
        *existing = cat.clone();
    } else {
        custom.push(cat.clone());
    }
    save_custom_cats(&custom)?;
    Ok(cat)
}

pub fn delete_custom_cat(id: &str) -> Result<bool, String> {
    let clean_id = sanitize_cat_id(id);
    let mut custom = load_custom_cats();
    let before = custom.len();
    custom.retain(|c| c.id != clean_id);
    if custom.len() == before {
        return Ok(false);
    }
    save_custom_cats(&custom)?;
    Ok(true)
}

pub fn cat_exists(id: &str) -> bool {
    let clean = sanitize_cat_id(id);
    all_cats().iter().any(|c| c.id == clean)
}

pub fn cat_schema_guide() -> serde_json::Value {
    serde_json::json!({
        "description": "KuroCat Custom Cat Skin Schema. Pass any custom cat JSON to upsert_cat (with activate: true) to immediately add and render it live on the user's desktop!",
        "patterns": {
            "solid": "Single coat color (e.g., British Shorthair blue, white Persian, golden chinchilla, black cat)",
            "bicolor": "Ragdoll / bicolor inverted-V face mask (uses maskColor, foreheadBridgeColor, flankColor)",
            "tuxedo": "Black/dark hood & back with clean white chin/chest bib and white mittens (uses furColor + bellyBibColor + pawColor)",
            "tabby": "Forehead M stripes, cheek stripes, back/flank stripes, and ringed tail (uses furColor + stripeColor + bellyBibColor + tailStripes: true)",
            "calico": "Creamy white base with asymmetric warm orange & dark espresso patches (uses furColor + maskColor + calicoPatchColor)",
            "siamese": "Creamy body with dark seal/chocolate face mask, dark ears, dark paws, dark tail, sapphire eyes"
        },
        "spotsGuide": "Optional array of unique pet markings (spots) on 'head', 'body', 'leftArm', or 'rightArm'. For head/body: x and y are normalized (-1..1). For leftArm/rightArm: x is 0..1 from shoulder to paw, y is lateral offset in px.",
        "examples": {
            "orangeTabby": {
                "id": "orange-tabby",
                "name": "大橘猫",
                "emoji": "🍊",
                "pattern": "tabby",
                "furColor": "#f2a452",
                "furSecondaryColor": "#e38c38",
                "outlineColor": "#6b4322",
                "bellyBibColor": "#fdf6e8",
                "stripeColor": "#b85d19",
                "earOuterColor": "#e38c38",
                "earInnerColor": "#f3b9b5",
                "tailColor": "#eb9640",
                "tailTipColor": "#b85d19",
                "tailStripes": true,
                "eyeColorTop": "#b86b14",
                "eyeColorBottom": "#ffd369",
                "eyeCatchlight": true,
                "noseColor": "#ee8d98",
                "blushColor": "#f596a2",
                "armColor": "#f2a452",
                "pawColor": "#fdf6e8",
                "accentColor": "#ffb347",
                "accentSideColor": "#cc7a16"
            },
            "calico": {
                "id": "calico",
                "name": "三花猫",
                "emoji": "🌸",
                "pattern": "calico",
                "furColor": "#fcfaf5",
                "outlineColor": "#4f4640",
                "maskColor": "#ea9446",
                "calicoPatchColor": "#3c3634",
                "earOuterColor": "#3c3634",
                "earInnerColor": "#f2bfc4",
                "tailColor": "#3c3634",
                "tailTipColor": "#ea9446",
                "eyeColorTop": "#5a8f3d",
                "eyeColorBottom": "#c9e87c",
                "eyeCatchlight": true,
                "noseColor": "#ef95a2",
                "blushColor": "#f498a8",
                "pawColor": "#fcfaf5",
                "accentColor": "#ffa6c1",
                "accentSideColor": "#cc6c8b"
            },
            "tuxedo": {
                "id": "tuxedo",
                "name": "奶牛猫",
                "emoji": "🐄",
                "pattern": "tuxedo",
                "furColor": "#1d1f24",
                "outlineColor": "#141519",
                "bellyBibColor": "#faf9f5",
                "earInnerColor": "#dfb6bc",
                "tailColor": "#1d1f24",
                "tailTipColor": "#faf9f5",
                "eyeColorTop": "#6db840",
                "eyeColorBottom": "#d8f568",
                "eyeCatchlight": true,
                "noseColor": "#ee9aa6",
                "armColor": "#1d1f24",
                "pawColor": "#faf9f5",
                "pawOutlineColor": "#2c2f38",
                "accentColor": "#7ee8a6",
                "accentSideColor": "#3aa666"
            },
            "siamese": {
                "id": "siamese",
                "name": "暹罗猫",
                "emoji": "🤎",
                "pattern": "siamese",
                "furColor": "#f3eadb",
                "furSecondaryColor": "#e2d4be",
                "outlineColor": "#4c3b30",
                "maskColor": "#4a382c",
                "earOuterColor": "#3e2e24",
                "earTipColor": "#2c2018",
                "tailColor": "#4a382c",
                "tailTipColor": "#2c2018",
                "eyeColorTop": "#245ab8",
                "eyeColorBottom": "#8ad4ff",
                "eyeCatchlight": true,
                "noseColor": "#3c2b22",
                "armColor": "#5a4638",
                "pawColor": "#3c2c22",
                "accentColor": "#72c4ff",
                "accentSideColor": "#3a84c8"
            }
        }
    })
}
