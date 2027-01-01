// Lógica compartilhada das notificações push do Tempo Bom.
// Monta a mensagem (alerta do INMET ou resumo do dia) e envia para os inscritos.
const webpush = require("web-push");
const { getStore } = require("@netlify/blobs");
const { obterParaEnvio, expirar } = require("./assinaturas");

const SITE = process.env.URL || "https://tempobom.netlify.app";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

// Store de inscrições. Usa credenciais manuais (deploy via CLI não auto-configura).
function storePush() {
  const siteID = process.env.BLOBS_SITE_ID;
  const token = process.env.BLOBS_TOKEN;
  if (siteID && token) return getStore({ name: "push-subs", siteID, token, consistency: "strong" });
  return getStore({ name: "push-subs", consistency: "strong" }); // fallback: ambiente auto-configurado
}

const WMO = {
  0: "Céu limpo", 1: "Predominantemente limpo", 2: "Parcialmente nublado", 3: "Nublado",
  45: "Névoa", 48: "Névoa com geada", 51: "Garoa fraca", 53: "Garoa", 55: "Garoa forte",
  56: "Garoa congelante", 57: "Garoa congelante forte", 61: "Chuva fraca", 63: "Chuva",
  65: "Chuva forte", 66: "Chuva congelante", 67: "Chuva congelante forte", 71: "Neve fraca",
  73: "Neve", 75: "Neve forte", 77: "Grãos de neve", 80: "Pancadas fracas", 81: "Pancadas de chuva",
  82: "Pancadas fortes", 85: "Pancadas de neve", 86: "Pancadas de neve fortes", 95: "Tempestade",
  96: "Tempestade com granizo", 99: "Tempestade forte com granizo",
};
const NEVE = [71, 73, 75, 77, 85, 86]; // 80 a 82 são pancadas de chuva
const WMO_ICON = (c) => (c >= 95 ? "⛈️" : NEVE.includes(c) ? "🌨️" : c >= 51 ? "🌧️" : c >= 45 ? "🌫️" : c === 3 ? "☁️" : c >= 1 ? "⛅" : "☀️");

const ESPERA_MAX = 8000;       // ms por consulta/envio: um serviço lento não trava os demais
const VALIDADE = 12 * 3600;    // s: aviso não entregue em 12 h já não vale para hoje
const ENVIOS_JUNTOS = 10;

function configurarVapid() {
  const pub = process.env.VAPID_PUBLIC;
  const priv = process.env.VAPID_PRIVATE;
  const subject = process.env.VAPID_SUBJECT || SITE;
  if (!pub || !priv) throw new Error("VAPID keys não configuradas");
  webpush.setVapidDetails(subject, pub, priv);
}

// Monta a mensagem para um local. Prioriza alerta do INMET; senão, resumo do dia.
async function montarMensagem(loc) {
  if (!loc || loc.lat == null || loc.lon == null) return null;
  const nome = loc.name || "sua região";

  // 1) Alerta do INMET (usa nossa própria função já publicada)
  try {
    const ra = await fetch(`${SITE}/.netlify/functions/alertas?lat=${loc.lat}&lon=${loc.lon}`, { signal: AbortSignal.timeout(ESPERA_MAX) });
    if (ra.ok) {
      const da = await ra.json();
      const a = (da.avisos || [])[0];
      if (a) {
        const risco = (a.riscos && a.riscos[0]) ? a.riscos[0] : "Alerta meteorológico ativo para a sua região.";
        return {
          title: `⚠️ ${a.descricao}${a.severidade ? " · " + a.severidade : ""} em ${nome}`,
          body: risco.length > 160 ? risco.slice(0, 157) + "…" : risco,
          tag: "tb-alerta",
        };
      }
    }
  } catch { /* segue para o resumo */ }

  // 2) Resumo do dia
  try {
    const p = new URLSearchParams({
      latitude: loc.lat, longitude: loc.lon,
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      timezone: "auto", forecast_days: "1",
    });
    const r = await fetch(`${FORECAST_URL}?${p}`, { signal: AbortSignal.timeout(ESPERA_MAX) });
    if (!r.ok) return null;
    const d = (await r.json()).daily;
    if (!d || !d.temperature_2m_max) return null;
    const code = d.weather_code[0];
    const tmax = Math.round(d.temperature_2m_max[0]);
    const tmin = Math.round(d.temperature_2m_min[0]);
    const chuva = (d.precipitation_probability_max || [])[0] ?? 0;
    const extra = chuva >= 40 ? ` · ${chuva}% de chuva` : "";
    return {
      title: `${WMO_ICON(code)} Tempo hoje em ${nome}`,
      body: `${WMO[code] || "Previsão"}. Mín ${tmin}° / máx ${tmax}°${extra}.`,
      tag: "tb-resumo",
    };
  } catch { return null; }
}

// Envia uma notificação a todos os inscritos. Remove inscrições expiradas (404/410).
async function enviarParaTodos(mensagemFixa) {
  configurarVapid();
  const store = storePush();
  const { blobs } = await store.list();
  let total = 0, enviados = 0, removidos = 0, falhas = 0;

  // Quem está no mesmo local recebe a mesma mensagem: consulta uma vez só.
  const mensagens = new Map();
  function mensagemDo(loc) {
    if (!loc) return null;
    const chave = `${Number(loc.lat).toFixed(2)},${Number(loc.lon).toFixed(2)},${loc.name}`;
    if (!mensagens.has(chave)) mensagens.set(chave, montarMensagem(loc));
    return mensagens.get(chave);
  }

  async function enviarPara(b) {
    let candidata;
    try { candidata = await obterParaEnvio(store, b.key); } catch { falhas++; return; }
    if (!candidata) return;
    total++;
    const { key, entry, sub } = candidata;
    const reg = entry.data;

    const msg = mensagemFixa || (await mensagemDo(reg.loc));
    if (!msg) return;

    const tag = msg.tag || "tb";
    const payload = JSON.stringify({ title: msg.title, body: msg.body, tag, url: SITE });
    try {
      await webpush.sendNotification(sub, payload, { TTL: VALIDADE, topic: tag, timeout: ESPERA_MAX });
      enviados++;
    } catch (err) {
      if (err && (err.statusCode === 404 || err.statusCode === 410)) {
        try { if (await expirar(store, key, entry, sub)) removidos++; } catch { falhas++; }
      } else { falhas++; }
    }
  }

  // Vários envios ao mesmo tempo, para todos receberem antes do limite de tempo da função.
  const fila = blobs.values();
  await Promise.all(Array.from({ length: ENVIOS_JUNTOS }, async () => { for (const b of fila) await enviarPara(b); }));
  return { total, enviados, removidos, falhas };
}

module.exports = { montarMensagem, enviarParaTodos, configurarVapid, storePush };
