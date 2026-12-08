"use client";
import { LangToggle, t, useLang } from "@/lib/i18n";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { Assistant } from "@/components/Assistant";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { useApp } from "@/components/Providers";
import { authErrorMessage, isEmailNotConfirmed, linkErrorFrom, safeNextPath, validateEmail, validateLogin, validateSignUp } from "@/lib/auth";

type Mode = "login" | "register" | "forgot";
const TITLE = { login: "Iniciar sesión", register: "Crear cuenta", forgot: "Recuperar contraseña" };

export default function LoginPage() {
  useLang();
  const { session } = useApp();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [panel, setPanel] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [canResend, setCanResend] = useState(false);
  const [next, setNext] = useState("/dashboard");
  useEffect(() => {
    setNext(safeNextPath(new URLSearchParams(location.search).get("next")));
    const linkError = linkErrorFrom(location.hash, location.search);
    if (linkError) { setError(t(linkError)); setPanel(true); }
    if (new URLSearchParams(location.search).get("next")) setPanel(true);
  }, []);
  useEffect(() => { if (session) router.replace(next); }, [session, router, next]);
  const switchMode = (m: Mode) => { setMode(m); setError(null); setInfo(null); setCanResend(false); };
  const redirectTo = () => `${location.origin}/login`;
  const attempt = async (fn: () => Promise<void>) => {
    setLoading(true); setError(null); setInfo(null);
    try { await fn(); } catch (e) { setError(t(authErrorMessage(e))); setCanResend(isEmailNotConfirmed(e)); } finally { setLoading(false); }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const invalid = mode === "login" ? validateLogin(email, pw) : mode === "register" ? validateSignUp({ name, email, password: pw, confirm }) : validateEmail(email);
    if (invalid) { setError(t(invalid)); setInfo(null); return; }
    void attempt(async () => {
      if (mode === "login") {
        const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password: pw }); if (error) throw error;
      } else if (mode === "register") {
        const { data, error } = await getSupabase().auth.signUp({ email: email.trim(), password: pw, options: { data: { display_name: name.trim() }, emailRedirectTo: redirectTo() } });
        if (error) throw error;
        // Con confirmación activa, Supabase devuelve un usuario sin identidades si el correo ya estaba registrado.
        if (data.user && data.user.identities?.length === 0) throw { code: "user_already_exists" };
        if (!data.session) { setInfo(t("Te enviamos un correo para confirmar la cuenta. Abre el enlace y después inicia sesión.")); setCanResend(true); }
      } else {
        const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/reset` }); if (error) throw error;
        setInfo(t("Si el correo existe, recibirás un enlace para restablecer la contraseña."));
      }
    });
  };
  const resend = () => {
    const invalid = validateEmail(email);
    if (invalid) { setError(t(invalid)); return; }
    void attempt(async () => {
      const { error } = await getSupabase().auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: redirectTo() } }); if (error) throw error;
      setInfo(t("Reenviamos el correo de confirmación."));
    });
  };
  const open = (m: Mode) => { switchMode(m); setPanel(true); };
  return (
    <main className="dark relative min-h-[100svh] overflow-hidden bg-page text-slate-100">
      <div aria-hidden className="welcome-bg absolute inset-0" />
      <picture>
        <source media="(min-width: 1024px)" srcSet="/welcome-desktop.webp" />
        <source media="(min-width: 640px)" srcSet="/welcome-tablet.webp" />
        <img src="/welcome-mobile.webp" alt="" aria-hidden fetchPriority="high" className="welcome-photo absolute inset-0 h-full w-full object-cover object-[50%_15%] lg:object-[70%_center]" />
      </picture>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#120c08] via-[#120c08]/70 to-[#120c08]/10 lg:bg-gradient-to-r lg:from-[#120c08] lg:via-[#120c08]/75 lg:to-transparent" />
      <div aria-hidden className="absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-[#120c08]/90 via-[#120c08]/55 to-transparent" />
      <header className="welcome-header relative z-10 flex items-center gap-2 px-5 py-5 sm:px-8 lg:px-14 lg:py-8">
        <button type="button" onClick={() => setPanel(false)} aria-label="Alpha Shield" className="mr-auto text-left max-sm:[&_.brand-tag]:hidden"><Brand size={40} tagline /></button>
        <LangToggle />
        {!panel && <button type="button" className="btn2 press inline-flex items-center gap-2 whitespace-nowrap backdrop-blur max-sm:!px-3" onClick={() => open("login")}><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" /></svg>{t("Iniciar sesión")}</button>}
      </header>
      <div className="relative z-10 mx-auto flex min-h-[calc(100svh-88px)] w-full flex-col justify-end gap-8 px-5 pb-24 sm:px-8 sm:pb-24 lg:flex-row lg:items-center lg:justify-between lg:px-14 lg:pb-16">
        <section className={"max-w-xl space-y-5 " + (panel ? "hidden lg:block" : "animate-fade-up")}>
          <p className="text-sm font-medium text-violet-300 sm:text-base">{t("Seguridad antes de firmar · Multichain")}</p>
          <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">{t("Entendé lo que firmás, ")}<span className="text-violet-300">{t("antes de firmarlo.")}</span></h1>
          <p className="max-w-md text-base text-slate-300 sm:text-lg">{t("Analizamos tus transacciones en Solana, Ethereum, Base y Celo antes de que las autorices. Sin claves privadas, sin sorpresas.")}</p>
          {!panel && <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
            <button type="button" className="btn press inline-flex items-center justify-center gap-2 !px-8 !py-3.5 text-base max-sm:w-full" onClick={() => open("register")}>{t("Comenzar")} <span aria-hidden>→</span></button>
            <Link href="/manual" className="text-center text-sm font-semibold text-slate-300 hover:text-slate-100 hover:underline">{t("Manual de usuario")}</Link>
          </div>}
        </section>
        {panel && <section className="animate-sheet w-full space-y-5 lg:max-w-md">
          <div className="flex items-start gap-3">
            <button type="button" onClick={() => setPanel(false)} aria-label={t("Volver")} className="btn2 press !px-3 lg:hidden">←</button>
            <div className="space-y-1">
              <h2 className="text-3xl font-extrabold">{t(TITLE[mode])}</h2>
              <p className="text-sm text-slate-400">{mode === "login" ? t("Qué bueno verte de nuevo. Ingresá para seguir protegiendo tus firmas.") : mode === "register" ? t("Creá tu cuenta gratis en menos de un minuto.") : t("Te enviamos un enlace para elegir una contraseña nueva.")}</p>
            </div>
          </div>
          <form onSubmit={submit} noValidate className="card space-y-4 !p-6 backdrop-blur-md !bg-surface/85">
            {mode === "register" && <label className="block space-y-1.5 text-sm font-medium text-slate-300">{t("Nombre")}<input className="input" autoComplete="name" required maxLength={80} placeholder={t("Tu nombre")} value={name} onChange={(e) => setName(e.target.value)} /></label>}
            <label className="block space-y-1.5 text-sm font-medium text-slate-300">{t("Correo")}<input className="input" type="email" autoComplete="email" required placeholder={t("nombre@correo.com")} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            {mode !== "forgot" && <label className="block space-y-1.5 text-sm font-medium text-slate-300"><span className="flex items-center justify-between">{t("Contraseña")}{mode === "login" && <button type="button" className="text-xs font-semibold text-cyan-300 hover:underline" onClick={() => switchMode("forgot")}>{t("¿La olvidaste?")}</button>}</span><input className="input" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required placeholder="••••••••" value={pw} onChange={(e) => setPw(e.target.value)} /></label>}
            {mode === "register" && <label className="block space-y-1.5 text-sm font-medium text-slate-300">{t("Repetir contraseña")}<input className="input" type="password" autoComplete="new-password" required placeholder="••••••••" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>}
            {mode === "register" && <p className="text-xs text-slate-500">{t("Mínimo 8 caracteres, con letras y números.")}</p>}
            <button className="btn w-full !py-3 text-base" disabled={loading}>{loading ? t("Procesando…") : t(TITLE[mode])}</button>
            {error && <p className="err rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2" role="alert">{error}</p>}
            {info && <p className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-300" role="status">{info}</p>}
            {canResend && <button type="button" className="text-sm font-semibold text-cyan-300 hover:underline" disabled={loading} onClick={resend}>{t("Reenviar correo de confirmación")}</button>}
          </form>
          <p className="text-center text-sm text-slate-400">
            {mode === "login" ? t("¿No tenés cuenta? ") : t("¿Ya tenés cuenta? ")}
            <button type="button" className="font-semibold text-violet-300 hover:underline" onClick={() => switchMode(mode === "login" ? "register" : "login")}>{mode === "login" ? t("Crear cuenta") : t("Iniciar sesión")}</button>
          </p>
          <p className="text-center text-xs text-slate-500">{t("Nunca te vamos a pedir claves privadas ni frases semilla. · ")}<Link href="/manual" className="font-semibold text-cyan-300 hover:underline">{t("Manual de usuario")}</Link></p>
        </section>}
      </div>
      <Assistant />
    </main>
  );
}
