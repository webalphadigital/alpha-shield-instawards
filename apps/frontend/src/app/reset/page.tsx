"use client";
import { LangToggle, t, useLang } from "@/lib/i18n";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { useApp } from "@/components/Providers";
import { ThemeToggle } from "@/components/ThemeToggle";
import { authErrorMessage, linkErrorFrom, validateNewPassword } from "@/lib/auth";

export default function ResetPage() {
  useLang();
  const router = useRouter();
  const { session, ready } = useApp();
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // supabase-js lee la sesion de recuperacion desde la URL del enlace del correo.
  useEffect(() => { const e = linkErrorFrom(location.hash, location.search); setLinkError(e && t(e)); }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const invalid = validateNewPassword(pw, confirm);
    if (invalid) { setError(t(invalid)); return; }
    setLoading(true); setError(null);
    try { const { error } = await getSupabase().auth.updateUser({ password: pw }); if (error) throw error; router.replace("/dashboard"); }
    catch (err) { setError(t(authErrorMessage(err))); }
    finally { setLoading(false); }
  };
  const expired = linkError ?? (ready && !session ? t("El enlace es inválido o venció. Solicita uno nuevo.") : null);
  return (
    <main className="relative mx-auto flex min-h-screen max-w-md flex-col justify-center p-5">
      <div className="absolute right-4 top-4 flex gap-2"><LangToggle /><ThemeToggle /></div>
      {expired ? (
        <div className="card space-y-4 !p-6">
          <h1 className="text-2xl font-extrabold text-slate-100">{t("Nueva contraseña")}</h1>
          <p className="err" role="alert">{expired}</p>
          <Link className="btn block w-full text-center" href="/login">{t("Volver a iniciar sesión")}</Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="card space-y-4 !p-6">
          <h1 className="text-2xl font-extrabold text-slate-100">{t("Nueva contraseña")}</h1>
          <input className="input" type="password" autoComplete="new-password" required placeholder={t("Nueva contraseña")} value={pw} onChange={(e) => setPw(e.target.value)} />
          <input className="input" type="password" autoComplete="new-password" required placeholder={t("Repetir contraseña")} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <p className="text-xs text-slate-400">{t("Mínimo 8 caracteres, con letras y números.")}</p>
          <button className="btn w-full" disabled={loading || !ready}>{loading ? t("Guardando…") : t("Guardar")}</button>
          {error && <p className="err" role="alert">{error}</p>}
        </form>
      )}
    </main>
  );
}
