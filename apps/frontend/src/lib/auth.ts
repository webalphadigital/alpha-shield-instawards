// Sin imports: también lo cargan las pruebas con `node --test`.

export const PASSWORD_MIN_LENGTH = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SignUpInput { name: string; email: string; password: string; confirm: string }

export function validateEmail(email: string): string | null {
  if (!email.trim()) return "Ingresa tu correo.";
  return EMAIL_RE.test(email.trim()) ? null : "El correo no tiene un formato válido.";
}

export function validatePassword(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "La contraseña debe combinar letras y números.";
  return null;
}

export function validateNewPassword(password: string, confirm: string): string | null {
  return validatePassword(password) ?? (password === confirm ? null : "Las contraseñas no coinciden.");
}

export function validateSignUp({ name, email, password, confirm }: SignUpInput): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2) return "Ingresa tu nombre (mínimo 2 caracteres).";
  if (trimmed.length > 80) return "El nombre no puede superar los 80 caracteres.";
  return validateEmail(email) ?? validateNewPassword(password, confirm);
}

export function validateLogin(email: string, password: string): string | null {
  return validateEmail(email) ?? (password ? null : "Ingresa tu contraseña.");
}

/** Solo rutas internas: evita redirecciones abiertas a otros dominios. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/dashboard";
  if (next === "/login" || next.startsWith("/login?") || next.startsWith("/reset")) return "/dashboard";
  return next;
}

const BY_CODE: Record<string, string> = {
  invalid_credentials: "Correo o contraseña incorrectos.",
  email_not_confirmed: "Tu correo todavía no está confirmado. Revisa tu bandeja de entrada o reenvía el correo de confirmación.",
  user_already_exists: "Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.",
  email_exists: "Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.",
  weak_password: "La contraseña es demasiado débil. Usa al menos 8 caracteres con letras y números.",
  same_password: "La nueva contraseña debe ser distinta de la anterior.",
  over_email_send_rate_limit: "Se enviaron demasiados correos. Espera unos minutos e intenta de nuevo.",
  over_request_rate_limit: "Demasiados intentos. Espera unos minutos e intenta de nuevo.",
  signup_disabled: "El registro de nuevas cuentas está deshabilitado.",
  email_address_invalid: "El correo no es válido o no está permitido.",
  validation_failed: "Revisa los datos ingresados.",
  otp_expired: "El enlace es inválido o venció. Solicita uno nuevo.",
  session_not_found: "Tu sesión venció. Vuelve a iniciar sesión.",
  session_expired: "Tu sesión venció. Vuelve a iniciar sesión.",
};

/** Traduce errores de Supabase Auth (por `code` o por mensaje) a mensajes claros en español. */
export function authErrorMessage(error: unknown): string {
  const e = (error ?? {}) as { code?: unknown; message?: unknown; status?: unknown };
  const code = typeof e.code === "string" ? e.code : "";
  if (code === "supabase_not_configured") return "El inicio de sesión no está disponible: falta la configuración de Supabase en este despliegue.";
  if (BY_CODE[code]) return BY_CODE[code];
  const msg = typeof e.message === "string" ? e.message.toLowerCase() : "";
  if (msg.includes("invalid login credentials")) return BY_CODE.invalid_credentials;
  if (msg.includes("email not confirmed")) return BY_CODE.email_not_confirmed;
  if (msg.includes("already registered")) return BY_CODE.user_already_exists;
  if (msg.includes("rate limit")) return BY_CODE.over_email_send_rate_limit;
  if (msg.includes("expired") || msg.includes("invalid")) return BY_CODE.otp_expired;
  if (msg.includes("failed to fetch") || msg.includes("network")) return "No se pudo conectar con el servicio de autenticación.";
  return "No se pudo completar la operación. Intenta de nuevo.";
}

export function isEmailNotConfirmed(error: unknown): boolean {
  const e = (error ?? {}) as { code?: unknown; message?: unknown };
  return e.code === "email_not_confirmed" || (typeof e.message === "string" && e.message.toLowerCase().includes("email not confirmed"));
}

/** Lee el error que Supabase agrega al hash o a la query del enlace del correo (p. ej. enlace vencido). */
export function linkErrorFrom(hash: string, search: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const query = new URLSearchParams(search.replace(/^\?/, ""));
  const code = params.get("error_code") ?? query.get("error_code");
  const description = params.get("error_description") ?? query.get("error_description");
  if (!code && !description && !params.get("error") && !query.get("error")) return null;
  return authErrorMessage({ code: code ?? "otp_expired", message: description ?? "" });
}
