// Testes das funções do Netlify (sem internet: INMET, Blobs e envio são simulados).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const gravados = new Map();
const enviados = [];
let aoEnviar = null; // (mensagem, opcoes) => … para os testes que olham o envio
const loja = {
  setJSON: async (k, v) => { gravados.set(k, v); },
  get: async (k) => gravados.get(k),
  delete: async (k) => { gravados.delete(k); },
  list: async () => ({ blobs: [...gravados.keys()].map((key) => ({ key })) }),
};
function simular(nome, exports) {
  const id = require.resolve(nome);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
simular("@netlify/blobs", { getStore: () => loja });
simular("web-push", { setVapidDetails() {}, sendNotification: async (s, corpo, opcoes) => { enviados.push(s.endpoint); await aoEnviar?.(JSON.parse(corpo), opcoes); } });
process.env.VAPID_PUBLIC = process.env.VAPID_PRIVATE = "teste";

const subscribe = require("../netlify/functions/subscribe").handler;
const alertas = require("../netlify/functions/alertas").handler;
const { enviarParaTodos } = require("../netlify/functions/lib/push");

const b64 = (n) => crypto.randomBytes(n).toString("base64url");
const chaves = () => ({ p256dh: Buffer.concat([Buffer.from([4]), crypto.randomBytes(64)]).toString("base64url"), auth: b64(16) });
const inscricao = (endpoint, extra = {}) => ({ subscription: { endpoint, keys: chaves() }, loc: { lat: -3.7, lon: -38.5, name: "Fortaleza" }, ...extra });
const post = (corpo) => subscribe({ httpMethod: "POST", body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) });

test("subscribe aceita os serviços de push dos navegadores", async () => {
  for (const url of [
    "https://fcm.googleapis.com/fcm/send/abc", "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc", "https://wns2-by3p.notify.windows.com/w/?token=abc",
  ]) assert.equal((await post(inscricao(url))).statusCode, 200, url);
  assert.equal(gravados.size, 4);
  assert.equal((await post(inscricao("https://fcm.googleapis.com/x", { loc: null }))).statusCode, 200);
});

test("subscribe recusa endereço que não é de serviço de push", async () => {
  gravados.clear();
  for (const url of [
    "https://exemplo.com/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.exemplo.com/x",
    "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/x", "https://falsopush.apple.com/x", "nada", 42,
  ]) assert.equal((await post(inscricao(url))).statusCode, 400, String(url));
  assert.equal(gravados.size, 0);
});

test("subscribe recusa chaves, local ou corpo inválidos", async () => {
  gravados.clear();
  const ok = "https://fcm.googleapis.com/x";
  assert.equal((await post({ subscription: { endpoint: ok } })).statusCode, 400);
  assert.equal((await post({ subscription: { endpoint: ok, keys: { p256dh: "a", auth: "b" } } })).statusCode, 400);
  assert.equal((await post(inscricao(ok, { loc: { lat: 200, lon: 0 } }))).statusCode, 400);
  assert.equal((await post(inscricao(ok, { loc: { lat: "x", lon: 0 } }))).statusCode, 400);
  assert.equal((await post("null")).statusCode, 400);
  assert.equal((await post(inscricao(ok, { lixo: "x".repeat(20000) }))).statusCode, 413);
  assert.equal(gravados.size, 0);
});

test("subscribe grava só os campos esperados", async () => {
  gravados.clear();
  const c = inscricao("https://fcm.googleapis.com/x");
  c.subscription.lixo = 1; c.loc.lixo = 1; c.loc.name = "a".repeat(500);
  await post(c);
  const [r] = gravados.values();
  assert.deepEqual(Object.keys(r.subscription).sort(), ["endpoint", "keys"]);
  assert.deepEqual(Object.keys(r.loc).sort(), ["lat", "lon", "name"]);
  assert.equal(r.loc.name.length, 100);
});

