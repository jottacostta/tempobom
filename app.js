"use strict";

/* Tempo Bom — previsão do tempo grátis via Open-Meteo (sem chave/API key) */

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const AQI_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const RAINVIEWER_URL = "https://api.rainviewer.com/public/weather-maps.json";
// Netlify Function (proxy do INMET). Absoluta p/ funcionar mesmo fora do Netlify.
const ALERTAS_URL = "https://tempobom.netlify.app/.netlify/functions/alertas";
const NOTICIAS_URL = "https://tempobom.netlify.app/.netlify/functions/noticias";
// API pública do RadarMeteorológico (grátis, CORS liberado): ranking de
// temperaturas, base de municípios (IBGE) e alertas do INMET (fallback).
const RADAR_BASE = "https://radarmeteorologico.com.br/api/v1";

// Mapeamento dos códigos WMO -> { descrição, emoji dia, emoji noite }
const WMO = {
  0:  ["Céu limpo", "☀️", "🌙"],
  1:  ["Predomintemente limpo", "🌤️", "🌙"],
  2:  ["Parcialmente nublado", "⛅", "☁️"],
  3:  ["Nublado", "☁️", "☁️"],
  45: ["Névoa", "🌫️", "🌫️"],
  48: ["Névoa com geada", "🌫️", "🌫️"],
  51: ["Garoa fraca", "🌦️", "🌦️"],
  53: ["Garoa", "🌦️", "🌦️"],
  55: ["Garoa forte", "🌧️", "🌧️"],
  56: ["Garoa congelante", "🌧️", "🌧️"],
  57: ["Garoa congelante forte", "🌧️", "🌧️"],
  61: ["Chuva fraca", "🌦️", "🌦️"],
  63: ["Chuva", "🌧️", "🌧️"],
  65: ["Chuva forte", "🌧️", "🌧️"],
  66: ["Chuva congelante", "🌧️", "🌧️"],
  67: ["Chuva congelante forte", "🌧️", "🌧️"],
  71: ["Neve fraca", "🌨️", "🌨️"],
  73: ["Neve", "🌨️", "🌨️"],
  75: ["Neve forte", "❄️", "❄️"],
  77: ["Grãos de neve", "🌨️", "🌨️"],
  80: ["Pancadas fracas", "🌦️", "🌦️"],
  81: ["Pancadas de chuva", "🌧️", "🌧️"],
  82: ["Pancadas fortes", "⛈️", "⛈️"],
  85: ["Pancadas de neve", "🌨️", "🌨️"],
  86: ["Pancadas de neve fortes", "❄️", "❄️"],
  95: ["Tempestade", "⛈️", "⛈️"],
  96: ["Tempestade com granizo", "⛈️", "⛈️"],
  99: ["Tempestade forte com granizo", "⛈️", "⛈️"],
};

function wmoInfo(code, isDay = true) {
  const e = WMO[code] || ["—", "❓", "❓"];
  return { desc: e[0], icon: isDay ? e[1] : e[2] };
}

// ---------- elementos ----------
const $ = (id) => document.getElementById(id);
const els = {
  form: $("searchForm"), input: $("searchInput"), sug: $("suggestions"),
  geoBtn: $("geoBtn"), themeBtn: $("themeBtn"),
  placeholder: $("placeholder"), error: $("error"),
  current: $("current"), hourlySec: $("hourlySec"), dailySec: $("dailySec"),
  place: $("place"), updated: $("updated"), currentIcon: $("currentIcon"),
  temp: $("temp"), desc: $("desc"), feels: $("feels"),
  humidity: $("humidity"), precip: $("precip"), wind: $("wind"), uv: $("uv"),
  hourly: $("hourly"), daily: $("daily"), content: $("content"),
  aqiSec: $("aqiSec"), aqiBadge: $("aqiBadge"), aqiLabel: $("aqiLabel"),
  aqiPm25: $("aqiPm25"), aqiPm10: $("aqiPm10"),
  radarSec: $("radarSec"), radarPlay: $("radarPlay"), radarTime: $("radarTime"),
  radarPlace: $("radarPlace"), radarSummary: $("radarSummary"), radarRainChart: $("radarRainChart"),
  radarTimelineRange: $("radarTimelineRange"), radarLabelStart: $("radarLabelStart"), radarLabelEnd: $("radarLabelEnd"),
  alertsSec: $("alertsSec"), alerts: $("alerts"),
  installBtn: $("installBtn"), iosHint: $("iosHint"), notifyBtn: $("notifyBtn"),
  favsBar: $("favsBar"), saveBtn: $("saveBtn"), shareBtn: $("shareBtn"),
  minutecastSec: $("minutecastSec"), mcIco: $("mcIco"), mcText: $("mcText"), mcBars: $("mcBars"), mcEnd: $("mcEnd"),
  wearSec: $("wearSec"), wearText: $("wearText"), wearChips: $("wearChips"),
  detailsSec: $("detailsSec"), detailsGrid: $("detailsGrid"),
  sunmoonSec: $("sunmoonSec"), sunrise: $("sunrise"), sunset: $("sunset"), daylight: $("daylight"),
  moonEmoji: $("moonEmoji"), moonName: $("moonName"), sunArc: $("sunArc"),
  uvSec: $("uvSec"), uvNow: $("uvNow"), uvPeak: $("uvPeak"), uvBars: $("uvBars"), uvDays: $("uvDays"),
  activitiesSec: $("activitiesSec"), activities: $("activities"),
  tipText: $("tipText"), newsSec: $("newsSec"), news: $("news"),
  rankSec: $("rankSec"), rankHot: $("rankHot"), rankCold: $("rankCold"),
  scene: $("scene"), detailRows: $("detailRows"),
  bottomNav: $("bottomNav"), viewTitle: $("viewTitle"), homeShortcuts: $("homeShortcuts"),
  alertSummary: $("alertSummary"), asTitle: $("asTitle"), asSub: $("asSub"),
  navAlertBadge: $("navAlertBadge"), alertsEmpty: $("alertsEmpty"), airEmpty: $("airEmpty"),
};

// estado da localização/dados atualmente exibidos (para salvar e compartilhar)
let currentData = null;
let currentLoc = null;

// A Open-Meteo devolve horários na hora local da cidade, sem fuso ("2026-12-26T14:00").
// Para mostrar, usa o próprio texto; para comparar com o relógio, converte aqui.
function instante(data, iso) { return Date.parse(iso + "Z") - (data.utc_offset_seconds || 0) * 1000; }
function horaDe(iso) { return iso.slice(11, 16); }

// utilitário de hora
function hhmm(d) { return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }

// ---------- instalação do PWA ----------
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();           // impede o mini-banner automático
  deferredPrompt = e;
  els.installBtn.hidden = false; // mostra nosso botão "Instalar app"
});
window.addEventListener("appinstalled", () => {
  els.installBtn.hidden = true;
  els.iosHint.hidden = true;
  deferredPrompt = null;
});
els.installBtn.addEventListener("click", async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    els.installBtn.hidden = true;
  } else {
    // iOS/Safari não suporta o prompt: mostra instruções.
    els.iosHint.hidden = !els.iosHint.hidden;
  }
});
(function initInstall() {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  if (standalone) { els.installBtn.hidden = true; return; } // já instalado
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (isIOS) els.installBtn.hidden = false; // iOS: botão abre as instruções
})();

// ---------- notificações (alertas e resumo do tempo) ----------
// Em segundo plano via Web Push: o usuário ativa no botão 🔔, o app se inscreve
// no push do navegador e um servidor agendado (Netlify) envia o resumo do dia e
// alertas do INMET mesmo com o app fechado. Quando o app está aberto, também
// mostra avisos imediatos (chuva a caminho / alerta ativo).
const NOTIFY_ON = "tb-notify";        // "1" quando o usuário ativou
const NOTIFY_LAST = "tb-notify-last"; // controle para não repetir no mesmo dia
const VAPID_PUBLIC = "BOGY0OEo3IAOREaXkiA23d8Dlw9uClz7gVLg6-WQ7ljCBZC0Gz7-HOrthvQgYR5YKs0fvLQVUKiwjNhFit6Cpso";
const SUBSCRIBE_URL = "https://tempobom.netlify.app/.netlify/functions/subscribe";

function notifySupported() {
  return "Notification" in window && "serviceWorker" in navigator && window.isSecureContext;
}
function notifyEnabled() {
  try { return localStorage.getItem(NOTIFY_ON) === "1" && Notification.permission === "granted"; }
  catch { return false; }
}
function updateNotifyBtn() {
  if (!notifySupported()) { els.notifyBtn.hidden = true; return; }
  els.notifyBtn.hidden = false;
  const on = notifyEnabled();
  els.notifyBtn.textContent = on ? "🔔" : "🔕";
  els.notifyBtn.classList.toggle("on", on);
  els.notifyBtn.title = on ? "Notificações ativadas (toque para desligar)" : "Ativar alertas e notificações";
}

// Mensagem flutuante (feedback visível ao ativar/desativar).
let toastTimer = null;
function notifyToast(msg, tipo) {
  let t = document.getElementById("tbToast");
  if (!t) { t = document.createElement("div"); t.id = "tbToast"; t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg;
  t.className = "toast show" + (tipo === "erro" ? " erro" : tipo === "ok" ? " ok" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = "toast"; }, 6500);
}

function urlB64ToUint8Array(base64) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

// Inscreve no push e envia a inscrição + local para o servidor.
async function pushSubscribe() {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlB64ToUint8Array(VAPID_PUBLIC),
    });
  }
  await enviarInscricao(sub);
  return sub;
}
async function enviarInscricao(sub) {
  const loc = currentLoc ? { lat: currentLoc.lat, lon: currentLoc.lon, name: currentLoc.name } : null;
  let ok = false;
  try {
    ok = (await fetch(SUBSCRIBE_URL, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscription: sub, loc }),
    })).ok;
  } catch { /* sem rede */ }
  if (!ok) throw Object.assign(new Error("inscrição não gravada"), { servidor: true });
}
// Atualiza o local no servidor quando o usuário troca de cidade (e refaz a
// inscrição, se o navegador a descartou ou se a ativação tinha falhado).
async function syncPushLocation() {
  if (!notifyEnabled()) return;
  try {
    await pushSubscribe();
  } catch {}
}

