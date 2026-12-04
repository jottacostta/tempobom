"use strict";

/* Tempo Bom — previsão do tempo grátis via Open-Meteo (sem chave/API key) */

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const AQI_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const RAINVIEWER_URL = "https://api.rainviewer.com/public/weather-maps.json";
// Netlify Function (proxy do INMET). Absoluta p/ funcionar mesmo fora do Netlify.
const ALERTAS_URL = "https://tempobom.netlify.app/.netlify/functions/alertas";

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
  alertsSec: $("alertsSec"), alerts: $("alerts"),
  installBtn: $("installBtn"), iosHint: $("iosHint"),
};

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
els.input.addEventListener("input", () => {
  clearTimeout(sugTimer);
  const q = els.input.value.trim();
  if (q.length < 2) { hideSuggestions(); return; }
  sugTimer = setTimeout(() => fetchSuggestions(q), 300);
});

async function fetchSuggestions(q) {
  try {
    const url = `${GEO_URL}?name=${encodeURIComponent(q)}&count=6&language=pt&format=json`;
    const res = await fetch(url);
    const data = await res.json();
    renderSuggestions(data.results || []);
  } catch { hideSuggestions(); }
}

function renderSuggestions(list) {
  if (!list.length) { hideSuggestions(); return; }
  els.sug.innerHTML = "";
  list.forEach((p) => {
    const li = document.createElement("li");
    const region = [p.admin1, p.country].filter(Boolean).join(", ");
    li.innerHTML = `<div>${p.name}</div><div class="sug-sub">${region}</div>`;
    li.addEventListener("click", () => {
      hideSuggestions();
      els.input.value = p.name;
      loadWeather(p.latitude, p.longitude, p.name, region);
    });
    els.sug.appendChild(li);
  });
  els.sug.hidden = false;
}
function hideSuggestions() { els.sug.hidden = true; els.sug.innerHTML = ""; }
document.addEventListener("click", (e) => {
  if (!els.form.contains(e.target)) hideSuggestions();
});

els.form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = els.input.value.trim();
  if (!q) return;
  hideSuggestions();
  try {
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
      let name = "Sua localização", region = "";
      try {
        // geocodificação reversa simples via Open-Meteo não existe; usamos coordenadas
        name = "Minha localização";
      } catch {}
      loadWeather(latitude, longitude, name, region);
    },
    () => { els.geoBtn.textContent = "📍"; showError("Não foi possível obter sua localização."); },
    { timeout: 10000 }
  );
});

// ---------- carregar previsão ----------
async function loadWeather(lat, lon, name, region) {
  showError(null);
  els.content.classList.add("loading");
  try {
    const params = new URLSearchParams({
      latitude: lat, longitude: lon,
      current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m",
      hourly: "temperature_2m,weather_code,precipitation_probability,is_day",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max",
      timezone: "auto", forecast_days: "7",
    });
    const data = await (await fetch(`${FORECAST_URL}?${params}`)).json();
    render(data, name, region);
    loadAqi(lat, lon);
    initRadar(lat, lon);
    loadAlerts(lat, lon);
    try { localStorage.setItem("tb-last", JSON.stringify({ lat, lon, name, region })); } catch {}
  } catch {
    showError("Não foi possível carregar a previsão. Verifique sua conexão.");
  } finally {
    els.content.classList.remove("loading");
  }
}

function render(data, name, region) {
  const c = data.current;
  const isDay = c.is_day === 1;
  const info = wmoInfo(c.weather_code, isDay);

  els.placeholder.hidden = true;
  els.current.hidden = false;
  els.hourlySec.hidden = false;
  els.dailySec.hidden = false;

  els.place.textContent = region ? `${name}` : name;
  els.updated.textContent = "Atualizado agora · " + (region || "");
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
}

function nowHourIndex(data) {
  const times = data.hourly.time || [];
  const now = Date.now();
  for (let i = 0; i < times.length; i++) {
    if (new Date(times[i]).getTime() >= now - 3600000) return i;
  }
  return 0;
}

