// Testes das funções do Netlify (sem internet: INMET, Blobs e envio são simulados).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const gravados = new Map();
const enviados = [];
let aoEnviar = null; // (mensagem, opcoes) => … para os testes que olham o envio
const etag = (v) => v === undefined ? undefined : crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex");
const loja = {
  setJSON: async (k, v, opts = {}) => {
    const anterior = gravados.get(k);
    if (opts.onlyIfNew && anterior !== undefined) return { modified: false };
    if (opts.onlyIfMatch && etag(anterior) !== opts.onlyIfMatch) return { modified: false };
    gravados.set(k, structuredClone(v));
    return { modified: true, etag: etag(v) };
  },
  getWithMetadata: async (k) => gravados.has(k) ? { data: structuredClone(gravados.get(k)), etag: etag(gravados.get(k)) } : null,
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
const { keyFor, legacyKeyFor, expirar } = require("../netlify/functions/lib/assinaturas");
const { createHandler: criarTeste } = require("../netlify/functions/push-test");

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
  gravados.set(legacyKeyFor("https://fcm.googleapis.com/x"), inscricao("https://fcm.googleapis.com/x"));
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
      gravados.clear(); gravados.set(keyFor("https://fcm.googleapis.com/x"), inscricao("https://fcm.googleapis.com/x"));
      let titulo; aoEnviar = (m) => { titulo = m.title; };
      await enviarParaTodos(null);
      assert.ok(titulo.startsWith(icone), titulo);
    });
  }
});

test("aviso atrasado perde a validade no mesmo dia e o novo substitui o antigo", async (t) => {
  simularClima(t);
  gravados.clear(); gravados.set(keyFor("https://fcm.googleapis.com/x"), inscricao("https://fcm.googleapis.com/x"));
  let op; aoEnviar = (_, o) => { op = o; };
  await enviarParaTodos(null);
  assert.ok(op.TTL > 0 && op.TTL <= 12 * 3600, `TTL ${op.TTL}`);
  assert.equal(op.topic, "tb-resumo");
  assert.ok(op.timeout > 0);
});

test("envio para muitos inscritos é em paralelo e consulta cada local uma vez", async (t) => {
  const c = simularClima(t, 81, 20);
  gravados.clear(); enviados.length = 0;
  for (let i = 0; i < 60; i++) gravados.set(keyFor("https://fcm.googleapis.com/" + i), inscricao("https://fcm.googleapis.com/" + i));
  gravados.set(keyFor("https://fcm.googleapis.com/rio"), inscricao("https://fcm.googleapis.com/rio", { loc: { lat: -22.9, lon: -43.2, name: "Rio" } }));
  let juntos = 0, pico = 0;
  aoEnviar = async () => { pico = Math.max(pico, ++juntos); await new Promise((r) => setTimeout(r, 5)); juntos--; };
  const r = await enviarParaTodos(null);
  assert.equal(r.enviados, 61);
  assert.equal(new Set(enviados).size, 61);
  assert.deepEqual(c, { alertas: 2, previsao: 2 });
  assert.ok(pico > 1 && pico <= 10, `pico ${pico}`);
});

const del = (corpo) => subscribe({ httpMethod: "DELETE", body: JSON.stringify(corpo) });

test("chave completa separa colisão legada e preserva a inscrição de outra pessoa", async () => {
  gravados.clear();
  const prefixo = "https://fcm.googleapis.com/fcm/send/" + "A".repeat(120);
  const a = inscricao(prefixo + "A"), b = inscricao(prefixo + "B");
  const ka = a.subscription.endpoint, kb = b.subscription.endpoint;
  assert.equal(legacyKeyFor(ka), legacyKeyFor(kb)); // reproduz a falha antiga
  assert.notEqual(keyFor(ka), keyFor(kb)); // nova chave
  gravados.set(legacyKeyFor(kb), b);
  assert.equal((await post(a)).statusCode, 200);
  assert.deepEqual(gravados.get(legacyKeyFor(kb)), b);
  assert.equal((await del(a)).statusCode, 200);
  assert.deepEqual(gravados.get(legacyKeyFor(kb)), b);
  assert.equal((await post(b)).statusCode, 200);
  assert.deepEqual(gravados.get(legacyKeyFor(kb)), { migratedTo: keyFor(kb) });
  assert.equal(gravados.get(keyFor(kb)).subscription.endpoint, kb);
});