els.notifyBtn.addEventListener("click", async () => {
  if (!notifySupported()) {
    notifyToast("Este navegador não suporta notificações. Tente instalar o app (⬇) ou use o Chrome.", "erro");
    return;
  }
  // já ativo -> desliga (remove inscrição do servidor)
  if (notifyEnabled()) {
    try { localStorage.setItem(NOTIFY_ON, "0"); } catch {}
    updateNotifyBtn();
    notifyToast("Notificações desativadas.", "ok");
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        // Capture a prova de posse antes de cancelar a inscrição local.
        const subscription = sub.toJSON();
        // Primeiro no aparelho: continua a funcionar sem internet.
        try { await sub.unsubscribe(); } catch {}
        await fetch(SUBSCRIBE_URL, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription }) });
      }
    } catch {}
    return;
  }

  // pede permissão (precisa do gesto do clique)
  let perm = Notification.permission;
  if (perm === "denied") {
    notifyToast("As notificações estão bloqueadas para este site. Toque no cadeado 🔒 na barra do navegador → Permissões → Notificações → Permitir.", "erro");
    return;
  }
  notifyToast("Pedindo permissão…");
  try { perm = await Notification.requestPermission(); } catch {}
  if (perm !== "granted") {
    notifyToast(perm === "denied"
      ? "Permissão negada. Para ativar depois, toque no cadeado 🔒 → Notificações → Permitir."
      : "Permissão não concedida. Toque no sino de novo para tentar.", "erro");
    return;
  }

  try { localStorage.setItem(NOTIFY_ON, "1"); } catch {}
  updateNotifyBtn();
  // inscreve no push em segundo plano
  try {
    await pushSubscribe();
    notifyToast("Notificações ativadas! Você receberá alertas e o resumo do dia.", "ok");
    sendNotify("🔔 Tudo pronto!", "Você será avisado sobre alertas de tempo severo, chuva a caminho e o resumo diário — mesmo com o app fechado.", "tb-welcome");
  } catch (e) {
    // sem servidor ou sem push (ex.: iOS fora do modo instalado): mantém avisos com o app aberto
    notifyToast(e.servidor
      ? "Por enquanto, só avisos com o app aberto: o servidor não respondeu. Vamos tentar de novo quando você abrir o app."
      : "Avisos ativados enquanto o app estiver aberto. Para receber com o app fechado, instale o app (⬇).", e.servidor ? "erro" : "ok");
  }
  if (currentData && currentLoc) maybeNotifyWeather(currentData, currentLoc.name);
});

// Mostra uma notificação local (usada quando o app está aberto).
async function sendNotify(title, body, tag) {
  if (!notifyEnabled()) return;
  const opts = { body, tag, icon: "icon-192.png", badge: "icon-192.png", lang: "pt-BR", renotify: true };
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg && reg.showNotification) { await reg.showNotification(title, opts); return; }
    new Notification(title, opts);
  } catch { try { new Notification(title, opts); } catch {} }
}

// Controle para não repetir a mesma notificação no mesmo dia/local.
function notifiedToday(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(NOTIFY_LAST) || "{}");
    const hoje = new Date().toISOString().slice(0, 10);
    if (raw.dia !== hoje) return false;
    return (raw.keys || []).includes(key);
  } catch { return false; }
}
function marcarNotificado(key) {
  try {
    const hoje = new Date().toISOString().slice(0, 10);
    let raw = JSON.parse(localStorage.getItem(NOTIFY_LAST) || "{}");
    if (raw.dia !== hoje) raw = { dia: hoje, keys: [] };
    if (!raw.keys.includes(key)) raw.keys.push(key);
    localStorage.setItem(NOTIFY_LAST, JSON.stringify(raw));
  } catch {}
}

// Gera as notificações de chuva a caminho e resumo do dia a partir da previsão.
function maybeNotifyWeather(data, name) {
  if (!notifyEnabled() || !data || !data.hourly) return;
  const local = name || "seu local";
  const h = data.hourly;
  const start = nowHourIndex(data);

  // 1) Chuva a caminho nas próximas ~6h (probabilidade alta)
  const limite = Math.min(start + 6, h.time.length);
  for (let i = start + 1; i < limite; i++) {
    const prob = h.precipitation_probability[i] ?? 0;
    if (prob >= 70) {
      const hora = h.time[i].slice(11, 13);
      const key = "chuva-" + h.time[i].slice(0, 13);
      if (!notifiedToday(key)) {
        sendNotify(`🌧️ Chuva a caminho em ${local}`, `${prob}% de chance de chuva por volta das ${hora}h. Leve o guarda-chuva!`, "tb-chuva");
        marcarNotificado(key);
      }
      break;
    }
  }

  // 2) Resumo do dia (uma vez por dia por local)
  const d = data.daily;
  if (d && d.temperature_2m_max) {
    const key = "resumo-" + local;
    if (!notifiedToday(key)) {
      const tmax = Math.round(d.temperature_2m_max[0]);
      const tmin = Math.round(d.temperature_2m_min[0]);
      const info = wmoInfo(d.weather_code[0], true);
      const chuva = d.precipitation_probability_max ? (d.precipitation_probability_max[0] ?? 0) : 0;
      const extra = chuva >= 40 ? ` · ${chuva}% de chuva` : "";
      sendNotify(`${info.icon} Tempo hoje em ${local}`, `${info.desc}. Mín ${tmin}° / máx ${tmax}°${extra}.`, "tb-resumo");
      marcarNotificado(key);
    }
  }
}

// ---------- tema (segue o sistema por padrão) ----------
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");
function systemTheme() { return prefersDark.matches ? "dark" : "light"; }
function savedTheme() { try { return localStorage.getItem("tb-theme"); } catch { return null; } }

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  els.themeBtn.textContent = theme === "dark" ? "🌙" : "☀️";
  // atualiza a cor da barra do navegador/sistema
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.setAttribute("content", theme === "dark" ? "#0b1120" : "#eef4fe");
}

function initTheme() {
  applyTheme(savedTheme() || systemTheme());
}

// Enquanto o usuário não escolher manualmente, acompanha o sistema ao vivo.
prefersDark.addEventListener("change", () => {
  if (!savedTheme()) applyTheme(systemTheme());
});

// Botão: define uma escolha manual que passa a prevalecer sobre o sistema.
els.themeBtn.addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  applyTheme(cur);
  try { localStorage.setItem("tb-theme", cur); } catch {}
});

// ---------- busca de cidade (autocomplete) ----------
let sugTimer = null;
let sugPedido = 0; // muda a cada tecla/busca: resposta de um pedido antigo é ignorada
function cancelarSugestoes() { clearTimeout(sugTimer); sugPedido++; }
els.input.addEventListener("input", () => {
  cancelarSugestoes();
  const q = els.input.value.trim();
  if (q.length < 2) { hideSuggestions(); return; }
  sugTimer = setTimeout(() => fetchSuggestions(q), 300);
});

async function fetchSuggestions(q) {
  const meu = sugPedido;
  try {
    // Busca em paralelo: municípios BR (RadarMeteorológico, com IBGE) + global (Open-Meteo).
    const [br, mundo] = await Promise.all([
      fetch(`${RADAR_BASE}/cidades?q=${encodeURIComponent(q)}`).then((r) => r.ok ? r.json() : null).catch(() => null),
      fetch(`${GEO_URL}?name=${encodeURIComponent(q)}&count=6&language=pt&format=json`).then((r) => r.json()).catch(() => null),
    ]);

    if (meu !== sugPedido) return;

    const lista = [];
    const vistos = new Set();   // chave genérica nome|uf
    const nomesBR = new Set();  // nomes de municípios já vindos do Radar (p/ evitar duplicar com BR do Open-Meteo)
    // 1) Municípios brasileiros primeiro (têm IBGE -> alertas precisos)
    (br && br.cidades || []).slice(0, 6).forEach((c) => {
      const nome = (c.nome || "").toLowerCase();
      const chave = `${nome}|${c.uf}`;
      if (vistos.has(chave)) return; vistos.add(chave); nomesBR.add(nome);
      lista.push({ name: c.nome, lat: c.latitude, lon: c.longitude,
        region: `${c.uf}, Brasil`, ibge: c.ibge, capital: !!c.capital });
    });
    // 2) Completa com resultados globais (não-BR ou que faltaram)
    (mundo && mundo.results || []).forEach((p) => {
      const nome = (p.name || "").toLowerCase();
      const chave = `${nome}|${p.admin1 || ""}`;
      if (p.country_code === "BR" && nomesBR.has(nome)) return; // já listado pelo Radar
      if (vistos.has(chave)) return; vistos.add(chave);
      lista.push({ name: p.name, lat: p.latitude, lon: p.longitude,
        region: [p.admin1, p.country].filter(Boolean).join(", "), ibge: null, capital: false });
    });

    renderSuggestions(lista.slice(0, 7));
  } catch { if (meu === sugPedido) hideSuggestions(); }
}

function renderSuggestions(list) {
  if (!list.length) { hideSuggestions(); return; }
  els.sug.innerHTML = "";
  list.forEach((p) => {
    const li = document.createElement("li");
    const cap = p.capital ? ' <span class="sug-cap">★</span>' : "";
    li.innerHTML = `<div>${escapeHtml(p.name)}${cap}</div><div class="sug-sub">${escapeHtml(p.region)}</div>`;
    li.addEventListener("click", () => {
      hideSuggestions();
      els.input.value = p.name;
      loadWeather(p.lat, p.lon, p.name, p.region, p.ibge);
    });
    els.sug.appendChild(li);
  });
  els.sug.hidden = false;
}
function hideSuggestions() { cancelarSugestoes(); els.sug.hidden = true; els.sug.innerHTML = ""; }
document.addEventListener("click", (e) => {
  if (!els.form.contains(e.target)) hideSuggestions();
});

