import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, looksLikeSecret } from "../src/lib/assistant.ts";

test("answers app questions in both languages", () => {
  assert.equal(answer("¿Cómo analizo una transacción?", "es").id, "transaction");
  assert.equal(answer("How do I analyze a transaction?", "en").id, "transaction");
  assert.equal(answer("¿Riesgo bajo es seguro?", "es").id, "safe");
  assert.equal(answer("Is low risk safe?", "en").id, "safe");
  assert.equal(answer("qué es el payload", "es").id, "payload");
  assert.equal(answer("quien ve mis analisis", "es").id, "privacy");
  assert.equal(answer("olvidé mi contraseña", "es").id, "password");
  assert.match(answer("hola", "en").text, /assistant/);
});

test("refuses off-topic questions", () => {
  assert.equal(answer("¿Quién ganó el mundial?", "es").id, "fallback");
  assert.equal(answer("what's the weather", "en").id, "fallback");
});

test("detects pasted secrets and never echoes them", () => {
  const seed = "abandon ability able about above absent absorb abstract absurd abuse access accident";
  assert.ok(looksLikeSecret(seed));
  assert.ok(looksLikeSecret("0x" + "a".repeat(64)));
  const reply = answer(seed, "es");
  assert.equal(reply.id, "secret");
  assert.ok(!reply.text.includes("abandon"));
  assert.ok(!looksLikeSecret("¿Cómo analizo una wallet de Solana?"));
  assert.ok(!looksLikeSecret("EyvqeDSh2Y4ZhobJY4bF8ueEZAjRx2V3r2GDf35ktPyo"));
});
