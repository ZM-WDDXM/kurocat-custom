import { FALLBACK_CATS } from '../../src/catSkins';

/// The website and the Android WebView build run without the Rust backend, so the
/// preset skins come straight from the shared palette in `src/catSkins.ts`
/// (black, ragdoll, orange tabby, calico, tuxedo, siamese, xiaopaofu).
export const BUILTIN_WEB_CATS = FALLBACK_CATS;