els.form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = els.input.value.trim();
  if (!q) return;
  hideSuggestions();
  try {
    // 1) Tenta municípios brasileiros (RadarMeteorológico, com IBGE)
    try {
      const rb = await fetch(`${RADAR_BASE}/cidades?q=${encodeURIComponent(q)}`);
      if (rb.ok) {
        const c = ((await rb.json()).cidades || [])[0];
        if (c) { loadWeather(c.latitude, c.longitude, c.nome, `${c.uf}, Brasil`, c.ibge); return; }
      }
    } catch { /* cai no Open-Meteo */ }
    // 2) Fallback global (Open-Meteo)
    const url = `${GEO_URL}?name=${encodeURIComponent(q)}&count=1&language=pt&format=json`;
    const data = await (await fetch(url)).json();
    const p = (data.results || [])[0];
    if (!p) { showError("Cidade não encontrada. Tente outro nome."); return; }
    const region = [p.admin1, p.country].filter(Boolean).join(", ");
    loadWeather(p.latitude, p.longitude, p.name, region);
  } catch { showError("Erro ao buscar a cidade."); }
});

// ---------- geolocalização ----------
els.geoBtn.addEventListener("click", () => {
  if (!navigator.geolocation) { showError("Seu navegador não suporta geolocalização."); return; }
  els.geoBtn.textContent = "…";
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      els.geoBtn.textContent = "📍";
      const { latitude, longitude } = pos.coords;
      const { name, region } = await reverseGeocode(latitude, longitude);
      loadWeather(latitude, longitude, name, region);
    },
    () => { els.geoBtn.textContent = "📍"; showError("Não foi possível obter sua localização."); },
    { timeout: 10000 }
  );
});

// ---------- carregar previsão ----------
let pedidoAtual = 0;    // número da última cidade pedida: respostas de pedidos antigos são ignoradas
let carregadoEm = 0;    // quando a previsão da tela chegou
let ultimaTentativa = 0;
async function loadWeather(lat, lon, name, region, ibge) {
  const meu = ++pedidoAtual;
  ultimaTentativa = Date.now();
  showError(null);
  els.content.classList.add("loading");
  try {
    const params = new URLSearchParams({
      latitude: lat, longitude: lon,
      current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,surface_pressure,cloud_cover,wind_direction_10m",
      hourly: "temperature_2m,weather_code,precipitation_probability,is_day,uv_index,dew_point_2m,visibility",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset,daylight_duration,wind_speed_10m_max",
      minutely_15: "precipitation",
      timezone: "auto", forecast_days: "14",
    });
    const r = await fetch(`${FORECAST_URL}?${params}`);
    const data = r.ok ? await r.json() : null;
    if (meu !== pedidoAtual) return;
    if (!data || !data.current) {
      showError("O serviço de previsão está fora do ar agora. Tente de novo em alguns minutos.");
      return;
    }
    // só troca de cidade depois que a previsão dela chegou
    currentLoc = { lat: +lat, lon: +lon, name, region, ibge: ibge || null };
    carregadoEm = Date.now();
    lastAqi = null;
    render(data, name, region);
    maybeNotifyWeather(data, name);
    syncPushLocation();
    loadAqi(lat, lon);
    initRadar(lat, lon);
    loadAlerts(lat, lon);
    try { localStorage.setItem("tb-last", JSON.stringify({ lat, lon, name, region, ibge: ibge || null })); } catch {}
  } catch {
    if (meu === pedidoAtual) showError("Não foi possível carregar a previsão. Verifique sua conexão.");
  } finally {
    if (meu === pedidoAtual) els.content.classList.remove("loading");
  }
}

// ---------- idade dos dados ----------
const IDADE_MAX = 30 * 60000;       // depois disso, busca a previsão de novo
const ENTRE_TENTATIVAS = 5 * 60000; // se falhar, espera isto para insistir
function mostrarIdade() {
  const min = Math.floor((Date.now() - carregadoEm) / 60000);
  const idade = min < 2 ? "agora" : min < 60 ? `há ${min} min` : min < 1440 ? `há ${Math.floor(min / 60)} h` : `há ${Math.floor(min / 1440)} d`;
  els.updated.textContent = `Atualizado ${idade} · ${currentLoc.region || ""}`;
}
function conferirIdade() {
  if (!currentData || document.hidden) return;
  mostrarIdade();
  if (Date.now() - carregadoEm > IDADE_MAX && Date.now() - ultimaTentativa > ENTRE_TENTATIVAS) {
    const l = currentLoc;
    loadWeather(l.lat, l.lon, l.name, l.region, l.ibge);
  }
}
document.addEventListener("visibilitychange", conferirIdade);
setInterval(conferirIdade, 60000);

function render(data, name, region) {
  currentData = data;
  const c = data.current;
  const isDay = c.is_day === 1;
  const info = wmoInfo(c.weather_code, isDay);

  els.placeholder.hidden = true;
  els.current.hidden = false;
  els.hourlySec.hidden = false;
  els.dailySec.hidden = false;

  els.place.textContent = region ? `${name}` : name;
  mostrarIdade();
  els.currentIcon.textContent = info.icon;
  els.temp.textContent = Math.round(c.temperature_2m);
  els.desc.textContent = info.desc;
  els.feels.textContent = `Sensação de ${Math.round(c.apparent_temperature)}°`;
  els.humidity.textContent = `${c.relative_humidity_2m}%`;
  els.wind.textContent = `${Math.round(c.wind_speed_10m)} km/h`;

  // probabilidade de chuva atual = da próxima hora
  const nextRain = (data.hourly.precipitation_probability || [])[nowHourIndex(data)] ?? 0;
  els.precip.textContent = `${nextRain}%`;
  els.uv.textContent = Math.round((data.daily.uv_index_max || [0])[0]);

  renderHourly(data);
  renderDaily(data);
  renderMinutecast(data);
  renderWear(data);
  renderDetails(data);
  renderSunMoon(data);
  renderUV(data);
  renderActivities(data);
  renderScene(data);
  renderDetailRows(data);
  updateSaveBtn();
  els.homeShortcuts.hidden = false;
}

// ---------- cena ilustrada do tempo (fundo do card atual) ----------
function renderScene(data) {
  const c = data.current;
  const isDay = c.is_day === 1;
  const code = c.weather_code;
  let cat;
  if ([95, 96, 99].includes(code)) cat = "storm";
  else if ([71, 73, 75, 77, 85, 86].includes(code)) cat = "snow";
  else if ([45, 48].includes(code)) cat = "fog";
  else if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) cat = "rain";
  else if ([2, 3].includes(code)) cat = "cloudy";
  else if (code === 1) cat = "partly";
  else cat = "clear";
  els.scene.className = "scene " + (isDay ? "day" : "night") + " " + cat;
}

// ---------- linhas de detalhe expansíveis ----------
let lastAqi = null; // null = carregando; false = indisponível
function renderDetailRows(data) {
  const c = data.current;
  const hIdx = nowHourIndex(data);
  const dew = data.hourly.dew_point_2m ? Math.round(data.hourly.dew_point_2m[hIdx]) : null;
  const rain = escapeHtml((data.hourly.precipitation_probability || [])[hIdx] ?? 0);
  const umidade = escapeHtml(c.relative_humidity_2m);
  const dir = typeof dirCompass === "function" ? dirCompass(c.wind_direction_10m) : "";
  const gust = c.wind_gusts_10m != null ? ` · rajadas até ${Math.round(c.wind_gusts_10m)} km/h` : "";
  const rows = [
    { ico: "🌧️", label: "Chuva", val: `${rain}%`,
      body: `Chance de chuva na próxima hora: <strong>${rain}%</strong>.`, go: "hourly", goTxt: "Ver hora a hora" },
    { ico: "💨", label: "Vento", val: `${Math.round(c.wind_speed_10m)} km/h`,
      body: `${Math.round(c.wind_speed_10m)} km/h ${dir}${gust}.` },
    { ico: "💧", label: "Umidade", val: `${umidade}%`,
      body: `Umidade do ar: <strong>${umidade}%</strong>${dew != null ? ` · ponto de orvalho ${dew}°` : ""}.` },
    { ico: "🌬️", label: "Qualidade do ar", val: lastAqi ? `${lastAqi.aqi} · ${lastAqi.label}` : "—",
      body: lastAqi ? `Índice de qualidade do ar: <strong>${lastAqi.aqi}</strong> — ${lastAqi.label}.` : lastAqi === false ? "Indisponível para este local agora." : "Carregando…", go: "air", goTxt: "Ver detalhes" },
  ];
  els.detailRows.innerHTML = rows.map((r) => `
    <div class="drow-wrap">
      <button class="drow" type="button" aria-expanded="false">
        <span class="drow-ico" aria-hidden="true">${r.ico}</span>
        <span class="drow-label">${r.label}</span>
        <span class="drow-val">${r.val}</span>
        <span class="drow-chev" aria-hidden="true">▾</span>
      </button>
      <div class="drow-panel" hidden><p>${r.body}</p>${r.go ? `<button class="drow-link" type="button" data-go="${r.go}">${r.goTxt} ›</button>` : ""}</div>
    </div>`).join("");
  els.detailRows.hidden = false;
}
function initDetailRows() {
  els.detailRows.addEventListener("click", (e) => {
    const link = e.target.closest(".drow-link");
    if (link) { goView(link.dataset.go); return; }
    const btn = e.target.closest(".drow");
    if (!btn) return;
    const panel = btn.parentElement.querySelector(".drow-panel");
    const open = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", String(!open));
    panel.hidden = open;
  });
}

