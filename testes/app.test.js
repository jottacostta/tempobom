// Testes do app num navegador de verdade (serviços de fora são simulados).
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const RAIZ = path.join(__dirname, "..");
const TIPOS = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png" };
let servidor, base, navegador;
let funcoes; // resposta das funções do Netlify: (caminho) => ({ status, corpo })

before(async () => {
  servidor = http.createServer((req, res) => {
    let p = new URL(req.url, "http://x").pathname;
    if (p.startsWith("/.netlify/")) {
      const { status = 200, corpo } = funcoes(p, req.method);
      res.writeHead(status, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(corpo));
    }
    if (p === "/") p = "/index.html";
    const arq = path.join(RAIZ, p);
    if (!fs.existsSync(arq)) { res.writeHead(404); return res.end(); }
    let dados = fs.readFileSync(arq);
    // o app usa o endereço do site principal; aqui ele aponta para este servidor
    if (p === "/app.js") dados = dados.toString().replaceAll("https://tempobom.netlify.app", base);
    res.writeHead(200, { "Content-Type": TIPOS[path.extname(p)] || "text/plain" });
    res.end(dados);
  });
  await new Promise((r) => servidor.listen(0, r));
  base = `http://localhost:${servidor.address().port}`;
  navegador = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
});
after(async () => { await navegador?.close(); servidor?.closeAllConnections(); servidor?.close(); });

// fusoH: diferença da cidade para UTC; os horários vêm na hora local da cidade, como na Open-Meteo.
function previsao({ fusoH = 0, temp = 25 } = {}) {
  const d0 = Math.floor((Date.now() + fusoH * 36e5) / 864e5) * 864e5;
  const serie = (n, passo, corte = 16) => Array.from({ length: n }, (_, i) => new Date(d0 + i * passo).toISOString().slice(0, corte));
  const H = serie(336, 36e5), M = serie(192, 9e5), D = serie(14, 864e5, 10);
  const f = (a, v) => a.map(() => v);
  return {
    utc_offset_seconds: fusoH * 3600,
    current: { temperature_2m: temp, relative_humidity_2m: 50, apparent_temperature: 26, is_day: 1, precipitation: 0, weather_code: 1, wind_speed_10m: 5, wind_gusts_10m: 9, surface_pressure: 1000, cloud_cover: 5, wind_direction_10m: 90 },
    hourly: { time: H, temperature_2m: f(H, 25), weather_code: f(H, 1), precipitation_probability: f(H, 0), is_day: f(H, 1), uv_index: f(H, 1), dew_point_2m: f(H, 1), visibility: f(H, 9000) },
    daily: { time: D, weather_code: f(D, 1), temperature_2m_max: f(D, 28), temperature_2m_min: f(D, 20), precipitation_probability_max: f(D, 0), precipitation_sum: f(D, 0), uv_index_max: f(D, 3), sunrise: D.map((x) => x + "T06:00"), sunset: D.map((x) => x + "T18:00"), daylight_duration: f(D, 43200), wind_speed_10m_max: f(D, 5) },
    minutely_15: { time: M, precipitation: f(M, 0) },
  };
}

