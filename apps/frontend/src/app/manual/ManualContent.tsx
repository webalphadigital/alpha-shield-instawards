"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ScrollReveal } from "@/components/ScrollReveal";
import { Assistant } from "@/components/Assistant";
import { RECOMMENDATION, RISK_LEVEL } from "@/lib/risk-labels";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth";
import { LangToggle, t, useLang } from "@/lib/i18n";

const SECTIONS: Array<[string, string]> = [
  ["que-es", "Qué es Alpha Shield"],
  ["cuenta", "Tu cuenta"],
  ["red", "Elegir la red"],
  ["transaccion", "Analizar una transacción"],
  ["wallet", "Analizar una wallet"],
  ["resultado", "Entender el resultado"],
  ["historial", "Historial"],
  ["conectar", "Conectar tu wallet"],
  ["amenazas", "Inteligencia de amenazas"],
  ["apariencia", "Modo claro, oscuro e idioma"],
  ["seguridad", "Seguridad y límites"],
  ["faq", "Preguntas frecuentes"],
];

const FAQ: Array<[string, string]> = [
  ["¿Alpha Shield puede mover mis fondos?", "No. Nunca pide claves privadas ni frases semilla, y no firma ni envía transacciones. Solo analiza datos públicos y transacciones sin firmar."],
  ["¿“Riesgo bajo” significa que es seguro?", "No es una garantía. Significa que las reglas y fuentes disponibles no detectaron problemas. Revisá siempre el destino, el monto y los permisos."],
  ["No me llegó el correo de confirmación", "Revisá spam y promociones. Desde la pantalla de inicio de sesión podés tocar “Reenviar correo de confirmación”. Si el error dice que se alcanzó el límite de correos, esperá unos minutos."],
  ["El análisis dice que la wallet no es la firmante", "La dirección que pegaste no coincide con la que firma la transacción. Copiá la dirección correcta desde tu wallet."],
  ["¿En qué redes puedo analizar una wallet?", "En todas las redes activas del selector. En las redes EVM se ven el saldo, la cantidad de transacciones enviadas y si es un contrato; el historial completo necesita un indexador. El análisis de transacciones funciona en todas las redes habilitadas."],
  ["¿Quién ve mis análisis?", "Solo vos. Cada análisis queda asociado a tu cuenta."],
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section id={id} className="card scroll-mt-6 space-y-3"><h2 className="text-xl font-bold text-slate-100">{title}</h2><div className="space-y-3 text-sm leading-relaxed text-slate-300">{children}</div></section>;
}
function Steps({ items }: { items: ReactNode[] }) {
  return <ol className="space-y-2">{items.map((item, i) => <li key={i} className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-violet-500/15 text-xs font-bold text-violet-300">{i + 1}</span><span>{item}</span></li>)}</ol>;
}
const Tip = ({ children }: { children: ReactNode }) => <p className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-cyan-200">{children}</p>;

function BodyEs() {
  return <>
      <div className="min-w-0 space-y-5">
        <Section id="que-es" title="Qué es Alpha Shield">
          <p>Alpha Shield es una capa de seguridad preventiva para Web3. Antes de que autorices una transacción, la analiza, la simula en la red sin firmarla ni enviarla y te muestra un puntaje de riesgo con una recomendación clara.</p>
          <p>Funciona con varias redes, como Solana, Ethereum, Base y Celo, y también puede revisar una wallet pública.</p>
        </Section>

        <Section id="cuenta" title="Tu cuenta">
          <p><strong>Crear una cuenta</strong></p>
          <Steps items={[<>En la pantalla de inicio tocá <strong>Crear cuenta</strong>.</>, <>Completá tu nombre, tu correo y una contraseña de al menos {PASSWORD_MIN_LENGTH} caracteres que combine letras y números.</>, <>Abrí el correo de confirmación y tocá el enlace. Después ya podés iniciar sesión.</>]} />
          <p><strong>Recuperar la contraseña</strong></p>
          <Steps items={[<>En la pantalla de inicio tocá <strong>¿La olvidaste?</strong> e ingresá tu correo.</>, <>Abrí el enlace que te llega y elegí una contraseña nueva.</>]} />
          <p>Para cerrar sesión, tocá <strong>Salir</strong> en la barra superior.</p>
        </Section>

        <Section id="red" title="Elegir la red">
          <p>En la barra superior hay un selector con las redes habilitadas. Elegí la red de la transacción que querés revisar: cada red usa su propio adaptador. Las redes marcadas como “(pruebas)”, como Solana Devnet, son redes de prueba sin dinero real.</p>
          <p>En <strong>Redes</strong> ves qué redes están operativas y cuáles están planificadas.</p>
        </Section>

        <Section id="transaccion" title="Analizar una transacción">
          <Steps items={[<>Andá a <strong>Analizar</strong> y elegí <strong>Analizar transacción</strong>.</>, <>Elegí la blockchain.</>, <>Pegá la <strong>dirección pública de la wallet firmante</strong>.</>, <>Pegá la <strong>transacción sin firmar</strong> que te pide la aplicación. En Solana es un texto en Base64; en Ethereum y Base es un objeto JSON con el <code>chainId</code> de la red y <code>from</code> igual a tu wallet.</>, <>Tocá <strong>Analizar antes de firmar</strong>.</>]} />
          <Tip>¿Querés probar sin una transacción real? Usá los botones de <strong>Ejemplos</strong> debajo del campo: cargan una transferencia o una aprobación ilimitada de demostración.</Tip>
        </Section>

        <Section id="wallet" title="Analizar una wallet">
          <Steps items={[<>En <strong>Analizar</strong>, elegí <strong>Analizar wallet</strong> y la red.</>, <>Pegá una dirección pública y tocá <strong>Analizar wallet</strong>.</>, <>Revisá las pestañas <strong>Resumen</strong> (saldo y tokens), <strong>Actividad</strong>, <strong>Tokens</strong> y <strong>Amenazas</strong>.</>]} />
          <p>Es una consulta de solo lectura: no conecta ni firma con tu wallet.</p>
        </Section>

        <Section id="resultado" title="Entender el resultado">
          <p>El informe muestra un <strong>puntaje de 0 a 100</strong>: cuanto más alto, más riesgo. Los niveles son:</p>
          <div className="flex flex-wrap gap-2">{Object.entries(RISK_LEVEL).map(([key, level]) => <span key={key} className={`rounded-full border px-3 py-1 text-xs font-semibold ${level.badge}`}>{level.label}</span>)}</div>
          <p>Debajo aparece la <strong>recomendación</strong>:</p>
          <ul className="space-y-2">{Object.entries(RECOMMENDATION).map(([key, rec]) => <li key={key} className={`rounded-xl border p-3 ${rec.tone}`}><p className="font-semibold text-slate-100">{rec.label}</p><p className="text-slate-400">{rec.detail}</p></li>)}</ul>
          <p>El detalle está ordenado en pestañas:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Hallazgos:</strong> los problemas detectados, con su severidad y la evidencia.</li>
            <li><strong>Qué hace:</strong> cada operación decodificada, como una transferencia o una aprobación de tokens, con montos y destinos.</li>
            <li><strong>Simulación:</strong> el resultado de ejecutar la transacción en la red sin firmarla ni enviarla.</li>
            <li><strong>Explicación:</strong> un resumen en lenguaje simple. No cambia el puntaje ni aprueba nada.</li>
          </ul>
        </Section>

        <Section id="historial" title="Historial">
          <p>Cada análisis queda guardado en <strong>Historial</strong>. Podés filtrar por red y abrir cualquier análisis para ver el informe completo. El panel de inicio muestra tus análisis recientes y cuántos tuvieron riesgo alto o la recomendación “No firmar”.</p>
        </Section>

        <Section id="conectar" title="Conectar tu wallet">
          <p>Desde la barra superior o desde <strong>Wallets</strong> podés conectar una wallet de Solana o una wallet EVM como MetaMask. Alpha Shield solo lee tu dirección pública; nunca te pide firmar desde la app.</p>
        </Section>

        <Section id="amenazas" title="Inteligencia de amenazas">
          <p>En <strong>Inteligencia</strong> podés reportar una dirección sospechosa con su severidad y una nota. El reporte queda como “reportado”, con confianza baja, hasta que se verifique. Los indicadores de una red no se aplican automáticamente a otras.</p>
        </Section>

        <Section id="apariencia" title="Modo claro, oscuro e idioma">
          <p>Tocá el botón del sol o la luna, en la barra superior o en la pantalla de inicio, para cambiar entre modo claro y oscuro. Tocá <strong>EN</strong> / <strong>ES</strong> para cambiar el idioma. Tu elección queda guardada en este navegador. La primera vez se usa la configuración de tu sistema.</p>
        </Section>

        <Section id="seguridad" title="Seguridad y límites">
          <ul className="list-disc space-y-1 pl-5">
            <li>Nunca ingreses claves privadas ni frases semilla. Alpha Shield no las pide nunca.</li>
            <li>Alpha Shield no firma ni envía transacciones.</li>
            <li>Un resultado sin alertas no es una garantía de seguridad. Si falta información, el sistema no lo marca como seguro.</li>
            <li>Si la simulación falla o la wallet no coincide con la firmante, el análisis lo indica.</li>
          </ul>
        </Section>

        <Section id="faq" title="Preguntas frecuentes">
          <div className="space-y-2">{FAQ.map(([q, a]) => <details key={q} className="group rounded-xl border border-white/10 p-3"><summary className="cursor-pointer list-none font-semibold text-slate-100 marker:hidden"><span className="mr-2 inline-block text-violet-300 transition group-open:rotate-90">›</span>{q}</summary><p className="mt-2 text-slate-400">{a}</p></details>)}</div>
        </Section>
      </div>
  </>;
}

const SECTIONS_EN: Array<[string, string]> = [
  ["que-es", "What Alpha Shield is"],
  ["cuenta", "Your account"],
  ["red", "Choosing a network"],
  ["transaccion", "Analyze a transaction"],
  ["wallet", "Analyze a wallet"],
  ["resultado", "Reading the result"],
  ["historial", "History"],
  ["conectar", "Connect your wallet"],
  ["amenazas", "Threat intelligence"],
  ["apariencia", "Light, dark and language"],
  ["seguridad", "Security and limits"],
  ["faq", "FAQ"],
];

const FAQ_EN: Array<[string, string]> = [
  ["Can Alpha Shield move my funds?", "No. It never asks for private keys or seed phrases, and it never signs or sends transactions. It only analyzes public data and unsigned transactions."],
  ["Does “Low risk” mean it's safe?", "It's not a guarantee. It means the available rules and sources found no issues. Always check the destination, amount and permissions."],
  ["I didn't get the confirmation email", "Check spam and promotions. On the sign-in screen you can tap “Resend confirmation email”. If the error says the email limit was reached, wait a few minutes."],
  ["The analysis says the wallet isn't the signer", "The address you pasted doesn't match the one signing the transaction. Copy the right address from your wallet."],
  ["On which networks can I analyze a wallet?", "On every live network in the selector. On EVM networks you see the balance, outgoing transaction count and whether it's a contract; full history needs an indexer. Transaction analysis works on every enabled network."],
  ["Who can see my analyses?", "Only you. Every analysis is tied to your account."],
];

function BodyEn() {
  return <div className="min-w-0 space-y-5">
    <Section id="que-es" title="What Alpha Shield is">
      <p>Alpha Shield is a preventive security layer for Web3. Before you approve a transaction, it analyzes it, simulates it on-chain without signing or sending it, and shows you a risk score with a clear recommendation.</p>
      <p>It works across several networks, such as Solana, Ethereum, Base and Celo, and it can also review a public wallet.</p>
    </Section>

    <Section id="cuenta" title="Your account">
      <p><strong>Create an account</strong></p>
      <Steps items={[<>On the start screen, tap <strong>Create account</strong>.</>, <>Enter your name, your email and a password of at least {PASSWORD_MIN_LENGTH} characters mixing letters and numbers.</>, <>Open the confirmation email and tap the link. Then you can sign in.</>]} />
      <p><strong>Reset your password</strong></p>
      <Steps items={[<>On the start screen, tap <strong>Forgot it?</strong> and enter your email.</>, <>Open the link you receive and choose a new password.</>]} />
      <p>To sign out, tap <strong>Sign out</strong> in the top bar.</p>
    </Section>

    <Section id="red" title="Choosing a network">
      <p>The top bar has a selector with the enabled networks. Pick the network of the transaction you want to check: each network uses its own adapter. Networks marked “(test)”, like Solana Devnet, are test networks with no real money.</p>
      <p>Under <strong>Networks</strong> you can see which networks are live and which are planned.</p>
    </Section>

    <Section id="transaccion" title="Analyze a transaction">
      <Steps items={[<>Go to <strong>Analyze</strong> and choose <strong>Analyze transaction</strong>.</>, <>Pick the blockchain.</>, <>Paste the <strong>signing wallet public address</strong>.</>, <>Paste the <strong>unsigned transaction</strong> the app asks you to sign. On Solana it's Base64 text; on Ethereum and Base it's a JSON object with the network <code>chainId</code> and <code>from</code> set to your wallet.</>, <>Tap <strong>Analyze before signing</strong>.</>]} />
      <Tip>Want to try it without a real transaction? Use the <strong>Examples</strong> buttons under the field: they load a demo transfer or unlimited approval.</Tip>
    </Section>

    <Section id="wallet" title="Analyze a wallet">
      <Steps items={[<>In <strong>Analyze</strong>, choose <strong>Analyze wallet</strong> and the network.</>, <>Paste a public address and tap <strong>Analyze wallet</strong>.</>, <>Check the <strong>Summary</strong> (balance and tokens), <strong>Activity</strong>, <strong>Tokens</strong> and <strong>Threats</strong> tabs.</>]} />
      <p>It's a read-only lookup: it never connects to or signs with your wallet.</p>
    </Section>

    <Section id="resultado" title="Reading the result">
      <p>The report shows a <strong>score from 0 to 100</strong>: the higher, the riskier. The levels are:</p>
      <div className="flex flex-wrap gap-2">{Object.entries(RISK_LEVEL).map(([key, level]) => <span key={key} className={`rounded-full border px-3 py-1 text-xs font-semibold ${level.badge}`}>{level.label}</span>)}</div>
      <p>Below it you'll see the <strong>recommendation</strong>:</p>
      <ul className="space-y-2">{Object.entries(RECOMMENDATION).map(([key, rec]) => <li key={key} className={`rounded-xl border p-3 ${rec.tone}`}><p className="font-semibold text-slate-100">{rec.label}</p><p className="text-slate-400">{rec.detail}</p></li>)}</ul>
      <p>Details are organized in tabs:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Findings:</strong> detected issues, with severity and evidence.</li>
        <li><strong>What it does:</strong> each decoded operation, such as a transfer or token approval, with amounts and destinations.</li>
        <li><strong>Simulation:</strong> the result of running the transaction on-chain without signing or sending it.</li>
        <li><strong>Explanation:</strong> a plain-language summary. It doesn't change the score or approve anything.</li>
      </ul>
    </Section>

    <Section id="historial" title="History">
      <p>Every analysis is saved in <strong>History</strong>. You can filter by network and open any analysis to see the full report. The home screen shows your recent analyses and how many were high risk or “Do not sign”.</p>
    </Section>

    <Section id="conectar" title="Connect your wallet">
      <p>From the top bar or from <strong>Wallets</strong> you can connect a Solana wallet or an EVM wallet like MetaMask. Alpha Shield only reads your public address; it never asks you to sign from the app.</p>
    </Section>

    <Section id="amenazas" title="Threat intelligence">
      <p>In <strong>Intelligence</strong> you can report a suspicious address with a severity and a note. The report stays “reported”, with low confidence, until it's verified. Indicators from one network are never applied to others automatically.</p>
    </Section>

    <Section id="apariencia" title="Light, dark and language">
      <p>Tap the sun or moon button, in the top bar or on the start screen, to switch between light and dark mode. Tap <strong>EN</strong> / <strong>ES</strong> to switch language. Your choices are saved in this browser; the first time, your system settings are used.</p>
    </Section>

    <Section id="seguridad" title="Security and limits">
      <ul className="list-disc space-y-1 pl-5">
        <li>Never enter private keys or seed phrases. Alpha Shield never asks for them.</li>
        <li>Alpha Shield never signs or sends transactions.</li>
        <li>A result with no alerts is not a safety guarantee. If information is missing, it is never marked as safe.</li>
        <li>If the simulation fails or the wallet doesn't match the signer, the analysis says so.</li>
      </ul>
    </Section>

    <Section id="faq" title="FAQ">
      <div className="space-y-2">{FAQ_EN.map(([q, a]) => <details key={q} className="group rounded-xl border border-white/10 p-3"><summary className="cursor-pointer list-none font-semibold text-slate-100 marker:hidden"><span className="mr-2 inline-block text-violet-300 transition group-open:rotate-90">›</span>{q}</summary><p className="mt-2 text-slate-400">{a}</p></details>)}</div>
    </Section>
  </div>;
}

export function ManualContent() {
  const { lang } = useLang();
  const sections = lang === "en" ? SECTIONS_EN : SECTIONS;
  return <div className="mx-auto max-w-6xl p-4 md:p-6">
    <ScrollReveal />
    <header className="mb-6 flex flex-wrap items-center gap-3">
      <Link href="/dashboard" aria-label="Alpha Shield"><Brand size={36} tagline /></Link>
      <div className="ml-auto flex items-center gap-2"><LangToggle /><ThemeToggle /><Link href="/dashboard" className="btn">{t("Ir a la app")}</Link></div>
    </header>
    <div className="animate-fade-up mb-6 space-y-2">
      <p className="text-xs font-semibold uppercase tracking-[.2em] text-cyan-300">{t("Manual de usuario")}</p>
      <h1 className="text-3xl font-extrabold text-slate-100">{t("Cómo usar Alpha Shield")}</h1>
      <p className="max-w-2xl text-slate-400">{t("Todo lo que necesitás para revisar una transacción o una wallet antes de firmar, paso a paso.")}</p>
    </div>
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
      <nav aria-label={t("Contenido")} className="nav-scroll min-w-0 lg:sticky lg:top-6 lg:self-start">
        <ul className="flex gap-1 overflow-x-auto whitespace-nowrap text-sm lg:flex-col lg:whitespace-normal">
          {sections.map(([id, label]) => <li key={id}><a href={"#" + id} className="block rounded-lg px-3 py-1.5 text-slate-400 transition hover:bg-white/5 hover:text-slate-100">{label}</a></li>)}
        </ul>
      </nav>
      {lang === "en" ? <BodyEn /> : <BodyEs />}
    </div>
    <Assistant />
  </div>;
}
