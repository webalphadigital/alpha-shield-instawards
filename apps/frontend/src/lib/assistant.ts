// Rule-based help assistant. No imports, no network, no storage: it answers only from the
// fixed app knowledge below, so nothing a user types leaves the browser or reaches other users.

export type AssistantLang = "es" | "en";
export interface AssistantReply { id: string; text: string; link?: { href: string; label: string } }

interface Intent { id: string; keys: string[]; es: string; en: string; link?: { href: string; es: string; en: string } }

const INTENTS: Intent[] = [
  { id: "greeting", keys: ["hola", "buenas", "buen dia", "hi", "hello", "hey"],
    es: "¡Hola! Soy el asistente de Alpha Shield. Preguntame cómo analizar una transacción, qué significa el puntaje o cómo usar cualquier sección.",
    en: "Hi! I'm the Alpha Shield assistant. Ask me how to analyze a transaction, what the score means, or how to use any section." },
  { id: "what", keys: ["alpha shield", "para que sirve", "que hace la app", "la app", "the app", "about"],
    es: "Alpha Shield revisa una transacción antes de que la firmes: la decodifica, la simula sin firmarla ni enviarla, busca amenazas y te da un puntaje de riesgo con una recomendación.",
    en: "Alpha Shield checks a transaction before you sign it: it decodes it, simulates it without signing or sending it, looks for threats and gives you a risk score with a recommendation." },
  { id: "keys", keys: ["clave privada", "claves privadas", "frase semilla", "seed", "private key", "mnemonic", "robar", "fondos", "steal", "funds"],
    es: "Alpha Shield nunca te pide claves privadas ni frases semilla, y nunca firma ni envía transacciones. Si alguien te las pide, es una estafa.",
    en: "Alpha Shield never asks for private keys or seed phrases, and never signs or sends transactions. If someone asks for them, it's a scam." },
  { id: "transaction", keys: ["analizar transaccion", "analizar una transaccion", "transaccion", "firmar", "analyze transaction", "transaction", "sign"],
    es: "Andá a Analizar → Analizar transacción, elegí la red, pegá la dirección pública de la wallet firmante y la transacción sin firmar, y tocá \"Analizar antes de firmar\".",
    en: "Go to Analyze → Analyze transaction, pick the network, paste the signing wallet's public address and the unsigned transaction, then tap \"Analyze before signing\".",
    link: { href: "/analyze?mode=transaction", es: "Analizar transacción", en: "Analyze transaction" } },
  { id: "payload", keys: ["payload", "base64", "json", "formato", "format"],
    es: "El payload es la transacción sin firmar que te pide la dApp. En Solana es texto Base64; en las redes EVM (Ethereum, Base y Celo) es un JSON con el chainId de la red y \"from\" igual a tu wallet.",
    en: "The payload is the unsigned transaction the dApp asks you to sign. On Solana it's Base64 text; on EVM networks (Ethereum, Base and Celo) it's JSON with the network chainId and \"from\" set to your wallet." },
  { id: "examples", keys: ["ejemplo", "probar", "prueba", "demo", "example", "try"],
    es: "Debajo del campo de la transacción están los botones de Ejemplos: cargan una transferencia o una aprobación ilimitada de demostración para probar sin una transacción real.",
    en: "Under the transaction field there are Examples buttons: they load a demo transfer or unlimited approval so you can try it without a real transaction.",
    link: { href: "/analyze?mode=transaction", es: "Probar un ejemplo", en: "Try an example" } },
  { id: "wallet", keys: ["analizar wallet", "analizar una wallet", "revisar wallet", "saldo", "analyze wallet", "balance"],
    es: "En Analizar → Analizar wallet elegís la red, pegás una dirección pública y ves saldo, actividad y amenazas de esa red. Es solo lectura: no conecta ni firma.",
    en: "In Analyze → Analyze wallet, pick the network and paste a public address to see that network's balance, activity and threats. It's read-only: it never connects or signs.",
    link: { href: "/analyze?mode=wallet", es: "Analizar wallet", en: "Analyze wallet" } },
  { id: "score", keys: ["puntaje", "score", "nivel", "riesgo", "risk", "level", "0 a 100"],
    es: "El puntaje va de 0 a 100: cuanto más alto, más riesgo. Los niveles son bajo, moderado, alto y crítico, y cada informe trae una recomendación.",
    en: "The score goes from 0 to 100: the higher, the riskier. Levels are low, moderate, high and critical, and every report includes a recommendation." },
  { id: "safe", keys: ["riesgo bajo", "es seguro", "garantia", "seguro", "low risk", "is it safe", "safe", "guarantee"],
    es: "Riesgo bajo no es una garantía: significa que las reglas y fuentes disponibles no encontraron problemas. Revisá siempre el destino, el monto y los permisos.",
    en: "Low risk is not a guarantee: it means the available rules and sources found no issues. Always check the destination, amount and permissions." },
  { id: "recommendation", keys: ["recomendacion", "no firmar", "revisar antes", "recommendation", "do not sign"],
    es: "Las recomendaciones son: \"Sin alertas: revisá y decidí\", \"Revisar antes de firmar\", \"No firmar\" y \"No se pudo evaluar por completo\". Si falta información, nunca se marca como segura.",
    en: "Recommendations are \"No alerts: review and decide\", \"Review before signing\", \"Do not sign\" and \"Couldn't fully assess\". If data is missing, it's never marked as safe." },
  { id: "simulation", keys: ["simulacion", "simular", "simulation", "simulate"],
    es: "La simulación prueba la transacción contra el nodo RPC sin firmarla ni enviarla. En Solana se ejecuta completa (simulateTransaction). En Ethereum, Base y Celo es una vista previa con eth_call: dice si revertiría y estima el gas, pero no muestra cambios de saldo. Si falla, el análisis no la marca como segura.",
    en: "The simulation tests the transaction against the RPC node without signing or sending it. On Solana the full transaction runs (simulateTransaction). On Ethereum, Base and Celo it's an eth_call preview: it shows whether it would revert and estimates gas, but not balance changes. If it fails, the analysis doesn't mark it safe." },
  { id: "signer", keys: ["firmante", "no coincide", "wallet incorrecta", "signer", "mismatch", "doesn't match"],
    es: "Si dice que la wallet no es la firmante, la dirección que pegaste no coincide con la que firma la transacción. Copiá la dirección correcta desde tu wallet.",
    en: "If it says the wallet isn't the signer, the address you pasted doesn't match the one signing the transaction. Copy the right address from your wallet." },
  { id: "networks", keys: ["red", "redes", "solana", "ethereum", "base", "celo", "mainnet", "devnet", "network", "chain", "blockchain"],
    es: "Alpha Shield trabaja con Solana Devnet (red de pruebas), Ethereum, Base y Celo; el selector de la barra superior muestra solo las que están activas en el servidor. Solana Mainnet todavía no está activa.",
    en: "Alpha Shield supports Solana Devnet (test network), Ethereum, Base and Celo; the top bar selector only shows the ones live on the server. Solana Mainnet isn't live yet.",
    link: { href: "/multichain", es: "Ver redes", en: "See networks" } },
  { id: "history", keys: ["historial", "guardado", "anteriores", "history", "saved", "past"],
    es: "Cada análisis queda guardado en Historial. Podés filtrar por red y abrir cualquier informe completo.",
    en: "Every analysis is saved in History. You can filter by network and open any full report.",
    link: { href: "/history", es: "Abrir historial", en: "Open history" } },
  { id: "privacy", keys: ["quien ve", "privacidad", "privado", "otros usuarios", "mis datos", "privacy", "private", "who can see", "other users", "my data"],
    es: "Tus análisis son privados: solo los ve tu cuenta. Este asistente corre en tu navegador, no envía lo que escribís a ningún servidor y no guarda la conversación.",
    en: "Your analyses are private: only your account can see them. This assistant runs in your browser, sends nothing you type to any server and doesn't store the conversation." },
  { id: "connect", keys: ["conectar", "metamask", "phantom", "connect"],
    es: "Desde la barra superior o desde Wallets podés conectar una wallet de Solana o una EVM como MetaMask. Solo se lee tu dirección pública.",
    en: "From the top bar or Wallets you can connect a Solana wallet or an EVM wallet like MetaMask. Only your public address is read.",
    link: { href: "/wallets", es: "Ir a Wallets", en: "Go to Wallets" } },
  { id: "report", keys: ["reportar", "amenaza", "estafa", "sospechosa", "report", "threat", "scam", "suspicious"],
    es: "En Inteligencia podés reportar una dirección sospechosa con su severidad. Queda como \"reportada\", con confianza baja, hasta que se verifique.",
    en: "In Intelligence you can report a suspicious address with a severity. It stays \"reported\", with low confidence, until verified.",
    link: { href: "/threats", es: "Reportar una dirección", en: "Report an address" } },
  { id: "account", keys: ["crear cuenta", "registrar", "registro", "cuenta", "sign up", "register", "account"],
    es: "En la bienvenida tocá \"Comenzar\", completá nombre, correo y una contraseña de al menos 8 caracteres con letras y números, y confirmá desde el correo.",
    en: "On the welcome screen tap \"Get started\", enter your name, email and a password of at least 8 characters with letters and numbers, then confirm from the email." },
  { id: "email", keys: ["correo", "mail", "confirmacion", "no llega", "no me llego", "email", "confirmation"],
    es: "Revisá spam y promociones. En el inicio de sesión podés tocar \"Reenviar correo de confirmación\". Si dice que se alcanzó el límite de correos, esperá unos minutos.",
    en: "Check spam and promotions. On the sign-in screen you can tap \"Resend confirmation email\". If it says the email limit was reached, wait a few minutes." },
  { id: "password", keys: ["contrasena", "olvide", "olvidaste", "recuperar", "password", "forgot", "reset"],
    es: "En el inicio de sesión tocá \"¿La olvidaste?\", ingresá tu correo y abrí el enlace para elegir una contraseña nueva.",
    en: "On the sign-in screen tap \"Forgot it?\", enter your email and open the link to choose a new password." },
  { id: "logout", keys: ["salir", "cerrar sesion", "logout", "log out", "sign out"],
    es: "Tocá \"Salir\" en la barra superior para cerrar sesión.", en: "Tap \"Sign out\" in the top bar." },
  { id: "theme", keys: ["modo oscuro", "modo claro", "tema", "oscuro", "dark", "light mode", "theme"],
    es: "Tocá el botón del sol o la luna en la barra superior para cambiar entre modo claro y oscuro. Tu elección queda guardada.",
    en: "Tap the sun or moon button in the top bar to switch between light and dark mode. Your choice is saved." },
  { id: "language", keys: ["idioma", "ingles", "espanol", "language", "english", "spanish"],
    es: "Tocá el botón EN/ES en la barra superior para cambiar el idioma de toda la app.",
    en: "Tap the EN/ES button in the top bar to switch the whole app's language." },
  { id: "manual", keys: ["manual", "ayuda", "guia", "tutorial", "help", "guide"],
    es: "El manual explica cada sección paso a paso.", en: "The guide explains every section step by step.",
    link: { href: "/manual", es: "Abrir el manual", en: "Open the guide" } },
  { id: "thanks", keys: ["gracias", "genial", "perfecto", "thanks", "thank you", "great"],
    es: "¡De nada! Si tenés otra duda sobre la app, preguntame.", en: "You're welcome! Ask me anything else about the app." },
];

