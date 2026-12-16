// 1.25.0 Person (Wayne, pt53u): the avatar's parameter record. Mii-style: a short list of small integers, easy to save (3 slots in
// localStorage) and to share (base64url in the URL hash). Order and ranges are fixed: append new keys at the end, never reorder.
export const P_DEFS = [
  ["skin", 11, 4], ["under", 100, 55], ["blush", 100, 35], ["freckles", 100, 0],
  ["head", 100, 50], ["width", 100, 50], ["length", 100, 50], ["jaw", 100, 45], ["chin", 100, 50], ["cheeks", 100, 55], ["ears", 100, 50], ["stylize", 100, 60],
  ["eyeColor", 9, 0], ["eyeSize", 100, 50], ["eyeSpacing", 100, 50], ["iris", 100, 50], ["eyeShape", 2, 0],
  ["brow", 5, 1], ["browColor", 10, 0], ["browThick", 100, 50], ["browHeight", 100, 50],
  ["noseSize", 100, 45], ["noseWidth", 100, 50], ["mouthWidth", 100, 50], ["lips", 100, 50], ["lipColor", 7, 0],
  ["hair", 8, 2], ["hairColor", 9, 2], ["highlight", 10, 0],
  ["glasses", 5, 0], ["frame", 7, 0], ["tint", 5, 0],
  ["hat", 4, 0], ["hatColor", 7, 0],
  ["age", 100, 35],
  ["shoulders", 100, 50], ["shirt", 9, 7],
  ["hatTurn", 1, 0],   // 1.25.1: Baseball cap worn Forward (0) or Backward (1). Appended last, so older share links still decode.
] as const;
export type PKey = (typeof P_DEFS)[number][0];
export type PersonParams = Record<PKey, number>;
export const P_KEYS = P_DEFS.map((d) => d[0]) as PKey[];
const MAX = Object.fromEntries(P_DEFS.map((d) => [d[0], d[1]])) as Record<PKey, number>;
export const pMax = (k: PKey): number => MAX[k];
export function defaultPerson(): PersonParams { return Object.fromEntries(P_DEFS.map((d) => [d[0], d[2]])) as PersonParams; }
export function clampPerson(p: Partial<Record<string, unknown>>): PersonParams {
  const o = defaultPerson();
  for (const k of P_KEYS) { const v = Number(p[k]); if (Number.isFinite(v)) o[k] = Math.max(0, Math.min(MAX[k], Math.round(v))); }
  return o;
}
/** Version byte, then one byte per key. base64url without padding: about 50 characters. */
export function encodePerson(p: PersonParams): string {
  const b = [1, ...P_KEYS.map((k) => p[k])];
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodePerson(s: string): PersonParams | null {
  try {
    const raw = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    if (raw.length < 2 || raw.charCodeAt(0) !== 1) return null;
    const o: Record<string, number> = {};
    P_KEYS.forEach((k, i) => { if (i + 1 < raw.length) o[k] = raw.charCodeAt(i + 1); });
    return clampPerson(o);
  } catch { return null; }
}
export function randomPerson(rnd: () => number = Math.random): PersonParams {
  const o = defaultPerson();
  const r = (k: PKey, lo = 0, hi = MAX[k]): void => { o[k] = Math.round(lo + rnd() * (hi - lo)); };
  r("skin"); r("under", 20, 80); r("blush", 10, 70); o.freckles = rnd() < 0.35 ? Math.round(30 + rnd() * 60) : 0;
  for (const k of ["head", "width", "length", "jaw", "chin", "cheeks", "ears", "eyeSize", "eyeSpacing", "iris", "browThick", "browHeight", "noseSize", "noseWidth", "mouthWidth", "lips", "shoulders"] as PKey[]) r(k, 20, 80);
  r("stylize", 35, 90); r("eyeColor"); r("eyeShape"); r("brow"); o.browColor = 0; r("lipColor");
  r("hair"); r("hairColor"); o.highlight = rnd() < 0.3 ? 1 + Math.floor(rnd() * 10) : 0;
  o.glasses = rnd() < 0.4 ? 1 + Math.floor(rnd() * 5) : 0; r("frame"); o.tint = o.glasses === 4 ? 1 + Math.floor(rnd() * 5) : 0;
  o.hat = rnd() < 0.3 ? 1 + Math.floor(rnd() * 4) : 0; r("hatColor");
  r("age", 5, 95); r("shirt");
  if (o.age > 75 && rnd() < 0.6) o.hairColor = 9;
  return o;
}

// ---------- palettes (all original, named generically) ----------
export const SKIN = ["#f7dccb", "#f2c9ac", "#e9b793", "#dfa57f", "#d39566", "#c18153", "#b47a52", "#a46a43", "#8c5535", "#744329", "#5b331f", "#422517"];
export const SKIN_NAMES = ["Porcelain", "Fair", "Light", "Beige", "Golden", "Tan", "Olive", "Caramel", "Bronze", "Brown", "Deep", "Ebony"];
export const EYES = ["#6b3e1f", "#3b2314", "#8a6a2e", "#b27a1f", "#4f7d3a", "#2f7f7a", "#3f74c4", "#7fb0e6", "#7f8a94", "#7a5aa8"];
export const EYE_NAMES = ["Brown", "Dark brown", "Hazel", "Amber", "Green", "Teal", "Blue", "Light blue", "Grey", "Violet"];
export const HAIR = ["#1d1714", "#3b2619", "#5e3a22", "#8a5a34", "#8e3b1f", "#c0562a", "#d4935a", "#e0b86a", "#efe2c4", "#b8b4ae"];
export const HAIR_NAMES = ["Black", "Dark brown", "Brown", "Light brown", "Auburn", "Ginger", "Strawberry", "Blonde", "Platinum", "Silver"];
export const HIGHLIGHT = ["", "#f0c878", "#d0703a", "#f2ead8", "#ff7aa8", "#b48cff", "#5c9cff", "#3cc8b4", "#e0403a", "#d8d8dc", "#c08850"];
export const HIGHLIGHT_NAMES = ["None", "Honey", "Copper", "Platinum", "Pink", "Lilac", "Blue", "Teal", "Red", "Silver", "Caramel"];
export const LIPS = ["", "#c4566a", "#8e2f4a", "#e46a5a", "#b98270", "#c0282f", "#6e2c44", "#e89a84"];
export const LIP_NAMES = ["Natural", "Rose", "Berry", "Coral", "Nude", "Red", "Plum", "Peach"];
export const FRAMES = ["#1b1b1d", "#6b3a1c", "#c9a23a", "#b9bcc2", "#c4372f", "#d8d0c6", "#22325a", "#f2f0ea"];
export const FRAME_NAMES = ["Black", "Tortoise", "Gold", "Silver", "Red", "Clear", "Navy", "White"];
export const TINTS = ["#ffffff", "#4a4d52", "#6b4a2a", "#3f5a3c", "#3a5f8f", "#c87a8a"];
export const TINT_NAMES = ["Clear", "Grey", "Brown", "Green", "Blue", "Rose"];
export const HATC = ["#23314f", "#b83a32", "#d49a2a", "#2f5a3c", "#1c1c1e", "#eee4cf", "#6a3e22", "#6aa6d6"];
export const HATC_NAMES = ["Navy", "Red", "Mustard", "Forest", "Black", "Cream", "Leather", "Sky"];
export const SHIRT = ["#f1efe9", "#9a9ca1", "#2a2a2d", "#26324f", "#c43d34", "#d6a032", "#3a6b4a", "#79aee0", "#a896d8", "#f08b6e"];
export const SHIRT_NAMES = ["White", "Grey", "Black", "Navy", "Red", "Mustard", "Forest", "Sky", "Lavender", "Coral"];
export const HAIR_STYLES = ["Bald", "Buzz", "Short", "Bob", "Long", "Ponytail", "Bun", "Curly", "Waves"];   // 1.25.10: Waves (Stylized draws it as Long)
export const BROW_STYLES = ["Straight", "Arched", "Soft", "Bold", "Angled", "Thin"];
export const EYE_SHAPES = ["Round", "Almond", "Soft"];
export const GLASSES = ["None", "Round", "Rectangle", "Aviator", "Sunglasses", "Cat-eye"];
export const HATS = ["None", "Baseball cap", "Beanie", "Flight cap", "Sun hat"];
