"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { answer, SUGGESTIONS, type AssistantReply } from "@/lib/assistant";
import { t, useLang } from "@/lib/i18n";

type Message = { from: "user" | "bot"; text: string; link?: AssistantReply["link"] };

// Conversation lives only in this component's memory: nothing is sent or persisted.
export function Assistant() {
  const { lang } = useLang();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("keydown", onKey); return () => removeEventListener("keydown", onKey);
  }, [open]);

  function ask(question: string) {
    const text = question.trim();
    if (!text) return;
    const reply = answer(text, lang);
    const shown = reply.id === "secret" ? t("[Oculto por seguridad]") : text;
    setMessages((m) => [...m, { from: "user", text: shown }, { from: "bot", text: reply.text, link: reply.link }]);
    setInput("");
  }
  const submit = (e: FormEvent) => { e.preventDefault(); ask(input); };

  return <>
    {open && <section role="dialog" aria-label={t("Asistente de Alpha Shield")} className="dark:shadow-black/50 animate-sheet fixed inset-x-2 bottom-20 z-50 flex max-h-[min(560px,calc(100svh-7rem))] flex-col overflow-hidden rounded-2xl border border-white/10 bg-surface shadow-2xl sm:inset-x-auto sm:right-5 sm:w-[380px]">
      <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-violet-500/15 text-violet-300"><Icon name="chat" className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1"><p className="text-sm font-bold text-slate-100">{t("Asistente")}</p><p className="truncate text-xs text-slate-500">{t("Responde solo sobre la app · No guarda nada")}</p></div>
        <button type="button" onClick={() => setOpen(false)} aria-label={t("Cerrar")} className="press rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-slate-100"><Icon name="close" className="h-4 w-4" /></button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
        <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-md bg-white/5 px-3 py-2 text-slate-200">{answer("hola", lang).text}</p>
        {messages.map((m, i) => m.from === "user"
          ? <p key={i} className="animate-fade-up ml-auto w-fit max-w-[85%] break-words rounded-2xl rounded-br-md bg-violet-500 px-3 py-2 text-[#fffaf5]">{m.text}</p>
          : <div key={i} className="animate-fade-up w-fit max-w-[85%] space-y-2 rounded-2xl rounded-bl-md bg-white/5 px-3 py-2 text-slate-200"><p>{m.text}</p>{m.link && <Link href={m.link.href} onClick={() => setOpen(false)} className="inline-block font-semibold text-violet-300 hover:underline">{m.link.label} →</Link>}</div>)}
        <div className="flex flex-wrap gap-1.5 pt-1">{SUGGESTIONS[lang].map((s) => <button key={s} type="button" onClick={() => ask(s)} className="press rounded-full border border-white/15 px-3 py-1 text-xs text-slate-300 hover:border-violet-400/50 hover:text-slate-100">{s}</button>)}</div>
        <div ref={endRef} />
      </div>
      <form onSubmit={submit} className="flex gap-2 border-t border-white/10 p-3">
        <input className="input !py-2" value={input} onChange={(e) => setInput(e.target.value)} maxLength={300} autoComplete="off" placeholder={t("Escribí tu pregunta…")} aria-label={t("Escribí tu pregunta…")} />
        <button className="btn press !px-3" disabled={!input.trim()} aria-label={t("Enviar")}><Icon name="send" className="h-5 w-5" /></button>
      </form>
    </section>}
    <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? t("Cerrar") : t("Abrir asistente")}
      className="press fixed bottom-4 right-4 z-50 grid h-14 w-14 place-items-center rounded-full bg-violet-500 text-[#fffaf5] shadow-lg transition hover:bg-violet-600 sm:right-5">
      <Icon name={open ? "close" : "chat"} className="h-6 w-6" />
    </button>
  </>;
}
