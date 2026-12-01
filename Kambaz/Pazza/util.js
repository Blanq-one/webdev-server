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
