import mongoose from "mongoose";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

// mongoose.isValidObjectId accepts any 12-character string, so check the hex form.
export const isObjectId = (value) => typeof value === "string" && OBJECT_ID_PATTERN.test(value);

export const toObjectId = (value) => new mongoose.Types.ObjectId(value);

export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Rich text editors emit markup like "<p><br></p>" for an empty box, so
// "required" means there is visible text or embedded media.
export function hasContent(html) {
  if (typeof html !== "string") return false;
  if (/<(img|video|iframe)\b/i.test(html)) return true;
  const text = html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .trim();
  return text.length > 0;
}

export function isDuplicateKeyError(err) {
  if (err?.code === 11000) return true;
  const writeErrors = err?.writeErrors ?? err?.result?.writeErrors ?? [];
  return writeErrors.length > 0 && writeErrors.every((e) => (e.code ?? e.err?.code) === 11000);
}

export const SNIPPET_MAX_LENGTH = 160;

const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(text) {
  return text.replace(/&(?:#(\d{1,7})|#x([a-f\d]{1,6})|([a-z]+));/gi, (match, dec, hex, name) => {
    if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? match;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
      ? String.fromCodePoint(code)
      : match;
  });
}

// Plain-text preview of rich-text HTML: tags removed (script/style content
// too), entities decoded once, whitespace collapsed, cut to 160 characters.
export function makeSnippet(html) {
  if (typeof html !== "string") return "";
  const text = decodeEntities(
    html
      .replace(/<(script|style)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, " ")
      .replace(/<[^>]*(?:>|$)/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
  const chars = [...text];
  return chars.length > SNIPPET_MAX_LENGTH
    ? `${chars.slice(0, SNIPPET_MAX_LENGTH - 1).join("").trimEnd()}…`
    : text;
}