function nowHourIndex(data) {
  const times = data.hourly.time || [];
  const now = Date.now();
  for (let i = 0; i < times.length; i++) {
    if (instante(data, times[i]) >= now - 3600000) return i;
  }
  return 0;
}

function periodoDoDia(hora) {
  if (hora < 6)  return ["Madrugada", "🌙"];
  if (hora < 12) return ["Manhã", "🌅"];
  if (hora < 18) return ["Tarde", "☀️"];
  return ["Noite", "🌇"];
}
function renderHourly(data) {
  const h = data.hourly;
  const start = nowHourIndex(data);
  els.hourly.innerHTML = "";
  let periodoAtual = null;
  for (let i = start; i < Math.min(start + 24, h.time.length); i++) {
    const hora = +h.time[i].slice(11, 13);
    const [nomePer, icoPer] = periodoDoDia(hora);
    if (nomePer !== periodoAtual) { // cabeçalho do período
      periodoAtual = nomePer;
      const head = document.createElement("div");
      head.className = "hour-period";
      head.innerHTML = `<span>${icoPer} ${nomePer}</span>`;
      els.hourly.appendChild(head);
    }
    const isDay = (h.is_day || [])[i] === 1;
    const info = wmoInfo(h.weather_code[i], isDay);
    const rain = h.precipitation_probability[i] ?? 0;
    const row = document.createElement("div");
    row.className = "hour-row";
    row.innerHTML = `
      <span class="hr-time">${String(hora).padStart(2, "0")}h</span>
      <span class="hr-ico">${info.icon}</span>
      <span class="hr-desc">${info.desc}</span>
      <span class="hr-rain">${rain > 0 ? "💧 " + rain + "%" : ""}</span>
      <span class="hr-temp">${Math.round(h.temperature_2m[i])}°</span>`;
    els.hourly.appendChild(row);
  }
}

function renderDaily(data) {
  const d = data.daily;
  const dayNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  // faixa global de temperaturas para desenhar as barras
  let gMin = Infinity, gMax = -Infinity;
  d.temperature_2m_min.forEach((v) => (gMin = Math.min(gMin, v)));
  d.temperature_2m_max.forEach((v) => (gMax = Math.max(gMax, v)));
  const range = gMax - gMin || 1;

  els.daily.innerHTML = "";
  for (let i = 0; i < d.time.length; i++) {
    const date = new Date(d.time[i] + "T12:00");
    const info = wmoInfo(d.weather_code[i], true);
    const max = Math.round(d.temperature_2m_max[i]);
    const min = Math.round(d.temperature_2m_min[i]);
    const left = ((d.temperature_2m_min[i] - gMin) / range) * 100;
    const width = ((d.temperature_2m_max[i] - d.temperature_2m_min[i]) / range) * 100;
    const label = i === 0 ? "Hoje" : dayNames[date.getDay()];
    const rain = d.precipitation_probability_max[i] ?? 0;

    const row = document.createElement("div");
    row.className = "day";
    row.innerHTML = `
      <div class="day-name">${label} ${rain >= 30 ? `<span class="day-min" style="font-size:12px">💧${rain}%</span>` : ""}</div>
      <div class="day-ico">${info.icon}</div>
      <div class="day-temps">
        <span class="day-min">${min}°</span>
        <div class="bar"><span style="left:${left}%;width:${Math.max(width, 6)}%"></span></div>
        <span class="day-max">${max}°</span>
      </div>`;
    els.daily.appendChild(row);
  }
}

// ---------- alertas de tempo severo (INMET via Netlify Function) ----------
function textoData(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
// Peso da severidade do INMET: Grande Perigo > Perigo > Perigo Potencial.
function gravidade(a) {
  const s = String(a.severidade || "").toLowerCase();
  if (s.includes("grande")) return 3;
  if (s.includes("potencial")) return 1;
  return s.includes("perigo") ? 2 : (a.nivel || 0);
}
async function loadAlerts(lat, lon) {
  const meu = pedidoAtual;
  els.alertsSec.hidden = true;
  els.alerts.innerHTML = "";
  els.alertsEmpty.hidden = true;

  // 1) Principal: nossa função (INMET oficial, filtro ponto-em-polígono — mais preciso).
  let avisos = null; // null = falhou; [] = ok, sem avisos
  try {
    const r = await fetch(`${ALERTAS_URL}?lat=${lat}&lon=${lon}`);
    if (r.ok) avisos = (await r.json()).avisos || [];
  } catch { /* cai no fallback */ }

  // 2) Fallback: RadarMeteorológico (quando a função própria está indisponível).
  if (meu !== pedidoAtual) return; // já trocou de cidade
  if (avisos === null) avisos = await alertasRadar(lat, lon);
  if (meu !== pedidoAtual) return;

  if (!avisos || !avisos.length) {
    updateAlertSummary([]);
    els.alertsEmpty.hidden = false;
    if (avisos) {
      els.alertsEmpty.textContent = "Nenhum alerta ativo para esta localização.";
    } else { // falha total: avisa, para ninguém achar que não há perigo
      els.alertsEmpty.innerHTML = `Não foi possível verificar os alertas agora. <button type="button" id="alertsRetry" class="link-btn">Tentar novamente</button>`;
      $("alertsRetry").addEventListener("click", () => loadAlerts(lat, lon), { once: true });
    }
    return;
  }
  avisos.sort((a, b) => gravidade(b) - gravidade(a)); // mais grave primeiro
  renderAlerts(avisos);
  updateAlertSummary(avisos);
}

function renderAlerts(avisos) {
  els.alerts.innerHTML = "";
  avisos.forEach((a) => {
    const div = document.createElement("div");
    div.className = "alert";
    div.style.setProperty("--alert-c", a.cor || "#f59e0b");
    const risco = (a.riscos && a.riscos[0]) ? a.riscos[0] : "";
    const instr = (a.instrucoes && a.instrucoes[0]) ? a.instrucoes[0] : "";
    const periodo = [textoData(a.inicio), textoData(a.fim)].filter(Boolean).join(" até ");
    div.innerHTML = `
      <div class="alert-top">
        <span class="alert-ico">⚠️</span>
        <span class="alert-title">${escapeHtml(a.descricao)}</span>
        ${a.severidade ? `<span class="alert-sev">${escapeHtml(a.severidade)}</span>` : ""}
      </div>
      ${periodo ? `<div class="alert-when">${periodo}</div>` : ""}
      ${risco ? `<div class="alert-risk">${escapeHtml(risco)}</div>` : ""}
      ${instr ? `<details><summary>O que fazer</summary><p>${escapeHtml(instr)}</p></details>` : ""}`;
    els.alerts.appendChild(div);
  });
  els.alertsSec.hidden = false;

  // Notifica o alerta mais grave (uma vez por dia por alerta).
  if (notifyEnabled() && avisos[0]) {
    const a = avisos[0];
    const key = "alerta-" + (a.descricao || "") + "-" + (a.severidade || "");
    if (!notifiedToday(key)) {
      const risco = (a.riscos && a.riscos[0]) ? a.riscos[0] : "";
      sendNotify(`⚠️ ${a.descricao}${a.severidade ? " · " + a.severidade : ""}`,
        risco || "Alerta meteorológico ativo para a sua região (INMET).", "tb-alerta");
      marcarNotificado(key);
    }
  }
}

// Fallback de alertas via RadarMeteorológico, filtrando pelo IBGE do município.
const UF_POR_COD = { "11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO", "21": "MA", "22": "PI", "23": "CE", "24": "RN", "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA", "31": "MG", "32": "ES", "33": "RJ", "35": "SP", "41": "PR", "42": "SC", "43": "RS", "50": "MS", "51": "MT", "52": "GO", "53": "DF" };
function corNivel(n) { return n >= 3 ? "#FF0000" : n >= 2 ? "#FFA500" : "#FFFE00"; }
function mapRadarAlerta(a) {
  return {
    descricao: a.evento || "Aviso meteorológico", severidade: a.severidade || "", nivel: a.nivel || 0,
    cor: corNivel(a.nivel || 1), inicio: a.inicio || null, fim: a.fim || null,
    riscos: a.riscos || [], instrucoes: a.instrucoes || [],
  };
}
const DIST_MAX_KM = 50; // além disso, é outra cidade com nome parecido
function distanciaKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const h = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
async function alertasRadar(lat, lon) {
  try {
    let ibge = currentLoc && currentLoc.ibge;
    let uf = null;
    if (!ibge && currentLoc && currentLoc.name) {
      // resolve o IBGE pelo nome, escolhendo o município mais próximo das coordenadas
      const rc = await fetch(`${RADAR_BASE}/cidades?q=${encodeURIComponent(currentLoc.name)}`);
      if (rc.ok) {
        const cs = (await rc.json()).cidades || [];
        let melhor = null, dist = Infinity;
        for (const c of cs) {
          const d = distanciaKm(+lat, +lon, c.latitude, c.longitude);
          if (d < dist) { dist = d; melhor = c; }
        }
        if (melhor && dist <= DIST_MAX_KM) { ibge = melhor.ibge; uf = melhor.uf; }
      }
    }
    if (!ibge) return null; // não deu p/ resolver o município -> consulta indefinida
    if (!uf) uf = UF_POR_COD[String(ibge).slice(0, 2)] || null;
    const r = await fetch(`${RADAR_BASE}/alertas${uf ? `?uf=${uf}` : ""}`);
    if (!r.ok) return null;
    const todos = (await r.json()).alertas || [];
    const meus = todos.filter((a) => (a.geocodes || []).includes(Number(ibge))).map(mapRadarAlerta);

    // Junta avisos idênticos (mesmo evento/severidade) somando o período.
    const grupos = {};
    for (const a of meus) {
      const k = `${a.descricao}|${a.severidade}`;
      if (!grupos[k]) grupos[k] = { ...a };
      else {
        const g = grupos[k];
        if (a.inicio && (!g.inicio || a.inicio < g.inicio)) g.inicio = a.inicio;
        if (a.fim && (!g.fim || a.fim > g.fim)) g.fim = a.fim;
      }
    }
    return Object.values(grupos);
  } catch { return null; }
}

// ---------- qualidade do ar ----------
function aqiCategory(v) {
  if (v <= 20)  return ["Boa", "#9ee493", "#06240f"];
  if (v <= 40)  return ["Razoável", "#d6e667", "#1a2102"];
  if (v <= 60)  return ["Moderada", "#f7d154", "#2a2102"];
  if (v <= 80)  return ["Ruim", "#f59e4b", "#2a1602"];
  if (v <= 100) return ["Muito ruim", "#ef6a6a", "#2a0606"];
  return ["Péssima", "#a855f7", "#ffffff"];
}
async function loadAqi(lat, lon) {
  const meu = pedidoAtual;
  els.airEmpty.hidden = true;
  els.aqiSec.hidden = true;
  const indisponivel = () => {
    if (meu !== pedidoAtual) return;
    lastAqi = false;
    els.airEmpty.hidden = false;
    if (currentData) renderDetailRows(currentData);
  };
  try {
    const p = new URLSearchParams({ latitude: lat, longitude: lon, current: "european_aqi,pm2_5,pm10", timezone: "auto" });
    const d = await (await fetch(`${AQI_URL}?${p}`)).json();
    if (meu !== pedidoAtual) return;
    const c = d.current;
    if (!c || c.european_aqi == null) { indisponivel(); return; }
    const [label, bg, fg] = aqiCategory(c.european_aqi);
    els.aqiBadge.textContent = Math.round(c.european_aqi);
    els.aqiBadge.style.background = bg;
    els.aqiBadge.style.color = fg;
    els.aqiLabel.textContent = label;
    els.aqiPm25.textContent = c.pm2_5 != null ? c.pm2_5.toFixed(1) : "--";
    els.aqiPm10.textContent = c.pm10 != null ? c.pm10.toFixed(1) : "--";
    els.aqiSec.hidden = false;
    lastAqi = { aqi: Math.round(c.european_aqi), label };
    if (currentData) renderDetailRows(currentData); // atualiza a linha de qualidade do ar
  } catch { indisponivel(); }
}

// ---------- radar de chuva + linha do tempo de precipitação ----------
const radar = {
  map: null, marker: null, layers: [], frames: [], pastLen: 0, idx: 0,
  timeline: [], timelineIdx: 0, timer: null, playing: false, host: "", pedido: 0,
};

function radarClock(date) {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit", minute: "2-digit", timeZone: currentData && currentData.timezone || undefined,
    }).format(date);
  } catch { return hhmm(date); }
}