test("inscrição existente e legada exigem as chaves corretas; DELETE sem prova é rejeitado", async () => {
  gravados.clear(); enviados.length = 0;
  const a = inscricao("https://fcm.googleapis.com/x"), outra = inscricao(a.subscription.endpoint);
  const key = keyFor(a.subscription.endpoint), legacy = legacyKeyFor(a.subscription.endpoint);
  gravados.set(legacy, a);
  assert.equal((await post(outra)).statusCode, 403);
  assert.equal(gravados.has(key), false);
  assert.equal((await post(a)).statusCode, 200);
  assert.equal((await post(outra)).statusCode, 403);
  assert.equal((await del({ endpoint: a.subscription.endpoint })).statusCode, 400);
  assert.equal((await del(outra)).statusCode, 403);
  assert.equal((await del(a)).statusCode, 200);
  assert.equal((await del(a)).statusCode, 200); // idempotente
  assert.equal((await del(outra)).statusCode, 403);
  const inativo = gravados.get(key);
  assert.equal(inativo.disabled, true);
  assert.equal(inativo.subscription, undefined);
  assert.equal(inativo.loc, undefined);
  assert.equal(inativo.prova.length, 64);
  // Simula um legado residual de uma versão anterior e garante que não ressuscita.
  gravados.set(legacy, a);
  const r = await enviarParaTodos({ title: "somente mock", body: "b" });
  assert.equal(r.enviados, 0);
  assert.equal(r.total, 0);
  assert.deepEqual(gravados.get(legacy), { migratedTo: key });
});

test("gravação simultânea do mesmo endpoint não troca o titular", async () => {
  gravados.clear();
  const a = inscricao("https://fcm.googleapis.com/race"), b = inscricao(a.subscription.endpoint);
  const resultados = await Promise.all([post(a), post(b)]);
  assert.deepEqual(resultados.map(r => r.statusCode).sort(), [200, 403]);
  const salvo = gravados.get(keyFor(a.subscription.endpoint));
  const titular = resultados[0].statusCode === 200 ? a : b;
  assert.equal(salvo.subscription.keys.auth, titular.subscription.keys.auth);
});

test("cron migra legado uma única vez, ignora duplicata e preserva atualização concorrente", async () => {
  gravados.clear(); enviados.length = 0;
  const a = inscricao("https://fcm.googleapis.com/migrar");
  const key = keyFor(a.subscription.endpoint), legacy = legacyKeyFor(a.subscription.endpoint);
  gravados.set(legacy, a);
  assert.equal((await enviarParaTodos({ title: "somente mock", body: "b" })).enviados, 1);
  assert.deepEqual(gravados.get(legacy), { migratedTo: key });
  gravados.set(legacy, a);
  enviados.length = 0;
  assert.equal((await enviarParaTodos({ title: "somente mock", body: "b" })).enviados, 1);
  assert.equal(enviados.length, 1);
  const anterior = await loja.getWithMetadata(key);
  assert.equal((await post({ ...a, loc: { lat: 1, lon: 2, name: "Novo local" } })).statusCode, 200);
  assert.equal(await expirar(loja, key, anterior, a.subscription), false);
  assert.equal(gravados.get(key).loc.name, "Novo local");
});

test("DELETE desconhecido não pode reservar endpoint de outra pessoa", async () => {
  gravados.clear();
  assert.equal((await del(inscricao("https://fcm.googleapis.com/desconhecido"))).statusCode, 200);
  assert.equal(gravados.size, 0);
});

test("push-test rejeita GET, segredo em URL, Bearer incorreto e mensagens inválidas sem envio real", async () => {
  let chamadas = [];
  const handler = criarTeste({ token: () => "token-ficticio-longo-32-caracteres-mais", enviar: async (m) => { chamadas.push(m); return { enviados: 1 }; } });
  const headers = { authorization: "Bearer token-ficticio-longo-32-caracteres-mais" };
  const request = (attrs) => handler({ httpMethod: "POST", headers, body: "{}", ...attrs });
  assert.equal((await request({ httpMethod: "GET", queryStringParameters: { token: "token-ficticio-longo-32-caracteres-mais" } })).statusCode, 405);
  assert.equal((await request({ queryStringParameters: { token: "token-ficticio-longo-32-caracteres-mais" } })).statusCode, 400);
  assert.equal((await request({ headers: { Authorization: "Bearer errado" } })).statusCode, 401);
  assert.equal((await request({ headers: {} })).statusCode, 401);
  assert.equal((await request({ body: "null" })).statusCode, 400);
  assert.equal((await request({ body: JSON.stringify({ msg: "x".repeat(161) }) })).statusCode, 400);
  assert.deepEqual(chamadas, []);
  const resposta = await request({ body: JSON.stringify({ msg: "Teste fictício" }) });
  assert.equal(resposta.statusCode, 200);
  assert.equal(resposta.headers["Cache-Control"], "no-store");
  assert.equal(chamadas[0].body, "Teste fictício");
});
