// Netlify Function: guarda/atualiza/remove a inscrição de push do usuário.
// Armazena em Netlify Blobs (grátis). Uma inscrição por endpoint do navegador.
// POST  {subscription, loc:{lat,lon,name}}  -> cria/atualiza
// DELETE {endpoint}                          -> remove
const { storePush } = require("./lib/push");
const { limparInscricao, limparLocal } = require("./lib/validar");

const TAMANHO_MAX = 8192; // uma inscrição real tem menos de 2 KB

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
};

// chave estável a partir do endpoint (sem caracteres problemáticos p/ o Blobs)
function keyFor(endpoint) {
  return Buffer.from(String(endpoint)).toString("base64").replace(/[^a-zA-Z0-9]/g, "").slice(0, 120);
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };

  if ((event.body || "").length > TAMANHO_MAX) {
    return { statusCode: 413, headers: CORS, body: JSON.stringify({ erro: "dados grandes demais" }) };
  }
  let body = {};
  try { body = JSON.parse(event.body || "{}") || {}; } catch { /* vazio */ }
  const store = storePush();

  try {
    if (event.httpMethod === "DELETE") {
      const endpoint = body.endpoint || (body.subscription && body.subscription.endpoint);
      if (!endpoint) return { statusCode: 400, headers: CORS, body: JSON.stringify({ erro: "endpoint ausente" }) };
      await store.delete(keyFor(endpoint));
      return { statusCode: 200, headers: CORS, body: JSON.stringify({ ok: true }) };
    }

    if (event.httpMethod === "POST") {
      const sub = limparInscricao(body.subscription);
      if (!sub) return { statusCode: 400, headers: CORS, body: JSON.stringify({ erro: "subscription inválida" }) };
      const loc = body.loc ? limparLocal(body.loc) : null;
      if (body.loc && !loc) return { statusCode: 400, headers: CORS, body: JSON.stringify({ erro: "loc inválido" }) };
      const registro = { subscription: sub, loc, atualizado: new Date().toISOString() };
      await store.setJSON(keyFor(sub.endpoint), registro);
      return { statusCode: 200, headers: CORS, body: JSON.stringify({ ok: true }) };
    }

    return { statusCode: 405, headers: CORS, body: JSON.stringify({ erro: "método não suportado" }) };
  } catch (e) {
    return { statusCode: 500, headers: CORS, body: JSON.stringify({ erro: "falha ao salvar inscrição", detalhe: String(e) }) };
  }
};
