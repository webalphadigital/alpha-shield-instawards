import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSignUp, validateLogin, validateNewPassword, safeNextPath, authErrorMessage, isEmailNotConfirmed, linkErrorFrom } from "../src/lib/auth.ts";

const ok = { name: "Ana Pérez", email: "ana@example.com", password: "clave1234", confirm: "clave1234" };

test("registro válido", () => assert.equal(validateSignUp(ok), null));
test("registro: nombre obligatorio", () => assert.match(validateSignUp({ ...ok, name: " " }), /nombre/));
test("registro: correo inválido", () => assert.match(validateSignUp({ ...ok, email: "ana@" }), /correo/));
test("registro: contraseña corta", () => assert.match(validateSignUp({ ...ok, password: "a1", confirm: "a1" }), /8 caracteres/));
test("registro: contraseña sin números", () => assert.match(validateSignUp({ ...ok, password: "abcdefgh", confirm: "abcdefgh" }), /letras y números/));
test("registro: confirmación distinta", () => assert.match(validateSignUp({ ...ok, confirm: "clave12345" }), /no coinciden/));
test("login exige correo y contraseña", () => {
  assert.equal(validateLogin("ana@example.com", "x"), null);
  assert.match(validateLogin("", "x"), /correo/);
  assert.match(validateLogin("ana@example.com", ""), /contraseña/);
});
test("nueva contraseña", () => {
  assert.equal(validateNewPassword("nueva1234", "nueva1234"), null);
  assert.match(validateNewPassword("nueva1234", "otra1234"), /no coinciden/);
});
test("safeNextPath bloquea redirecciones externas", () => {
  assert.equal(safeNextPath("/history"), "/history");
  assert.equal(safeNextPath("/analysis/abc?x=1"), "/analysis/abc?x=1");
  for (const bad of [null, "", "https://evil.com", "//evil.com", "/\\evil.com", "/login", "/reset"]) assert.equal(safeNextPath(bad), "/dashboard");
});
test("errores de Supabase en español", () => {
  assert.equal(authErrorMessage({ code: "invalid_credentials", message: "Invalid login credentials" }), "Correo o contraseña incorrectos.");
  assert.match(authErrorMessage({ message: "User already registered" }), /Ya existe una cuenta/);
  assert.match(authErrorMessage({ message: "Email not confirmed" }), /no está confirmado/);
  assert.match(authErrorMessage({ code: "over_email_send_rate_limit" }), /demasiados correos/i);
  assert.match(authErrorMessage(new Error("algo raro")), /No se pudo completar/);
});
test("detecta correo sin confirmar", () => {
  assert.ok(isEmailNotConfirmed({ code: "email_not_confirmed" }));
  assert.ok(!isEmailNotConfirmed({ code: "invalid_credentials" }));
});
test("enlace vencido en el hash", () => {
  assert.match(linkErrorFrom("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired", ""), /venció/);
  assert.equal(linkErrorFrom("#access_token=abc&type=recovery", ""), null);
});