// radar: respostas da API do RadarMeteorológico (null = fora do ar)
// clima: previsão, ou função (latitude) => previsão / { status } / promessa. ar: idem para a qualidade do ar.
async function abrir(t, { sw = false, radar = null, clima = previsao(), ar = null, fuso, preparar, relogio, rainFrames = null } = {}) {
  const ctx = await navegador.newContext({ serviceWorkers: sw ? "allow" : "block", timezoneId: fuso });
  t.after(() => ctx.close());
  await ctx.route((u) => !u.href.startsWith(base), async (rota) => {
    const u = new URL(rota.request().url());
    const json = (o) => rota.fulfill({ json: o, headers: { "Access-Control-Allow-Origin": "*" } });
    const lat = +u.searchParams.get("latitude");
    if (u.host === "api.open-meteo.com") {
      const c = typeof clima === "function" ? await clima(lat) : clima;
      if (c === null) return rota.abort();
      return c.status ? rota.fulfill({ status: c.status, json: { error: true }, headers: { "Access-Control-Allow-Origin": "*" } }) : json(c);
    }
    if (ar && u.host.startsWith("air-quality")) { const a = ar(lat); return a ? json(a) : rota.abort(); }
    if (rainFrames && u.host === "api.rainviewer.com") return json(rainFrames);
    if (radar && u.pathname.endsWith("/cidades")) return json({ cidades: radar.cidades });
    if (radar && u.pathname.endsWith("/alertas")) return json({ alertas: radar.alertas });
    return rota.abort();
  });
  const pg = await ctx.newPage();
  if (preparar) await pg.addInitScript(preparar);
  if (relogio) await pg.clock.install();
  await pg.goto(base + "/");
  return pg;
}
// Carrega um local e espera a consulta de alertas terminar.
async function carregar(pg, lat, lon, nome) {
  await pg.evaluate(async ([a, b, n]) => { await loadWeather(a, b, n, "X"); await loadAlerts(a, b); }, [lat, lon, nome]);
}
const abaAlertas = (pg) => pg.evaluate(() => { applyView("alerts"); return document.querySelector('.view[data-view="alerts"]').innerText; });
const aviso = (descricao, severidade = "Perigo") => ({ descricao, severidade, riscos: [], instrucoes: [] });
const semAvisos = () => ({ corpo: { avisos: [], noticias: [] } });
const foraDoAr = () => ({ status: 502, corpo: { erro: "x" } });

test("alerta novo aparece mesmo com o app já instalado (service worker)", async (t) => {
  funcoes = semAvisos;
  const pg = await abrir(t, { sw: true });
  await pg.evaluate(() => navigator.serviceWorker.ready);
  await pg.reload();
  await pg.waitForFunction(() => navigator.serviceWorker.controller);
  await carregar(pg, 2, 0, "Z");
  assert.match(await abaAlertas(pg), /Nenhum alerta/);
  funcoes = () => ({ corpo: { avisos: [aviso("Tempestade", "Grande Perigo")] } });
  await carregar(pg, 2, 0, "Z");
  assert.match(await abaAlertas(pg), /Tempestade/);
});

test("service worker só apaga caches do próprio Tempo Bom", async (t) => {
  funcoes = semAvisos;
  const ctx = await navegador.newContext();
  t.after(() => ctx.close());
  const p2 = await ctx.newPage();
  await p2.goto(base + "/manifest.json");
  await p2.evaluate(async () => {
    await caches.open("escala-setores-v1"); await caches.open("tempobom-v1");
    await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready;
  });
  await p2.waitForFunction(async () => !(await caches.has("tempobom-v1")));
  assert.equal(await p2.evaluate(() => caches.has("escala-setores-v1")), true);
});

test("o app abre sem internet depois de instalado", async (t) => {
  funcoes = semAvisos;
  const pg = await abrir(t, { sw: true });
  await pg.evaluate(() => navigator.serviceWorker.ready);
  await pg.reload();
  await pg.waitForFunction(() => navigator.serviceWorker.controller);
  await pg.context().setOffline(true);
  await pg.reload();
  assert.equal(await pg.locator(".brand-name").innerText(), "Tempo Bom");
});

test("resumo do topo mostra o alerta mais grave", async (t) => {
  funcoes = () => ({ corpo: { avisos: [aviso("Baixa Umidade", "Perigo Potencial"), aviso("Vendaval"), aviso("Tempestade", "Grande Perigo")] } });
  const pg = await abrir(t);
  await carregar(pg, 2, 0, "Z");
  assert.match(await pg.textContent("#asTitle"), /Tempestade/);
});

