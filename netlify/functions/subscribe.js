// Netlify Function: guarda/atualiza/remove a inscrição de push do usuário.
// Armazena em Netlify Blobs (grátis). Uma inscrição por endpoint do navegador.
// POST  {subscription, loc:{lat,lon,name}}  -> cria/atualiza
// DELETE {endpoint}                          -> remove
const { storePush } = require("./lib/push");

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

  let body = {};
  try { body = JSON.parse(event.body || "{}"); } catch { /* vazio */ }
  const store = storePush();

  try {
    if (event.httpMethod === "DELETE") {
      const endpoint = body.endpoint || (body.subscription && body.subscription.endpoint);
      if (!endpoint) return { statusCode: 400, headers: CORS, body: JSON.stringify({ erro: "endpoint ausente" }) };
      await store.delete(keyFor(endpoint));
      return { statusCode: 200, headers: CORS, body: JSON.stringify({ ok: true }) };
    }

    if (event.httpMethod === "POST") {
      const sub = body.subscription;
      const loc = body.loc || null;
      if (!sub || !sub.endpoint) {
        return { statusCode: 400, headers: CORS, body: JSON.stringify({ erro: "subscription ausente" }) };
      }
      const registro = { subscription: sub, loc, atualizado: new Date().toISOString() };
      await store.setJSON(keyFor(sub.endpoint), registro);
      return { statusCode: 200, headers: CORS, body: JSON.stringify({ ok: true }) };
    }

    return { statusCode: 405, headers: CORS, body: JSON.stringify({ erro: "método não suportado" }) };
  } catch (e) {
    return { statusCode: 500, headers: CORS, body: JSON.stringify({ erro: "falha ao salvar inscrição", detalhe: String(e) }) };
  }
};