const FALLBACK = {
  es: "Solo puedo responder sobre Alpha Shield y cómo usarlo. Probá con una de las preguntas sugeridas o abrí el manual.",
  en: "I can only answer questions about Alpha Shield and how to use it. Try one of the suggested questions or open the guide.",
};
const SECRET_WARNING = {
  es: "Eso parece una frase semilla o una clave privada. No la compartas con nadie, ni acá ni en ninguna web. Alpha Shield nunca la necesita. No la guardé ni la envié a ningún lado.",
  en: "That looks like a seed phrase or a private key. Never share it with anyone, here or on any website. Alpha Shield never needs it. It wasn't stored or sent anywhere.",
};

export const SUGGESTIONS: Record<AssistantLang, string[]> = {
  es: ["¿Cómo analizo una transacción?", "¿Riesgo bajo es seguro?", "¿Qué es el payload?", "¿Quién ve mis análisis?"],
  en: ["How do I analyze a transaction?", "Is low risk safe?", "What is the payload?", "Who can see my analyses?"],
};

export function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[¿?¡!.,;:()"]/g, " ").replace(/\s+/g, " ").trim();
}

/** Detects pasted secrets (seed phrases or private keys) so they are never echoed back. */
export function looksLikeSecret(text: string): boolean {
  const value = text.trim();
  if (/\b(0x)?[0-9a-fA-F]{64}\b/.test(value)) return true;
  if (/\b[1-9A-HJ-NP-Za-km-z]{80,90}\b/.test(value)) return true;
  if (/^\[\s*\d{1,3}(\s*,\s*\d{1,3}){31,}\s*\]$/.test(value)) return true;
  const words = value.toLowerCase().split(/\s+/);
  return words.length >= 12 && words.length <= 24 && words.every((w) => /^[a-z]{3,8}$/.test(w));
}

export function answer(question: string, lang: AssistantLang): AssistantReply {
  if (looksLikeSecret(question)) return { id: "secret", text: SECRET_WARNING[lang] };
  const q = ` ${normalize(question)} `;
  let best: Intent | null = null; let bestScore = 0;
  for (const intent of INTENTS) {
    let score = 0;
    for (const key of intent.keys) if (q.includes(` ${normalize(key)} `) || (key.includes(" ") && q.includes(normalize(key)))) score += key.split(" ").length * 2;
    if (score > bestScore) { best = intent; bestScore = score; }
  }
  if (!best) return { id: "fallback", text: FALLBACK[lang], link: { href: "/manual", label: lang === "en" ? "Open the guide" : "Abrir el manual" } };
  return { id: best.id, text: best[lang], link: best.link && { href: best.link.href, label: best.link[lang] } };
}