test("falha ao consultar alertas é avisada e dá para tentar de novo", async (t) => {
  funcoes = foraDoAr;
  const pg = await abrir(t);
  await carregar(pg, 2, 0, "Z");
  assert.match(await abaAlertas(pg), /Não foi possível verificar/);
  funcoes = () => ({ corpo: { avisos: [aviso("Tempestade")] } });
  await pg.click("#alertsRetry");
  await pg.waitForSelector(".alert-title");
  assert.doesNotMatch(await abaAlertas(pg), /Não foi possível/);
});

test("reserva não usa alertas de cidade distante com o mesmo nome", async (t) => {
  funcoes = foraDoAr;
  const radar = {
    cidades: [{ nome: "Santiago", uf: "RS", ibge: 4317400, latitude: -29.19, longitude: -54.87 }],
    alertas: [{ evento: "Vendaval", severidade: "Perigo", nivel: 2, geocodes: [4317400] }],
  };
  const pg = await abrir(t, { radar });
  await carregar(pg, -33.45, -70.66, "Santiago"); // Chile
  const texto = await abaAlertas(pg);
  assert.doesNotMatch(texto, /Vendaval/);
  assert.match(texto, /Não foi possível verificar/);
  await carregar(pg, -29.2, -54.9, "Santiago"); // RS
  assert.match(await abaAlertas(pg), /Vendaval/);
});

test("texto de fora nunca vira código na página", async (t) => {
  const mal = '<img src=x onerror="window.invadido=1">';
  funcoes = (p) => ({ corpo: p.endsWith("noticias")
    ? { noticias: [
      { title: "aspas", link: 'https://x.com/"><img src=x onerror="window.invadido=1">', source: "", pubDate: "" },
      { title: "script", link: "javascript:window.invadido=1", source: "", pubDate: "" },
      { title: "boa", link: "https://exemplo.com/a?b=1&c=2", source: "", pubDate: "" }] }
    : { avisos: [{ descricao: mal, severidade: mal, riscos: [mal], instrucoes: [mal] }] } });
  const clima = previsao();
  clima.current.relative_humidity_2m = clima.current.cloud_cover = mal;
  clima.hourly.precipitation_probability = clima.hourly.time.map(() => mal);
  const pg = await abrir(t, { clima });
  await carregar(pg, 2, 0, "Z");
  await pg.evaluate((n) => { setFavs([{ name: n, lat: 1, lon: 1 }]); renderFavs(); }, mal);
  await pg.waitForSelector(".news-item", { state: "attached" });
  await pg.waitForTimeout(300);
  assert.equal(await pg.evaluate(() => window.invadido), undefined);
  assert.equal(await pg.locator("img[src=x]").count(), 0);
  assert.equal(await pg.locator('a[href^="javascript"]').count(), 0);
  assert.equal(await pg.locator(".news-item", { hasText: "boa" }).getAttribute("href"), "https://exemplo.com/a?b=1&c=2");
});

const horaEm = (fusoH, ms = Date.now()) => new Date(ms + fusoH * 36e5).toISOString().slice(11, 16);

test("cidade em outro fuso mostra a hora de lá", async (t) => {
  funcoes = semAvisos;
  const clima = previsao({ fusoH: 9 }); // Tóquio
  // chuva daqui a ~1h, na hora local da cidade
  const alvo = Date.now() + 36e5;
  const i = clima.minutely_15.time.findIndex((x) => Date.parse(x + "Z") - 9 * 36e5 >= alvo);
  clima.minutely_15.precipitation[i] = 1;
  const pg = await abrir(t, { clima, fuso: "America/Sao_Paulo" });
  const antes = horaEm(9).slice(0, 2);
  await carregar(pg, 2, 0, "Tóquio");
  const depois = horaEm(9).slice(0, 2);
  assert.ok([antes + "h", depois + "h"].includes(await pg.textContent(".hr-time")));
  const mc = await pg.textContent("#mcText");
  assert.ok(mc.includes(`(${clima.minutely_15.time[i].slice(11)})`), mc);
  assert.equal(await pg.textContent("#sunrise"), "06:00");
  const esperado = Math.max(0, Math.min(1, (Date.now() + 9 * 36e5 - Date.parse(clima.daily.sunrise[0] + "Z")) / (12 * 36e5)));
  const x = +(await pg.locator("#sunArc circle").getAttribute("cx"));
  assert.ok(Math.abs(x - (130 - 120 * Math.cos(Math.PI * esperado))) < 2, `sol em ${x}`);
});