test("envio ignora registros antigos com endereço falso", async () => {
  gravados.clear(); enviados.length = 0;
  gravados.set("falso", inscricao("https://exemplo.com/x"));
  gravados.set("bom", inscricao("https://fcm.googleapis.com/x"));
  const r = await enviarParaTodos({ title: "t", body: "b" });
  assert.deepEqual(enviados, ["https://fcm.googleapis.com/x"]);
  assert.equal(r.enviados, 1);
});

test("alertas vêm do mais grave para o mais leve", async (t) => {
  const poligono = JSON.stringify({ type: "Polygon", coordinates: [[[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]] });
  const a = (descricao, severidade) => ({ descricao, severidade, poligono });
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({
    hoje: [a("Baixa Umidade", "Perigo Potencial"), a("Vendaval", "Perigo")], futuro: [a("Tempestade", "Grande Perigo")],
  })));
  const r = await alertas({ httpMethod: "GET", queryStringParameters: { lat: "0", lon: "0" } });
  assert.deepEqual(JSON.parse(r.body).avisos.map((x) => x.descricao), ["Tempestade", "Vendaval", "Baixa Umidade"]);
});

// Simula INMET (sem avisos) e Open-Meteo, contando as consultas.
function simularClima(t, codigo = 81, espera = 0) {
  const c = { alertas: 0, previsao: 0 };
  t.mock.method(globalThis, "fetch", async (url) => {
    if (espera) await new Promise((r) => setTimeout(r, espera));
    if (String(url).includes("/alertas")) { c.alertas++; return Response.json({ avisos: [] }); }
    c.previsao++;
    return Response.json({ daily: { weather_code: [codigo], temperature_2m_max: [30], temperature_2m_min: [22], precipitation_probability_max: [80] } });
  });
  t.after(() => { aoEnviar = null; });
  return c;
}

test("ícone do resumo combina com o tempo (chuva não vira neve)", async (t) => {
  for (const [codigo, icone] of [[0, "☀️"], [2, "⛅"], [3, "☁️"], [45, "🌫️"], [63, "🌧️"], [73, "🌨️"], [80, "🌧️"], [81, "🌧️"], [82, "🌧️"], [85, "🌨️"], [95, "⛈️"]]) {
    await t.test(`código ${codigo}`, async (t2) => {
      simularClima(t2, codigo);
      gravados.clear(); gravados.set("a", inscricao("https://fcm.googleapis.com/x"));
      let titulo; aoEnviar = (m) => { titulo = m.title; };
      await enviarParaTodos(null);
      assert.ok(titulo.startsWith(icone), titulo);
    });
  }
});

test("aviso atrasado perde a validade no mesmo dia e o novo substitui o antigo", async (t) => {
  simularClima(t);
  gravados.clear(); gravados.set("a", inscricao("https://fcm.googleapis.com/x"));
  let op; aoEnviar = (_, o) => { op = o; };
  await enviarParaTodos(null);
  assert.ok(op.TTL > 0 && op.TTL <= 12 * 3600, `TTL ${op.TTL}`);
  assert.equal(op.topic, "tb-resumo");
  assert.ok(op.timeout > 0);
});

test("envio para muitos inscritos é em paralelo e consulta cada local uma vez", async (t) => {
  const c = simularClima(t, 81, 20);
  gravados.clear(); enviados.length = 0;
  for (let i = 0; i < 60; i++) gravados.set("k" + i, inscricao("https://fcm.googleapis.com/" + i));
  gravados.set("rio", inscricao("https://fcm.googleapis.com/rio", { loc: { lat: -22.9, lon: -43.2, name: "Rio" } }));
  let juntos = 0, pico = 0;
  aoEnviar = async () => { pico = Math.max(pico, ++juntos); await new Promise((r) => setTimeout(r, 5)); juntos--; };
  const r = await enviarParaTodos(null);
  assert.equal(r.enviados, 61);
  assert.equal(new Set(enviados).size, 61);
  assert.deepEqual(c, { alertas: 2, previsao: 2 });
  assert.ok(pico > 1 && pico <= 10, `pico ${pico}`);
});
