// Google Ads language_constant criterion IDs, checked 2026-12-24.
// https://developers.google.com/google-ads/api/data/codes-formats#languages
// Keep the Ads resource name in source evidence. Convert only for Merchant matching.
const merchantLanguageCodes = new Map([
  ["1000", "en"], ["1001", "de"], ["1002", "fr"], ["1003", "es"], ["1004", "it"],
  ["1005", "ja"], ["1009", "da"], ["1010", "nl"], ["1011", "fi"], ["1012", "ko"],
  ["1013", "no"], ["1014", "pt"], ["1015", "sv"], ["1017", "zh_CN"], ["1018", "zh_TW"],
  ["1019", "ar"], ["1020", "bg"], ["1021", "cs"], ["1022", "el"], ["1023", "hi"],
  ["1024", "hu"], ["1025", "id"], ["1026", "is"], ["1027", "iw"], ["1028", "lv"],
  ["1029", "lt"], ["1030", "pl"], ["1031", "ru"], ["1032", "ro"], ["1033", "sk"],
  ["1034", "sl"], ["1035", "sr"], ["1036", "uk"], ["1037", "tr"], ["1038", "ca"],
  ["1039", "hr"], ["1040", "vi"], ["1041", "ur"], ["1042", "tl"], ["1043", "et"],
  ["1044", "th"], ["1056", "bn"], ["1064", "fa"], ["1072", "gu"], ["1086", "kn"],
  ["1098", "ml"], ["1101", "mr"], ["1102", "ms"], ["1110", "pa"], ["1130", "ta"],
  ["1131", "te"],
]);

export function merchantLanguage(value) {
  if (typeof value !== "string" || !value) return null;
  const prefix = "languageConstants/";
  return value.startsWith(prefix) ? merchantLanguageCodes.get(value.slice(prefix.length)) ?? null : value;
}