function renderHourly(data) {
  const h = data.hourly;
  const start = nowHourIndex(data);
  els.hourly.innerHTML = "";
  for (let i = start; i < Math.min(start + 24, h.time.length); i++) {
    const d = new Date(h.time[i]);
    const isDay = (h.is_day || [])[i] === 1;
    const info = wmoInfo(h.weather_code[i], isDay);
    const rain = h.precipitation_probability[i] ?? 0;
    const div = document.createElement("div");
    div.className = "hour";
    div.innerHTML = `
      <div class="h-time">${String(d.getHours()).padStart(2, "0")}h</div>
      <div class="h-ico">${info.icon}</div>
      <div class="h-temp">${Math.round(h.temperature_2m[i])}°</div>
      <div class="h-rain">${rain > 0 ? "💧" + rain + "%" : "&nbsp;"}</div>`;
    els.hourly.appendChild(div);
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
async function loadAlerts(lat, lon) {
  els.alertsSec.hidden = true;
  els.alerts.innerHTML = "";
  try {
    const r = await fetch(`${ALERTAS_URL}?lat=${lat}&lon=${lon}`);
    if (!r.ok) return;
    const d = await r.json();
    const avisos = d.avisos || [];
    if (!avisos.length) return;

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
          <span class="alert-title">${a.descricao}</span>
          ${a.severidade ? `<span class="alert-sev">${a.severidade}</span>` : ""}
        </div>
        ${periodo ? `<div class="alert-when">${periodo}</div>` : ""}
        ${risco ? `<div class="alert-risk">${risco}</div>` : ""}
        ${instr ? `<details><summary>O que fazer</summary><p>${instr}</p></details>` : ""}`;
      els.alerts.appendChild(div);
    });
    els.alertsSec.hidden = false;
  } catch { /* função indisponível (ex.: host sem Netlify) — ignora */ }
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
  try {
    const p = new URLSearchParams({ latitude: lat, longitude: lon, current: "european_aqi,pm2_5,pm10", timezone: "auto" });
    const d = await (await fetch(`${AQI_URL}?${p}`)).json();
    const c = d.current;
    if (!c || c.european_aqi == null) { els.aqiSec.hidden = true; return; }
    const [label, bg, fg] = aqiCategory(c.european_aqi);
    els.aqiBadge.textContent = Math.round(c.european_aqi);
    els.aqiBadge.style.background = bg;
    els.aqiBadge.style.color = fg;
    els.aqiLabel.textContent = label;
    els.aqiPm25.textContent = c.pm2_5 != null ? c.pm2_5.toFixed(1) : "--";
    els.aqiPm10.textContent = c.pm10 != null ? c.pm10.toFixed(1) : "--";
    els.aqiSec.hidden = false;
  } catch { els.aqiSec.hidden = true; }
}

// ---------- radar de chuva (RainViewer + Leaflet) ----------
const radar = { map: null, marker: null, layers: [], frames: [], pastLen: 0, idx: 0, timer: null, playing: true, host: "" };

async function initRadar(lat, lon) {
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
    setTimeout(() => radar.map.invalidateSize(), 150);
    await loadRadarFrames();
  } catch { els.radarSec.hidden = true; }
}

async function loadRadarFrames() {
  const data = await (await fetch(RAINVIEWER_URL)).json();
  radar.host = data.host;
  const past = (data.radar && data.radar.past) || [];
  const now = (data.radar && data.radar.nowcast) || [];
  radar.pastLen = past.length;
  radar.frames = past.concat(now);
  radar.layers.forEach((l) => radar.map.removeLayer(l));
  radar.layers = radar.frames.map((f) =>
    L.tileLayer(`${radar.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, { opacity: 0, tileSize: 256, zIndex: 5 }).addTo(radar.map)
  );
  radar.idx = Math.max(0, radar.pastLen - 1); // começa no último quadro observado
  showRadarFrame(radar.idx);
  startRadar();
}

function showRadarFrame(i) {
  radar.layers.forEach((l, j) => l.setOpacity(j === i ? 0.75 : 0));
  const f = radar.frames[i];
  if (f) {
    const d = new Date(f.time * 1000);
    const hhmm = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    els.radarTime.textContent = hhmm + (i >= radar.pastLen ? " · previsão" : "");
  }
}
function startRadar() {
  stopRadar();
  radar.playing = true;
  els.radarPlay.textContent = "⏸";
  radar.timer = setInterval(() => {
    radar.idx = (radar.idx + 1) % radar.frames.length;
    showRadarFrame(radar.idx);
  }, 700);
}
function stopRadar() { if (radar.timer) { clearInterval(radar.timer); radar.timer = null; } }
els.radarPlay.addEventListener("click", () => {
  if (radar.playing) { stopRadar(); radar.playing = false; els.radarPlay.textContent = "▶"; }
  else startRadar();
});

function showError(msg) {
  if (!msg) { els.error.hidden = true; els.error.textContent = ""; return; }
  els.error.hidden = false;
  els.error.textContent = msg;
}

// ---------- início ----------
initTheme();
(function restoreLast() {
  try {
    const last = JSON.parse(localStorage.getItem("tb-last") || "null");
    if (last) { els.input.value = last.name !== "Minha localização" ? last.name : ""; loadWeather(last.lat, last.lon, last.name, last.region); }
  } catch {}
})();
