// Emotion cues for the Fish request text. Pure functions, no network: the
// provider's own suite (fish.test.js) covers how they reach the wire, and this
// one covers what they say.
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const emotion = require("../fishEmotion");

beforeEach(() => {
  delete process.env.FISH_EMOTIONS;
  delete process.env.FISH_EMOTION_DEFAULT;
});

afterEach(() => {
  delete process.env.FISH_EMOTIONS;
  delete process.env.FISH_EMOTION_DEFAULT;
});

describe("classify", () => {
  it("picks the cue a Spanish sentence calls for", () => {
    expect(emotion.classify("Hola a todos")).toBe("[happy]");
    expect(emotion.classify("¿Qué juego es ese?")).toBe("[curious]");
    expect(emotion.classify("Jajaja, qué bueno")).toBe("[laughing]");
    expect(emotion.classify("¡Me molesta mucho!")).toBe("[angry]");
    expect(emotion.classify("Gracias por el apoyo")).toBe("[grateful]");
    expect(emotion.classify("Lo siento mucho")).toBe("[empathetic]");
    expect(emotion.classify("Qué triste")).toBe("[sad]");
    expect(emotion.classify("¡Qué genial!")).toBe("[excited]");
    expect(emotion.classify("Nos vemos luego")).toBe("[relaxed]");
  });

  it("never tags a sentence that matches no rule", () => {
    expect(emotion.classify("El juego se llama Hollow Knight.")).toBe("");
    expect(emotion.classify("")).toBe("");
  });
});

describe("apply", () => {
  it("tags a greeting before it is spoken", () => {
    expect(emotion.apply("Hola a todos")).toBe("[happy] Hola a todos");
  });

  it("follows a mood change instead of tagging every sentence", () => {
    expect(emotion.apply("Hola. ¿Cómo estás?")).toBe("[happy] Hola. [curious] ¿Cómo estás?");
    // Same cue twice in a row is one run: the second sentence stays plain.
    expect(emotion.apply("Hola. Buenas noches.")).toBe("[happy] Hola. Buenas noches.");
  });

  it("caps the number of cues per clip", () => {
    const tagged = emotion.apply("Hola. ¿Qué tal? Jajaja. ¡Genial!");
    expect(tagged).toBe("[happy] Hola. [curious] ¿Qué tal? [laughing] Jajaja. ¡Genial!");
    expect(tagged.match(/\[/g)).toHaveLength(emotion.MAX_TAGS);
  });

  it("leaves text that already carries a cue alone", () => {
    expect(emotion.apply("[sad] Lo siento mucho")).toBe("[sad] Lo siento mucho");
  });

  it("keeps paragraph breaks", () => {
    expect(emotion.apply("Hola.\n\n¿Qué tal?")).toBe("[happy] Hola.\n\n[curious] ¿Qué tal?");
  });

  it("returns the input untouched when disabled", () => {
    process.env.FISH_EMOTIONS = "0";
    expect(emotion.enabled()).toBe(false);
    expect(emotion.apply("Hola a todos")).toBe("Hola a todos");
  });

  it("can force a cue when no rule matches", () => {
    process.env.FISH_EMOTION_DEFAULT = "[happy]";
    expect(emotion.apply("El juego se llama Hollow Knight.")).toBe("[happy] El juego se llama Hollow Knight.");
    // The forced cue must not override a rule that did match.
    expect(emotion.apply("¿Qué juego es ese?")).toBe("[curious] ¿Qué juego es ese?");
  });

  it("uses the S1 parenthesis syntax when the model is s1", () => {
    expect(emotion.apply("Hola", { model: "s1" })).toBe("(happy) Hola");
    expect(emotion.apply("Hola", { model: "s2.1-pro-free" })).toBe("[happy] Hola");
  });

  it("drops the cues rather than push the line past the provider cap", () => {
    const text = "Hola. " + "x".repeat(990);
    expect(text.length).toBeLessThanOrEqual(1000);
    expect(emotion.apply(text, { maxChars: 1000 })).toBe(text);
  });

  it("reports the syntax a model expects", () => {
    expect(emotion.syntaxFor("s2.1-pro-free")).toBe("brackets");
    expect(emotion.syntaxFor("s3-pro")).toBe("brackets");
    expect(emotion.syntaxFor("s1")).toBe("parens");
  });
});
