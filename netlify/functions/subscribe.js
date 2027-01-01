// Netlify Function: guarda/atualiza/remove a inscrição de push do usuário.
// POST {subscription, loc:{lat,lon,name}}; DELETE {subscription} (prova pelas chaves).
const { storePush } = require("./lib/push");
const { limparInscricao, limparLocal } = require("./lib/validar");
const { gravar } = require("./lib/assinaturas");

const TAMANHO_MAX = 8192;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
const resposta = (statusCode, body) => ({ statusCode, headers: CORS, body: JSON.stringify(body) });

function createHandler({ abrirStore = storePush } = {}) {
  return async function handler(event) {
    if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
    if (!["POST", "DELETE"].includes(event.httpMethod)) return resposta(405, { erro: "método não suportado" });
    if (event.isBase64Encoded || Buffer.byteLength(event.body || "", "utf8") > TAMANHO_MAX)
      return resposta(413, { erro: "dados grandes demais ou formato inválido" });
    let body;
    try { body = JSON.parse(event.body || "{}"); } catch { return resposta(400, { erro: "JSON inválido" }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return resposta(400, { erro: "corpo inválido" });
    const sub = limparInscricao(body.subscription);
    // Endpoint sozinho deixa de autorizar DELETE; o app novo captura as chaves antes de cancelar.
    if (!sub) return resposta(400, { erro: "subscription inválida ou prova ausente" });
    const remover = event.httpMethod === "DELETE";
    const loc = !remover && body.loc != null ? limparLocal(body.loc) : null;
    if (!remover && body.loc != null && !loc) return resposta(400, { erro: "loc inválido" });
    try {
      const status = await gravar(abrirStore(), sub, loc, remover);
      if (status === 403) return resposta(403, { erro: "inscrição não autorizada" });
      if (status === 409) return resposta(409, { erro: "inscrição atualizada simultaneamente; tente novamente" });
      return resposta(200, { ok: true });
    } catch {
      // Não devolver detalhes de Blob, subscription, local ou credenciais.
      return resposta(500, { erro: "falha ao salvar inscrição" });
    }
  };
}
exports.createHandler = createHandler;
exports.handler = createHandler();
