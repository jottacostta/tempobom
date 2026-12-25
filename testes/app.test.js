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
      const { status = 200, corpo } = funcoes(p);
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
  navegador = await chromium.launch();
});
after(async () => { await navegador?.close(); servidor?.closeAllConnections(); servidor?.close(); });

function previsao() {
  const d0 = Math.floor(Date.now() / 864e5) * 864e5;
  const serie = (n, passo, corte = 16) => Array.from({ length: n }, (_, i) => new Date(d0 + i * passo).toISOString().slice(0, corte));
  const H = serie(336, 36e5), M = serie(192, 9e5), D = serie(14, 864e5, 10);
  const f = (a, v) => a.map(() => v);
  return {
    current: { temperature_2m: 25, relative_humidity_2m: 50, apparent_temperature: 26, is_day: 1, precipitation: 0, weather_code: 1, wind_speed_10m: 5, wind_gusts_10m: 9, surface_pressure: 1000, cloud_cover: 5, wind_direction_10m: 90 },
    hourly: { time: H, temperature_2m: f(H, 25), weather_code: f(H, 1), precipitation_probability: f(H, 0), is_day: f(H, 1), uv_index: f(H, 1), dew_point_2m: f(H, 1), visibility: f(H, 9000) },
    daily: { time: D, weather_code: f(D, 1), temperature_2m_max: f(D, 28), temperature_2m_min: f(D, 20), precipitation_probability_max: f(D, 0), precipitation_sum: f(D, 0), uv_index_max: f(D, 3), sunrise: D.map((x) => x + "T06:00"), sunset: D.map((x) => x + "T18:00"), daylight_duration: f(D, 43200), wind_speed_10m_max: f(D, 5) },
    minutely_15: { time: M, precipitation: f(M, 0) },
  };
}

// radar: respostas da API do RadarMeteorológico (null = fora do ar)
async function abrir(t, { sw = false, radar = null, clima = previsao() } = {}) {
  const ctx = await navegador.newContext({ serviceWorkers: sw ? "allow" : "block" });
  t.after(() => ctx.close());
  await ctx.route((u) => !u.href.startsWith(base), (rota) => {
    const u = new URL(rota.request().url());
    const json = (o) => rota.fulfill({ json: o, headers: { "Access-Control-Allow-Origin": "*" } });
    if (u.host === "api.open-meteo.com") return json(clima);
    if (radar && u.pathname.endsWith("/cidades")) return json({ cidades: radar.cidades });
    if (radar && u.pathname.endsWith("/alertas")) return json({ alertas: radar.alertas });
    return rota.abort();
  });
  const pg = await ctx.newPage();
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
