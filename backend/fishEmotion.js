// Inline emotion cues for Fish Audio's hosted TTS.
//
// The S2/S3 models read a `[cue]` in the `text` field as a delivery direction
// instead of speaking it (S1, retiring 2026-12-31, wants `(cue)`). This module
// adds one cue per emotional run of sentences so the bot actually sounds like
// it means what it says.
//
// Why here and not in the LLM prompt: the response text has several
// destinations — Twitch chat through /say, the transcript panel, TTS. Only the
// TTS request should carry cues, so the rewriting happens in the Fish provider,
// the single point every Fish path goes through (app player, OBS voice
// overlay, VRM visemes). Chat keeps the plain sentence.
//
// The classifier is intentionally a small ordered rule table, not a model
// call: it runs on every spoken line, must never add latency, and is trivial
// to tune. When no rule fires the text is returned untouched — an over-tagged
// voice sounds worse than an untagged one.

// Words that flip a sentence's delivery. Order matters: the first match wins,
// so the stronger cues sit above the generic ones (a `jaja` beats the `!` that
// usually accompanies it, `me molesta!` is angry, not excited).
//
// `(?<!\p{L})`/`(?!\p{L})` stand in for `\b`, which is ASCII-only and would
// fail on Spanish terms that start or end with an accent ("ánimo").
const RULES = [
  {
    tag: "[laughing]",
    re: /jaj|jeje|jiji|(?<!\p{L})(?:ha){2,}(?!\p{L})|(?<!\p{L})lol(?!\p{L})|(?<!\p{L})xd+(?!\p{L})|😂|🤣/iu,
  },
  {
    tag: "[surprised]",
    re: /(?<!\p{L})wow(?!\p{L})|incre[ií]ble|no me lo (?:puedo|puede) creer|en serio|madre m[ií]a|😮|😱|😲|🤯/iu,
  },
  {
    tag: "[empathetic]",
    re: /lo siento|te entiendo|entiendo c[oó]mo|no te preocupes|ánimo|cuenta conmigo|estoy contigo/iu,
  },
  {
    tag: "[sad]",
    re: /qu[eé] pena|qu[eé] triste|(?<!\p{L})triste(?!\p{L})|l[aá]stima|desafortunadamente|por desgracia|me da pena|😢|😭/iu,
  },
  {
    tag: "[angry]",
    re: /inaceptable|me enfada|me molesta|qu[eé] rabia|cabrea|indignante|😠|😡/iu,
  },
  {
    tag: "[grateful]",
    re: /gracias|te lo agradezco|agradezc[oa]|🙏/iu,
  },
  {
    tag: "[happy]",
    re: /^\s*(?:hola|buenas|buenos d[ií]as|buenas tardes|buenas noches|hey|qu[eé] tal|saludos)/iu,
  },
  {
    tag: "[relaxed]",
    re: /^\s*(?:adi[oó]s|hasta (?:luego|pronto|mañana)|nos vemos|chao)/iu,
  },
  {
    tag: "[confident]",
    re: /por supuesto|sin duda|claro que s[ií]|te aseguro|tenlo por seguro/iu,
  },
  {
    tag: "[excited]",
    re: /!|genial|buen[ií]simo|por fin|(?<!\p{L})vamos(?!\p{L})|qu[eé] guay|qu[eé] bien|🎉|🔥|❤/iu,
  },
  {
    tag: "[curious]",
    re: /^\s*¿|\?\s*$/u,
  },
];

// A reply can change mood mid-way ("me alegra… aunque…"), but stacking a cue on
// every sentence is the failure mode Fish warns about. Three per clip is the
// cap their docs suggest and keeps the voice intelligible.
const MAX_TAGS = 3;

// S1 is the only model that wants parentheses; it is deprecated and after
// 2026-12-31 it is served by s3-pro, but a request still pinned to `s1` needs
// the old syntax today.
const S1 = /^s1\b/i;

function envFlag(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === "") return fallback;
  return !/^(?:0|false|no|off)$/i.test(raw.trim());
}

// Read per call, not at load: the test suite flips these between cases and a
// running server picks up an env change on the next line instead of a restart.
function enabled() {
  return envFlag("FISH_EMOTIONS", true);
}

// Written on the first sentence only when nothing else matched, so a wholly
// neutral reply can still sound warm ("[happy]") or be left alone ("").
function fallbackTag() {
  const raw = String(process.env.FISH_EMOTION_DEFAULT || "").trim();
  if (!raw) return "";
  const inner = raw.replace(/^[[(]|[)\]]$/g, "").trim();
  return inner ? `[${inner}]` : "";
}

function syntaxFor(model) {
  return S1.test(String(model || "")) ? "parens" : "brackets";
}

// The `[cue]` style the request itself should use.
function wrap(cue, model) {
  const inner = String(cue || "").replace(/^[[(]|[)\]]$/g, "").trim();
  if (!inner) return "";
  return syntaxFor(model) === "parens" ? `(${inner})` : `[${inner}]`;
}

// Best cue for one sentence, or "" when none of the rules apply.
function classify(sentence) {
  const text = String(sentence || "");
  if (!text.trim()) return "";
  for (const rule of RULES) {
    if (rule.re.test(text)) return rule.tag;
  }
  return "";
}

// Detects a leading cue so we never stack `[happy] [curious]` on text the model
// or the streamer already directed. A Markdown link at the start
// (`[texto](url)`) matches too, which is harmless: the line keeps whatever the
// author wrote.
const HAS_CUE = /^\s*[[(][^\])]{1,40}[\])]/;

// Adds cues in place. Returns the input unchanged when tagging is disabled, the
// text is already directed, or the tags would push it past `maxChars`.
function apply(text, { maxChars = Infinity, model = "" } = {}) {
  if (!enabled()) return text;
  const source = String(text ?? "");
  if (!source.trim() || HAS_CUE.test(source)) return source;

  // Keep the original separators: splitting on `/((?<=[.!?…])\s+)/` puts the
  // whitespace runs in the odd slots, so a reply with paragraph breaks keeps
  // them instead of collapsing to single spaces.
  const parts = source.split(/((?<=[.!?…])\s+)/);
  const fallback = fallbackTag();
  let previous = "";
  let used = 0;

  for (let i = 0; i < parts.length; i += 2) {
    const sentence = parts[i];
    if (!sentence.trim()) continue;
    let cue = classify(sentence);
    if (!cue && !previous && fallback) cue = fallback;
    if (!cue || cue === previous || used >= MAX_TAGS) continue;
    parts[i] = `${wrap(cue, model)} ${sentence}`;
    previous = cue;
    used++;
  }

  const tagged = parts.join("");
  // The provider rejects anything over the cap before it spends a request, so
  // a line that only fits untagged is better spoken flat than not spoken.
  return tagged.length > maxChars ? source : tagged;
}

module.exports = {
  apply,
  classify,
  enabled,
  syntaxFor,
  wrap,
  RULES,
  MAX_TAGS,
};