function buildRadarTimeline(data) {
  const m = data && data.minutely_15;
  if (!m || !Array.isArray(m.time) || !Array.isArray(m.precipitation)) return [];
  const now = Date.now();
  let start = m.time.findIndex((t) => instante(data, t) >= now - 15 * 60000);
  if (start < 0) return [];
  return m.time.slice(start, start + 9).map((time, i) => {
    const date = new Date(instante(data, time));
    const amount = Number(m.precipitation[start + i]);
    const hours = data.hourly || {};
    let hourIndex = 0, best = Infinity;
    (hours.time || []).forEach((hour, j) => {
      const delta = Math.abs(instante(data, hour) - date.getTime());
      if (delta < best) { best = delta; hourIndex = j; }
    });
    return {
      time: date,
      label: String(time).slice(11, 16) || radarClock(date),
      amount: Number.isFinite(amount) ? Math.max(0, amount) : 0,
      code: (hours.weather_code || [])[hourIndex] ?? (data.current && data.current.weather_code) ?? 0,
      isDay: (hours.is_day || [])[hourIndex] === 1,
    };
  });
}

function updateRadarSummary() {
  if (!els.radarSummary) return;
  if (!radar.timeline.length) {
    els.radarSummary.textContent = "Previsão de precipitação indisponível para este local.";
    return;
  }
  const rainAt = radar.timeline.findIndex((p) => p.amount >= 0.1);
  if (rainAt < 0) {
    els.radarSummary.textContent = "Nenhuma precipitação prevista para pelo menos as próximas 2 horas.";
    return;
  }
  const total = radar.timeline.reduce((sum, p) => sum + p.amount, 0);
  const amount = `${total.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mm`;
  if (rainAt === 0) {
    els.radarSummary.textContent = `Precipitação em andamento · ${amount} previstos nas próximas 2 horas.`;
  } else {
    const minutes = Math.round((radar.timeline[rainAt].time - radar.timeline[0].time) / 60000);
    els.radarSummary.textContent = `Chuva prevista em cerca de ${minutes} min · ${amount} nas próximas 2 horas.`;
  }
}

function renderRadarPlace() {
  if (!els.radarPlace) return;
  const name = currentLoc && currentLoc.name || "Sua localização";
  const region = currentLoc && currentLoc.region || "";
  const suffix = region.split(",").map((part) => part.trim()).filter((part) => part && part.toLowerCase() !== name.toLowerCase());
  els.radarPlace.textContent = [name, ...suffix].join(", ");
}

function renderRadarTimeline() {
  renderRadarPlace();
  radar.timeline = buildRadarTimeline(currentData);
  updateRadarSummary();
  const points = radar.timeline;
  if (!els.radarRainChart || !els.radarTimelineRange) return;

  els.radarRainChart.innerHTML = "";
  els.radarTimelineRange.max = String(Math.max(0, points.length - 1));
  els.radarTimelineRange.disabled = points.length < 2;
  if (!points.length) {
    els.radarTimelineRange.value = "0";
    els.radarLabelStart.textContent = "Agora";
    els.radarLabelEnd.textContent = "—";
    return;
  }

  const maxAmount = Math.max(0.2, ...points.map((p) => p.amount));
  points.forEach((p, i) => {
    const info = wmoInfo(p.code, p.isDay);
    const height = p.amount > 0 ? Math.max(12, Math.round((p.amount / maxAmount) * 100)) : 4;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "radar-rain-point";
    button.dataset.radarIndex = String(i);
    button.title = `${p.label} · ${p.amount.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mm`;
    button.setAttribute("aria-label", `${p.label}: ${p.amount.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} milímetros`);
    button.setAttribute("aria-pressed", i === radar.timelineIdx ? "true" : "false");
    button.innerHTML = `<span class="radar-point-icon" aria-hidden="true">${info.icon}</span><span class="radar-rain-bar${p.amount >= 0.1 ? " wet" : ""}" style="--rain-height:${height}%"></span>`;
    button.addEventListener("click", () => pauseRadarAt(i));
    els.radarRainChart.appendChild(button);
  });

  const elapsed = Math.max(0, Math.round((points[points.length - 1].time - points[0].time) / 60000));
  els.radarLabelStart.textContent = "Agora";
  els.radarLabelEnd.textContent = elapsed >= 60 ? `+${Math.round(elapsed / 60)} h` : `+${elapsed} min`;
  els.radarTimelineRange.value = String(Math.min(radar.timelineIdx, points.length - 1));
}

function closestRadarFrame(time) {
  let index = radar.frames.length ? 0 : -1;
  let smallest = Infinity;
  radar.frames.forEach((frame, i) => {
    const diff = Math.abs(frame.time * 1000 - time.getTime());
    if (diff < smallest) { smallest = diff; index = i; }
  });
  return index;
}

function setRadarTimelineIndex(index) {
  if (!radar.timeline.length) return;
  radar.timelineIdx = Math.max(0, Math.min(radar.timeline.length - 1, Number(index) || 0));
  const point = radar.timeline[radar.timelineIdx];
  els.radarTimelineRange.value = String(radar.timelineIdx);
  els.radarTime.textContent = point.label + (point.time.getTime() > Date.now() + 5 * 60000 ? " · previsão" : "");
  els.radarRainChart.querySelectorAll(".radar-rain-point").forEach((button, i) => {
    const active = i === radar.timelineIdx;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
  const frameIndex = closestRadarFrame(point.time);
  if (frameIndex >= 0) {
    showRadarFrame(frameIndex);
    const time = new Date(radar.frames[frameIndex].time * 1000);
    if (Math.abs(time.getTime() - point.time.getTime()) > 5 * 60000) els.radarTime.textContent += " · mapa " + radarClock(time);
  }
}

function updateRadarPlayButton() {
  els.radarPlay.textContent = radar.playing ? "⏸" : "▶";
  els.radarPlay.setAttribute("aria-label", radar.playing ? "Pausar animação do radar" : "Reproduzir animação do radar");
  els.radarPlay.setAttribute("aria-pressed", radar.playing ? "true" : "false");
}

async function initRadar(lat, lon) {
  const pedido = ++radar.pedido;
  stopRadar();
  if (typeof L === "undefined") { els.radarSec.hidden = true; return; } // Leaflet não carregou (ex: offline)
  els.radarSec.hidden = false;
  try {
    if (!radar.map) {
      radar.map = L.map("map", { zoomControl: true, attributionControl: true }).setView([lat, lon], 7);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 12, attribution: "© OpenStreetMap",
      }).addTo(radar.map);
      radar.marker = L.circleMarker([lat, lon], { radius: 6, color: "#38bdf8", fillColor: "#38bdf8", fillOpacity: 0.9 }).addTo(radar.map);
    } else {
      radar.map.setView([lat, lon], 7);
      radar.marker.setLatLng([lat, lon]);
    }
    renderRadarTimeline();
    setTimeout(() => radar.map.invalidateSize(), 150);
    await loadRadarFrames(pedido);
  } catch { if (pedido === radar.pedido) els.radarSec.hidden = true; }
}