test("trocar de cidade rápido não mistura os dados", async (t) => {
  funcoes = semAvisos;
  const clima = async (lat) => { if (lat === 1) await new Promise((r) => setTimeout(r, 500)); return previsao({ temp: lat === 1 ? 11 : 22 }); };
  const pg = await abrir(t, { clima });
  await pg.evaluate(() => Promise.all([loadWeather(1, 0, "A", "X"), loadWeather(2, 0, "B", "X")]));
  assert.deepEqual(await pg.evaluate(() => [els.place.textContent, els.temp.textContent, currentLoc.name, JSON.parse(localStorage.getItem("tb-last")).name]), ["B", "22", "B", "B"]);
  assert.equal(await pg.evaluate(() => els.content.classList.contains("loading")), false);
});

test("erro do serviço não culpa a conexão nem estraga a cidade na tela", async (t) => {
  funcoes = semAvisos;
  const pg = await abrir(t, { clima: (lat) => (lat === 9 ? { status: 429 } : lat === 8 ? null : previsao()) });
  await carregar(pg, 2, 0, "Boa");
  await pg.evaluate(() => loadWeather(9, 0, "Ruim", "X"));
  const msg = await pg.textContent("#error");
  assert.match(msg, /serviço de previsão/);
  assert.doesNotMatch(msg, /conexão/);
  assert.deepEqual(await pg.evaluate(() => [els.place.textContent, currentLoc.name, currentData.current.temperature_2m]), ["Boa", "Boa", 25]);
  await pg.evaluate(() => loadWeather(8, 0, "SemRede", "X"));
  assert.match(await pg.textContent("#error"), /conexão/);
});

test("qualidade do ar da cidade anterior não fica na tela", async (t) => {
  funcoes = semAvisos;
  const pg = await abrir(t, { ar: (lat) => (lat === 3 ? { current: { european_aqi: 85 } } : null) });
  await pg.evaluate(() => loadWeather(3, 0, "Poluída", "X"));
  await pg.waitForFunction(() => /85/.test(els.detailRows.textContent));
  await pg.evaluate(() => loadWeather(2, 0, "Limpa", "X"));
  await pg.waitForFunction(() => !els.airEmpty.hidden);
  const linha = await pg.textContent("#detailRows");
  assert.doesNotMatch(linha, /85/);
  assert.match(linha, /[Ii]ndisponível/);
});

test("mostra a idade dos dados e atualiza ao voltar para o app", async (t) => {
  funcoes = semAvisos;
  let consultas = 0, rede = true;
  const pg = await abrir(t, { relogio: true, clima: () => { consultas++; return rede ? previsao() : null; } });
  await carregar(pg, 2, 0, "Z");
  assert.match(await pg.textContent("#updated"), /Atualizado agora/);
  await pg.clock.runFor(11 * 60000);
  assert.match(await pg.textContent("#updated"), /há 1[01] min/);
  assert.equal(consultas, 1);
  rede = false;
  await pg.clock.fastForward(3 * 3600000);
  await pg.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  assert.match(await pg.textContent("#updated"), /há 3 h/);
  await pg.waitForFunction(() => !els.error.hidden);
  rede = true;
  await pg.clock.runFor(7 * 60000);
  await pg.waitForFunction(() => /Atualizado agora|há [0-6] min/.test(els.updated.textContent));
  assert.ok(consultas >= 3 && consultas <= 4, `consultas ${consultas}`);
});