async function loadRadarFrames(pedido) {
  stopRadar();
  const response = await fetch(RAINVIEWER_URL);
  if (!response.ok) throw new Error(`RainViewer ${response.status}`);
  const data = await response.json();
  if (pedido !== radar.pedido) return;
  radar.host = data.host;
  const past = (data.radar && data.radar.past) || [];
  const nowcast = (data.radar && data.radar.nowcast) || [];
  radar.pastLen = past.length;
  radar.frames = past.concat(nowcast);
  radar.layers.forEach((l) => radar.map.removeLayer(l));
  radar.layers = radar.frames.map((f) =>
    L.tileLayer(`${radar.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, { opacity: 0, tileSize: 256, zIndex: 5 }).addTo(radar.map)
  );
  radar.timelineIdx = 0;
  radar.idx = Math.max(0, radar.pastLen - 1); // começa no último quadro observado
  showRadarFrame(radar.idx);
  renderRadarTimeline();
  if (radar.timeline.length) setRadarTimelineIndex(0);
  if (radar.frames.length > 1 || radar.timeline.length > 1) startRadar();
  else { radar.playing = false; updateRadarPlayButton(); }
}

function showRadarFrame(i) {
  radar.layers.forEach((layer, j) => layer.setOpacity(j === i ? 0.75 : 0));
  const frame = radar.frames[i];
  if (frame) {
    radar.idx = i;
    if (!radar.timeline.length) els.radarTime.textContent = radarClock(new Date(frame.time * 1000)) + (i >= radar.pastLen ? " · previsão" : "");
  }
}

function startRadar() {
  stopRadar();
  if (radar.frames.length < 2 && radar.timeline.length < 2) { radar.playing = false; updateRadarPlayButton(); return; }
  radar.playing = true;
  updateRadarPlayButton();
  radar.timer = setInterval(() => {
    if (radar.timeline.length > 1) {
      setRadarTimelineIndex((radar.timelineIdx + 1) % radar.timeline.length);
    } else {
      showRadarFrame((radar.idx + 1) % radar.frames.length);
    }
  }, 1400);
}

function stopRadar() { if (radar.timer) { clearInterval(radar.timer); radar.timer = null; } }
function pauseRadarAt(index) {
  stopRadar();
  radar.playing = false;
  updateRadarPlayButton();
  setRadarTimelineIndex(index);
}

els.radarTimelineRange?.addEventListener("input", () => pauseRadarAt(els.radarTimelineRange.value));
els.radarPlay.addEventListener("click", () => {
  if (radar.playing) {
    stopRadar();
    radar.playing = false;
    updateRadarPlayButton();
  } else startRadar();
});

// ---------- geocodificação reversa (nome do local a partir das coordenadas) ----------
async function reverseGeocode(lat, lon) {
  try {
    const u = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=pt`;
    const d = await (await fetch(u)).json();
    const name = d.locality || d.city || d.principalSubdivision || "Minha localização";
    const region = [d.principalSubdivision, d.countryName].filter(Boolean).join(", ");
    return { name, region };
  } catch { return { name: "Minha localização", region: "" }; }
}

// ---------- MinuteCast (precipitação de 15 em 15 min, próximas 2h) ----------
function renderMinutecast(data) {
  const m = data.minutely_15;
  if (!m || !m.time || !m.precipitation) { els.minutecastSec.hidden = true; return; }
  const now = Date.now();
  let start = 0;
  for (let i = 0; i < m.time.length; i++) { if (instante(data, m.time[i]) >= now - 15 * 60000) { start = i; break; } }
  const slice = [];
  for (let i = start; i < Math.min(start + 8, m.time.length); i++) slice.push({ t: instante(data, m.time[i]), hora: horaDe(m.time[i]), p: m.precipitation[i] ?? 0 });
  if (!slice.length) { els.minutecastSec.hidden = true; return; }

  const rainingNow = slice[0].p >= 0.1;
  let text, ico;
  if (rainingNow) {
    const stop = slice.findIndex((s) => s.p < 0.1);
    if (stop === -1) { text = "Chuva pelas próximas 2 horas."; ico = "🌧️"; }
    else { text = `A chuva deve parar por volta de ${slice[stop].hora}.`; ico = "🌦️"; }
  } else {
    const begin = slice.findIndex((s) => s.p >= 0.1);
    if (begin === -1) { text = "Sem chuva prevista nas próximas 2 horas."; ico = "☀️"; }
    else { const mins = Math.round((slice[begin].t - slice[0].t) / 60000); text = `Chuva deve começar em ~${mins} min (${slice[begin].hora}).`; ico = "🌧️"; }
  }
  els.mcIco.textContent = ico;
  els.mcText.textContent = text;
  const maxP = Math.max(0.5, ...slice.map((s) => s.p));
  els.mcBars.innerHTML = slice.map((s) => {
    const h = Math.round((s.p / maxP) * 100);
    const on = s.p >= 0.1;
    return `<div class="mc-bar" title="${s.hora} · ${s.p.toFixed(1)}mm"><span style="height:${on ? Math.max(h, 10) : 3}%"></span></div>`;
  }).join("");
  els.mcEnd.textContent = slice[slice.length - 1].hora;
  els.minutecastSec.hidden = false;
}

// ---------- o que vestir hoje ----------
function renderWear(data) {
  const d = data.daily, c = data.current;
  const feels = c.apparent_temperature;
  const tmax = d.temperature_2m_max[0];
  const rain = d.precipitation_probability_max[0] ?? 0;
  const uv = d.uv_index_max[0] ?? 0;
  const chips = [];
  let roupa;
  if (tmax < 12) { roupa = "casaco pesado"; chips.push(["🧥", "Casaco"]); }
  else if (tmax < 18) { roupa = "um casaco ou jaqueta"; chips.push(["🧥", "Casaco"]); }
  else if (tmax < 24) { roupa = "manga longa leve"; chips.push(["👕", "Manga longa"]); }
  else if (tmax < 29) { roupa = "camiseta"; chips.push(["👕", "Camiseta"]); }
  else { roupa = "roupas leves"; chips.push(["🩳", "Leve"]); }

  let txt = `Máxima de ${Math.round(tmax)}° (sensação ${Math.round(feels)}°). Vista ${roupa}.`;
  if (rain >= 40) { chips.push(["☂️", "Guarda-chuva"]); txt += ` ${rain}% de chuva — leve guarda-chuva.`; }
  else { chips.push(["🙂", "Sem guarda-chuva"]); }
  if (uv >= 6) { chips.push(["🕶️", "Protetor solar"]); txt += " UV alto, use protetor."; }
  els.wearText.textContent = txt;
  els.wearChips.innerHTML = chips.map(([e, l]) => `<div class="wear-chip"><span>${e}</span>${l}</div>`).join("");
  els.wearSec.hidden = false;
}

// ---------- mais detalhes ----------
function dirCompass(deg) { const dirs = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"]; return dirs[Math.round(deg / 45) % 8]; }
function renderDetails(data) {
  const c = data.current;
  const hi = nowHourIndex(data);
  const dew = data.hourly.dew_point_2m ? data.hourly.dew_point_2m[hi] : null;
  const vis = data.hourly.visibility ? data.hourly.visibility[hi] : null;
  const items = [
    ["💧", "Ponto de orvalho", dew != null ? Math.round(dew) + "°" : "--"],
    ["📊", "Pressão", c.surface_pressure != null ? Math.round(c.surface_pressure) + " hPa" : "--"],
    ["👁️", "Visibilidade", vis != null ? Math.round(vis / 1000) + " km" : "--"],
    ["💨", "Rajadas", c.wind_gusts_10m != null ? Math.round(c.wind_gusts_10m) + " km/h" : "--"],
    ["🧭", "Direção", c.wind_direction_10m != null ? dirCompass(c.wind_direction_10m) : "--"],
    ["☁️", "Nebulosidade", c.cloud_cover != null ? escapeHtml(c.cloud_cover) + "%" : "--"],
  ];
  els.detailsGrid.innerHTML = items.map(([e, l, v]) =>
    `<div class="detail"><span class="detail-ico">${e}</span><span class="detail-val">${v}</span><small>${l}</small></div>`).join("");
  els.detailsSec.hidden = false;
}

// ---------- sol & lua ----------
function moonPhase(date) {
  const syn = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  const days = (date.getTime() - ref) / 86400000;
  const phase = ((days % syn) + syn) % syn;
  const names = [["🌑", "Lua nova"], ["🌒", "Crescente côncava"], ["🌓", "Quarto crescente"], ["🌔", "Crescente gibosa"],
    ["🌕", "Lua cheia"], ["🌖", "Minguante gibosa"], ["🌗", "Quarto minguante"], ["🌘", "Minguante côncava"]];
  return names[Math.floor((phase / syn) * 8 + 0.5) % 8];
}
function sunArcSVG(prog) {
  const cx = 130, cy = 95, rx = 120, ry = 85;
  const th = Math.PI * (1 - prog);
  const x = (cx + rx * Math.cos(th)).toFixed(1);
  const y = (cy - ry * Math.sin(th)).toFixed(1);
  return `<svg viewBox="0 0 260 108" width="100%" height="100%" preserveAspectRatio="xMidYMax meet">
    <path d="M10 95 A ${rx} ${ry} 0 0 1 250 95" fill="none" stroke="var(--line)" stroke-width="3" stroke-dasharray="3 7" stroke-linecap="round"/>
    <circle cx="${x}" cy="${y}" r="9" fill="#ffd23f"/>
  </svg>`;
}
function renderSunMoon(data) {
  const d = data.daily;
  const sr = d.sunrise && d.sunrise[0], ss = d.sunset && d.sunset[0];
  if (!sr || !ss) { els.sunmoonSec.hidden = true; return; }
  const nasce = instante(data, sr), poe = instante(data, ss);
  els.sunrise.textContent = horaDe(sr);
  els.sunset.textContent = horaDe(ss);
  const dl = d.daylight_duration && d.daylight_duration[0];
  if (dl) { els.daylight.textContent = `${Math.floor(dl / 3600)}h ${Math.round((dl % 3600) / 60)}min`; }
  const [em, nm] = moonPhase(new Date());
  els.moonEmoji.textContent = em; els.moonName.textContent = nm;
  let prog = (Date.now() - nasce) / (poe - nasce);
  prog = Math.max(0, Math.min(1, prog));
  els.sunArc.innerHTML = sunArcSVG(prog);
  els.sunmoonSec.hidden = false;
}

// ---------- índice UV ----------
function uvCategory(v) {
  if (v < 3) return ["Baixo", "#34d399"];
  if (v < 6) return ["Moderado", "#f7d154"];
  if (v < 8) return ["Alto", "#f59e4b"];
  if (v < 11) return ["Muito alto", "#ef6a6a"];
  return ["Extremo", "#a855f7"];
}
function renderUV(data) {
  const h = data.hourly;
  if (!h.uv_index) { els.uvSec.hidden = true; return; }
  const todayStr = (h.time[nowHourIndex(data)] || "").slice(0, 10);
  const pts = [];
  for (let i = 0; i < h.time.length; i++) {
    const hr = +h.time[i].slice(11, 13);
    if (h.time[i].slice(0, 10) === todayStr && hr >= 5 && hr <= 19) pts.push({ h: hr, v: h.uv_index[i] ?? 0 });
  }
  if (!pts.length) { els.uvSec.hidden = true; return; }
  const peak = pts.reduce((a, b) => (b.v > a.v ? b : a), pts[0]);
  const [cat, col] = uvCategory(peak.v);
  els.uvNow.textContent = cat; els.uvNow.style.color = col;
  els.uvPeak.textContent = `Pico de ${peak.v.toFixed(1)} às ${String(peak.h).padStart(2, "0")}:00`;
  const maxV = Math.max(3, ...pts.map((p) => p.v));
  els.uvBars.innerHTML = pts.map((p) => {
    const [, c] = uvCategory(p.v);
    return `<div class="uv-bar" title="${p.h}:00 · UV ${p.v.toFixed(1)}"><span style="height:${Math.max(Math.round((p.v / maxV) * 100), 4)}%;background:${c}"></span><small>${p.h}</small></div>`;
  }).join("");
  const dn = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const dd = data.daily;
  let days = "";
  for (let i = 0; i < Math.min(5, dd.time.length); i++) {
    const v = dd.uv_index_max[i] ?? 0; const [, c] = uvCategory(v);
    const lbl = i === 0 ? "Hoje" : dn[new Date(dd.time[i] + "T12:00").getDay()];
    days += `<div class="uv-day"><small>${lbl}</small><span class="uv-dot" style="background:${c}">${Math.round(v)}</span></div>`;
  }
  els.uvDays.innerHTML = days;
  els.uvSec.hidden = false;
}

// ---------- índices de atividades ----------
function ratingLabel(s) {
  if (s >= 75) return ["Ótimo", "#34d399"];
  if (s >= 55) return ["Bom", "#86c26b"];
  if (s >= 35) return ["Razoável", "#f7d154"];
  return ["Ruim", "#ef6a6a"];
}
function renderActivities(data) {
  const d = data.daily, c = data.current;
  const tmax = d.temperature_2m_max[0], tmin = d.temperature_2m_min[0];
  const tmed = (tmax + tmin) / 2;
  const rainProb = d.precipitation_probability_max[0] ?? 0;
  const wind = d.wind_speed_10m_max ? d.wind_speed_10m_max[0] : (c.wind_speed_10m || 0);
  const uv = d.uv_index_max[0] ?? 0;
  const cloud = c.cloud_cover ?? 50;

  // Está chovendo/nevando AGORA? (código do tempo + precipitação atual)
  const code = c.weather_code ?? 0;
  const precipNow = c.precipitation ?? 0;
  const rainCodes = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99];
  const snowCodes = [71, 73, 75, 77, 85, 86];
  const stormCodes = [95, 96, 99];
  const wetNow = precipNow >= 0.1 || rainCodes.includes(code) || snowCodes.includes(code);
  const stormNow = stormCodes.includes(code);
  const precipSum = d.precipitation_sum ? (d.precipitation_sum[0] ?? 0) : 0;

  // "Seco": probabilidade do dia, agravada se chove agora e pelo volume (mm)
  let wet = rainProb;
  if (wetNow) wet = Math.max(wet, 80);
  wet = Math.min(100, wet + Math.min(25, precipSum * 5));
  const dry = 100 - wet;
  const calm = Math.max(0, 100 - wind * 3);
  const tScore = (t, ideal, span) => Math.max(0, 100 - (Math.abs(t - ideal) / span) * 100);

  // Teto para atividades ao ar livre: se chove agora, nada pode ser "Bom".
  let ceil = 100;
  if (stormNow) ceil = 18;
  else if (wetNow) ceil = 30;
  else if (rainProb >= 70) ceil = 48;
  else if (rainProb >= 50) ceil = 66;

  const acts = [
    ["🏖️", "Praia e Piscina", 0.4 * tScore(tmax, 30, 12) + 0.4 * dry + 0.2 * Math.max(0, 100 - Math.abs(uv - 7) / 7 * 60)],
    ["🏃", "Corrida", 0.4 * tScore(tmed, 20, 10) + 0.4 * dry + 0.2 * calm],
    ["🚴", "Ciclismo", 0.35 * tScore(tmed, 22, 12) + 0.35 * dry + 0.3 * calm],
    ["🎣", "Pesca", 0.5 * dry + 0.5 * calm],
    ["🥾", "Caminhada", 0.4 * tScore(tmed, 21, 11) + 0.4 * dry + 0.2 * calm],
    ["🔭", "Observar estrelas", 0.6 * (100 - cloud) + 0.4 * dry],
  ];
  els.activities.innerHTML = acts.map(([e, n, s]) => {
    const sc = Math.round(Math.max(0, Math.min(ceil, s)));
    const [lbl, col] = ratingLabel(sc);
    return `<div class="act"><span class="act-ico">${e}</span><span class="act-name">${n}</span><span class="act-rate" style="color:${col}">${lbl}<span class="act-dot" style="background:${col}"></span></span></div>`;
  }).join("");
  els.activitiesSec.hidden = false;
}

// ---------- locais favoritos ----------
function getFavs() { try { return JSON.parse(localStorage.getItem("tb-favs") || "[]"); } catch { return []; } }
function setFavs(a) { try { localStorage.setItem("tb-favs", JSON.stringify(a)); } catch {} }
function favKey(l) { return `${(+l.lat).toFixed(2)},${(+l.lon).toFixed(2)}`; }
function isFav(l) { return getFavs().some((f) => favKey(f) === favKey(l)); }
function renderFavs() {
  const favs = getFavs();
  if (!favs.length) { els.favsBar.hidden = true; els.favsBar.innerHTML = ""; return; }
  els.favsBar.innerHTML = favs.map((f, i) =>
    `<button class="fav-chip" data-i="${i}">${escapeHtml(f.name)}<span class="fav-x" data-x="${i}">×</span></button>`).join("");
  els.favsBar.hidden = false;
}
function updateSaveBtn() {
  if (!currentLoc) return;
  const fav = isFav(currentLoc);
  els.saveBtn.textContent = fav ? "★" : "☆";
  els.saveBtn.title = fav ? "Remover dos salvos" : "Salvar local";
}
els.favsBar.addEventListener("click", (e) => {
  const x = e.target.closest(".fav-x");
  if (x) { e.stopPropagation(); const a = getFavs(); a.splice(+x.dataset.x, 1); setFavs(a); renderFavs(); updateSaveBtn(); return; }
  const chip = e.target.closest(".fav-chip");
  if (chip) { const f = getFavs()[+chip.dataset.i]; if (f) { els.input.value = f.name; loadWeather(f.lat, f.lon, f.name, f.region); } }
});
els.saveBtn.addEventListener("click", () => {
  if (!currentLoc) return;
  let a = getFavs();
  if (isFav(currentLoc)) a = a.filter((f) => favKey(f) !== favKey(currentLoc));
  else a.push({ name: currentLoc.name, region: currentLoc.region, lat: currentLoc.lat, lon: currentLoc.lon });
  setFavs(a); renderFavs(); updateSaveBtn();
});

// ---------- compartilhar card (imagem) ----------
els.shareBtn.addEventListener("click", shareCard);
function buildShareImage() {
  return new Promise((resolve) => {
    const W = 1080, H = 1080;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1d4ed8"); g.addColorStop(1, "#4ab4f0");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const c = currentData.current; const info = wmoInfo(c.weather_code, c.is_day === 1);
    ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.font = "600 42px system-ui, sans-serif";
    ctx.fillText("⛅ Tempo Bom", 70, 115);
    ctx.fillStyle = "#fff"; ctx.font = "700 66px system-ui, sans-serif";
    ctx.fillText(currentLoc.name, 70, 230);
    ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.font = "400 34px system-ui, sans-serif";
    ctx.fillText(currentLoc.region || "", 70, 285);
    ctx.textAlign = "center"; ctx.font = "150px system-ui, sans-serif";
    ctx.fillText(info.icon, W / 2, 530);
    ctx.fillStyle = "#fff"; ctx.font = "200 230px system-ui, sans-serif";
    ctx.fillText(Math.round(c.temperature_2m) + "°", W / 2, 740);
    ctx.font = "500 50px system-ui, sans-serif"; ctx.fillStyle = "rgba(255,255,255,.95)";
    ctx.fillText(info.desc, W / 2, 810);
    ctx.font = "400 38px system-ui, sans-serif"; ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.fillText(`Sensação ${Math.round(c.apparent_temperature)}°   💧 ${c.relative_humidity_2m}%   💨 ${Math.round(c.wind_speed_10m)} km/h`, W / 2, 890);
    ctx.font = "400 34px system-ui, sans-serif"; ctx.fillStyle = "rgba(255,255,255,.75)";
    ctx.fillText("tempobom.netlify.app  ·  © JCSolutions", W / 2, 1010);
    cv.toBlob((b) => resolve(b), "image/png");
  });
}
async function shareCard() {
  if (!currentData || !currentLoc) return;
  const blob = await buildShareImage();
  if (!blob) return;
  const file = new File([blob], "tempobom.png", { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Tempo Bom", text: `Previsão de ${currentLoc.name} — tempobom.netlify.app` }); return; }
    catch (e) { if (e.name === "AbortError") return; } // a pessoa desistiu: não baixa
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = "tempobom.png"; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------- dica do dia ----------
const DICAS = [
  "Use protetor solar mesmo em dias nublados — até 80% dos raios UV atravessam as nuvens.",
  "Beba água ao longo do dia: a sede já é um sinal de que o corpo começou a desidratar.",
  "Em tempestade com raios, evite áreas abertas, árvores isoladas e fique longe de objetos metálicos.",
  "Guarde um guarda-chuva na mochila nos meses de verão — pancadas de chuva aparecem rápido.",
  "Antes de viajar, confira a previsão do destino e do trajeto, não só da sua cidade.",
  "Em ondas de calor, evite exercícios ao ar livre entre 10h e 16h, quando o sol é mais forte.",
  "Vento forte + chuva derruba galhos: estacione o carro longe de árvores em dias de tempestade.",
  "Umidade muito baixa (abaixo de 30%)? Umidifique o ambiente e hidrate as narinas com soro.",
  "Roupas claras e leves refletem o calor e ajudam a manter o corpo mais fresco no calor.",
  "Céu muito limpo à noite costuma deixar o amanhecer mais frio — vale um agasalho leve.",
  "Dirigindo na chuva: reduza a velocidade e aumente a distância do carro da frente.",
  "Protetor solar deve ser reaplicado a cada 2 horas, e após suar muito ou se molhar.",
  "Alagamentos: nunca atravesse ruas com água corrente — 30 cm já podem arrastar um carro.",
  "Aproveite dias de céu limpo e vento calmo para observar as estrelas longe das luzes da cidade.",
];
function renderTip() {
  const day = Math.floor(Date.now() / 86400000);
  els.tipText.textContent = DICAS[day % DICAS.length];
}

// ---------- notícias do tempo ----------
async function loadNews() {
  els.news.innerHTML = '<div class="news-loading">Carregando notícias…</div>';
  els.newsSec.hidden = false;
  try {
    const r = await fetch(NOTICIAS_URL);
    if (!r.ok) throw 0;
    const d = await r.json();
    const list = (d.noticias || []).filter((n) => /^https?:\/\//i.test(n.link)); // nada de "javascript:"
    if (!list.length) { els.newsSec.hidden = true; return; }
    els.news.innerHTML = list.map((n) => {
      const quando = tempoRelativo(n.pubDate);
      const meta = [n.source, quando].filter(Boolean).join(" · ");
      return `<a class="news-item" href="${escapeHtml(n.link)}" target="_blank" rel="noopener">
        <div class="news-title">${escapeHtml(n.title)}</div>
        <div class="news-meta"><span class="news-src">${escapeHtml(n.source || "")}</span><span>${quando}</span></div>
      </a>`;
    }).join("");
  } catch {
    els.newsSec.hidden = true; // função indisponível (ex.: host sem Netlify)
  }
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
function tempoRelativo(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 3600) return `${Math.max(1, Math.round(diff / 60))} min atrás`;
  if (diff < 86400) return `${Math.round(diff / 3600)} h atrás`;
  return `${Math.round(diff / 86400)} d atrás`;
}

// ---------- ranking de temperaturas do Brasil (RadarMeteorológico) ----------
async function loadRanking() {
  const grid = document.getElementById("rankGrid");
  const msg = document.getElementById("rankMsg");
  els.rankSec.hidden = false; // a aba "Brasil agora" nunca fica em branco
  try {
    const r = await fetch(`${RADAR_BASE}/temperaturas?limite=5`);
    if (!r.ok) throw 0;
    const d = await r.json();
    const hot = d.mais_quentes || [], cold = d.mais_frias || [];
    if (!hot.length && !cold.length) throw 0;
    els.rankHot.innerHTML = hot.map(rankRow).join("");
    els.rankCold.innerHTML = cold.map(rankRow).join("");
    if (grid) grid.hidden = false;
    if (msg) msg.hidden = true;
    // mede depois do layout/fontes p/ ligar o letreiro só onde precisa
    requestAnimationFrame(() => setTimeout(aplicarLetreiro, 80));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(aplicarLetreiro, 30));
    if (!loadRanking._resize) { // re-mede ao girar a tela / mudar largura
      loadRanking._resize = true;
      let t = null;
      window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(aplicarLetreiro, 200); });
    }
  } catch {
    // API indisponível: mostra aviso + "tentar novamente" em vez de sumir.
    if (grid) grid.hidden = true;
    if (msg) {
      msg.hidden = false;
      msg.innerHTML = `Não foi possível carregar o ranking agora. <button type="button" id="rankRetry" class="link-btn">Tentar novamente</button>`;
      const btn = document.getElementById("rankRetry");
      if (btn) btn.addEventListener("click", loadRanking, { once: true });
    }
  }
}
function rankRow(c) {
  const nome = escapeHtml(c.cidade || "");
  const uf = escapeHtml(c.uf || "");
  return `<div class="rank-row">
    <span class="rank-city"><span class="rank-city-inner">${nome} <small>${uf}</small></span></span>
    <span class="rank-temp">${Math.round(c.temperatura)}°</span>
  </div>`;
}

// Liga o "letreiro" apenas nos nomes que não cabem (deslizam p/ revelar o resto).
function aplicarLetreiro() {
  document.querySelectorAll(".rank-city-inner").forEach((inner) => {
    const pai = inner.parentElement;
    const excesso = inner.scrollWidth - pai.clientWidth;
    if (excesso > 2) {
      inner.style.setProperty("--shift", `-${excesso + 6}px`);
      inner.style.animationDuration = Math.min(11, Math.max(4, excesso / 28 + 3)).toFixed(1) + "s";
      inner.classList.add("marquee");
    } else {
      inner.classList.remove("marquee");
      inner.style.removeProperty("--shift");
    }
  });
}

function showError(msg) {
  if (!msg) { els.error.hidden = true; els.error.textContent = ""; return; }
  els.error.hidden = false;
  els.error.textContent = msg;
}

// ---------- navegação por áreas (menu inferior) ----------
const VIEW_TITLES = {
  home: "", today: "Hoje", hourly: "Por hora", daily: "14 dias", radar: "Radar",
  uvsol: "UV & Sol", air: "Qualidade do ar", alerts: "Alertas",
  activities: "Atividades", news: "Notícias", rank: "Brasil agora",
};
let activeView = "home";
function reducedMotion() { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
function viewFromHash() {
  const v = (location.hash || "").replace("#", "");
  return Object.prototype.hasOwnProperty.call(VIEW_TITLES, v) ? v : "home";
}
function scrollActiveNavItemIntoView() {
  const el = els.bottomNav.querySelector('.nav-item[aria-current="page"]');
  if (el) el.scrollIntoView({ inline: "nearest", block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
}
function applyView(view) {
  if (!Object.prototype.hasOwnProperty.call(VIEW_TITLES, view)) view = "home";
  activeView = view;
  document.querySelectorAll(".view").forEach((v) => { v.hidden = v.dataset.view !== view; });
  els.bottomNav.querySelectorAll(".nav-item").forEach((b) => {
    const on = b.dataset.view === view;
    if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  els.viewTitle.textContent = VIEW_TITLES[view] || "";
  scrollActiveNavItemIntoView();
  // Leaflet pode ter sido montado oculto: recalcula o tamanho ao abrir o Radar.
  if (view === "radar" && radar.map) setTimeout(() => radar.map.invalidateSize(), 60);
  // Re-mede o letreiro quando a área do ranking fica visível.
  if (view === "rank") setTimeout(aplicarLetreiro, 60);
  try { document.getElementById("content").scrollTop = 0; } catch {}
  window.scrollTo(0, 0);
}
function goView(view) {
  if (viewFromHash() === view) applyView(view);  // mesma rota: só aplica
  else location.hash = "#" + view;               // muda rota -> dispara hashchange
}
function initNav() {
  els.bottomNav.addEventListener("click", (e) => {
    const b = e.target.closest(".nav-item");
    if (b && b.dataset.view) goView(b.dataset.view);
  });
  document.querySelectorAll("[data-go]").forEach((b) => {
    b.addEventListener("click", () => goView(b.dataset.go));
  });
  els.alertSummary.addEventListener("click", () => goView("alerts"));
  window.addEventListener("hashchange", () => applyView(viewFromHash()));
  applyView(viewFromHash());
}

// Resumo global do alerta + badge no menu.
function updateAlertSummary(avisos) {
  const a = avisos && avisos[0];
  if (!a) { els.alertSummary.hidden = true; els.navAlertBadge.hidden = true; return; }
  els.alertSummary.style.setProperty("--alert-c", a.cor || "#f59e0b");
  els.asTitle.textContent = a.descricao + (a.severidade ? " · " + a.severidade : "");
  els.asSub.textContent = avisos.length > 1 ? `${avisos.length} avisos ativos — toque para ver` : "Toque para ver detalhes";
  els.alertSummary.hidden = false;
  els.navAlertBadge.hidden = false;
}

// ---------- início ----------
initTheme();
updateNotifyBtn();
initNav();
initDetailRows();
renderFavs();
renderTip();
loadNews();
loadRanking();
(function restoreLast() {
  try {
    const last = JSON.parse(localStorage.getItem("tb-last") || "null");
    if (last) { els.input.value = last.name !== "Minha localização" ? last.name : ""; loadWeather(last.lat, last.lon, last.name, last.region, last.ibge); }
  } catch {}
})();