test("cancelar o compartilhamento não baixa a imagem", async (t) => {
  funcoes = semAvisos;
  const pg = await abrir(t);
  await carregar(pg, 2, 0, "Z");
  const baixou = (erro) => pg.evaluate(async (nome) => {
    let n = 0;
    HTMLAnchorElement.prototype.click = () => { n++; };
    navigator.canShare = () => true;
    navigator.share = async () => { throw new DOMException("x", nome); };
    await shareCard();
    return n;
  }, erro);
  assert.equal(await baixou("AbortError"), 0);
  assert.equal(await baixou("NotAllowedError"), 1); // sem suporte de verdade: baixa
});

test("sugestões não reabrem depois da busca nem mostram texto antigo", async (t) => {
  funcoes = semAvisos;
  const pg = await abrir(t);
  await pg.evaluate(() => {
    const original = window.fetch;
    window.fetch = async (u, o) => {
      if (!String(u).includes("/cidades")) return original(u, o);
      const q = new URL(u).searchParams.get("q");
      await new Promise((r) => setTimeout(r, q === "Sa" ? 700 : 100));
      return Response.json({ cidades: [{ nome: q, uf: "SP", latitude: 2, longitude: 0, ibge: 1 }] });
    };
  });
  await pg.fill("#searchInput", "Natal");
  await pg.press("#searchInput", "Enter");
  await pg.waitForTimeout(700);
  assert.equal(await pg.isVisible("#suggestions"), false);
  await pg.fill("#searchInput", "Sa");
  await pg.waitForTimeout(350);
  await pg.fill("#searchInput", "Santos");
  await pg.waitForTimeout(1000);
  assert.match(await pg.textContent("#suggestions"), /Santos/);
});

// Push de mentira: o Chromium de teste não tem serviço de push.
const pushFalso = () => {
  window.Notification = class { static permission = "granted"; static requestPermission = async () => "granted"; };
  window.inscrito = null;
  const pushManager = {
    getSubscription: async () => window.inscrito,
    subscribe: async () => (window.inscrito = {
      endpoint: "https://fcm.googleapis.com/x",
      toJSON() { if (!window.inscrito) throw new Error("inscrição já cancelada"); return { endpoint: this.endpoint, keys: { p256dh: "publica-ficticia", auth: "prova-ficticia" } }; },
      unsubscribe: async () => { window.inscrito = null; return true; },
    }),
  };
  const reg = { pushManager, showNotification: async () => {} };
  Object.defineProperty(navigator, "serviceWorker", { value: { ready: Promise.resolve(reg), getRegistration: async () => reg, register: async () => reg } });
};
const toast = (pg) => pg.textContent("#tbToast");

test("não diz que ativou as notificações se o servidor recusar", async (t) => {
  funcoes = (p) => (p.endsWith("subscribe") ? { status: 500, corpo: {} } : semAvisos());
  const pg = await abrir(t, { preparar: pushFalso });
  await pg.click("#notifyBtn");
  await pg.waitForFunction(() => /servidor|ativadas!/.test(document.getElementById("tbToast")?.textContent));
  assert.match(await toast(pg), /servidor/);
  funcoes = semAvisos;
  await pg.click("#notifyBtn"); // desliga
  await pg.click("#notifyBtn"); // liga de novo
  await pg.waitForFunction(() => /ativadas!/.test(document.getElementById("tbToast").textContent));
});

test("desligar as notificações sem internet cancela no aparelho", async (t) => {
  funcoes = semAvisos;
  const pg = await abrir(t, { preparar: pushFalso });
  await pg.click("#notifyBtn");
  await pg.waitForFunction(() => /ativadas!/.test(document.getElementById("tbToast")?.textContent));
  await pg.context().setOffline(true);
  await pg.click("#notifyBtn");
  await pg.waitForTimeout(300);
  assert.equal(await pg.evaluate(() => window.inscrito), null);
});

test("sino ligado sem inscrição se inscreve de novo ao abrir o app", async (t) => {
  const pedidos = [];
  funcoes = (p, metodo) => { if (p.endsWith("subscribe")) pedidos.push(metodo); return semAvisos(); };
  const pg = await abrir(t, { preparar: pushFalso });
  await pg.evaluate(() => localStorage.setItem("tb-notify", "1"));
  await carregar(pg, 2, 0, "Z");
  await pg.waitForFunction(() => window.inscrito, null, { timeout: 3000 });
  await pg.waitForTimeout(200);
  assert.deepEqual(pedidos, ["POST"]);
});

test("desligar notificações envia a prova capturada antes de cancelar no aparelho", async (t) => {
  funcoes = semAvisos;
  const pg = await abrir(t, { preparar: pushFalso });
  await pg.click("#notifyBtn");
  await pg.waitForFunction(() => /ativadas!/.test(document.getElementById("tbToast").textContent));
  const pedido = pg.waitForRequest(r => r.url().endsWith("/subscribe") && r.method() === "DELETE");
  await pg.click("#notifyBtn");
  const enviado = (await pedido).postDataJSON();
  assert.equal(enviado.subscription.endpoint, "https://fcm.googleapis.com/x");
  assert.equal(enviado.subscription.keys.auth, "prova-ficticia");
  assert.equal(await pg.evaluate(() => window.inscrito), null);
});

test("linha do tempo do radar usa fuso da cidade e liga pontos a quadros RainViewer", async (t) => {
  funcoes = semAvisos;
  const clima = previsao({ fusoH: 9 });
  clima.timezone = "Asia/Tokyo";
  const alvo = Date.now() + 3600000;
  const i = clima.minutely_15.time.findIndex(x => Date.parse(x + "Z") - 9 * 36e5 >= alvo);
  clima.minutely_15.precipitation[i] = 1;
  const instante = Date.parse(clima.minutely_15.time[i] + "Z") - 9 * 36e5;
  const pg = await abrir(t, { clima, fuso: "America/Sao_Paulo", rainFrames: {
    host: "https://tiles.example.invalid", radar: { past: [{ time: Math.floor(Date.now() / 1000) - 900, path: "/passado" }],
      nowcast: [{ time: instante / 1000, path: "/futuro" }] }
  }, preparar: () => {
    // Somente a interface Leaflet; as respostas de API são inteiramente fictícias.
    const map = { setView() { return this; }, invalidateSize() {}, removeLayer() {} };
    const layer = () => ({ addTo() { return this; }, setOpacity(n) { this.opacity = n; }, setLatLng() {} });
    window.L = { map: () => map, tileLayer: layer, circleMarker: layer };
  }});
  await carregar(pg, 2, 0, "Tóquio");
  await pg.waitForFunction(() => radar.frames.length === 2 && radar.timeline.length > 1);
  await pg.evaluate(() => applyView("radar"));
  const estado = await pg.evaluate((alvo) => {
    const i = radar.timeline.findIndex(p => p.time.getTime() === alvo);
    pauseRadarAt(i);
    return { i, idx: radar.idx, tempo: radar.timeline[radar.timelineIdx].time.getTime(), labels: document.querySelectorAll(".radar-rain-point").length,
      opacidade: radar.layers[1].opacity, texto: els.radarTime.textContent };
  }, instante);
  assert.ok(estado.i >= 0 && estado.labels > 1, JSON.stringify(estado));
  assert.equal(estado.tempo, instante);
  assert.equal(estado.idx, 1);
  assert.equal(estado.opacidade, 0.75);
  assert.match(estado.texto, /previsão/);
  assert.match(await pg.textContent("#radarSummary"), /Chuva prevista/);
});

test("Leaflet tem URLs fixas, integridade SRI e crossorigin", async (t) => {
  funcoes = semAvisos;
  const pg = await abrir(t);
  const recursos = await pg.evaluate(() => [...document.querySelectorAll("[src*='leaflet'],[href*='leaflet']")].map(e => ({
    url: e.src || e.href, integrity: e.integrity, crossOrigin: e.crossOrigin,
  })));
  assert.equal(recursos.length, 2);
  assert.ok(recursos.every(r => r.url.includes("leaflet@1.9.4/dist/") && /^sha256-/.test(r.integrity) && r.crossOrigin === "anonymous"));
});
