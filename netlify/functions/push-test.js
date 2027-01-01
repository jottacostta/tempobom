// Disparo manual de teste: POST com Authorization: Bearer <segredo>.
// Nunca receber o segredo na URL; logs e históricos podem registrar a consulta.
const { createHash, timingSafeEqual } = require("node:crypto");
const { enviarParaTodos } = require("./lib/push");
const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const resposta = (statusCode, body, extra = {}) => ({ statusCode, headers: { ...headers, ...extra }, body: JSON.stringify(body) });
function seguro(a, b) {
  if (!a || typeof b !== "string" || b.length < 32 || a.length > 4096) return false;
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}
function createHandler({ enviar = enviarParaTodos, token = () => process.env.PUSH_TEST_TOKEN } = {}) {
  return async (event) => {
    if (event.httpMethod !== "POST") return resposta(405, { erro: "use POST" }, { Allow: "POST" });
    if (event.queryStringParameters && Object.keys(event.queryStringParameters).length)
      return resposta(400, { erro: "não envie credenciais nem mensagens pela URL" });
    const authorization = Object.entries(event.headers || {}).find(([nome]) => nome.toLowerCase() === "authorization")?.[1];
    const bearer = typeof authorization === "string" ? authorization.match(/^Bearer ([^\s]+)$/i)?.[1] : null;
    if (!seguro(bearer, token())) return resposta(401, { erro: "não autorizado" });
    if (event.isBase64Encoded || Buffer.byteLength(event.body || "", "utf8") > 1024)
      return resposta(413, { erro: "corpo grande demais ou formato inválido" });
    let body;
    try { body = JSON.parse(event.body || "{}"); } catch { return resposta(400, { erro: "JSON inválido" }); }
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        (body.msg !== undefined && (typeof body.msg !== "string" || body.msg.length > 160)))
      return resposta(400, { erro: "mensagem inválida" });
    try {
      const fixa = body.msg
        ? { title: "🔔 Tempo Bom", body: body.msg, tag: "tb-teste" }
        : { title: "🔔 Teste do Tempo Bom", body: "As notificações estão funcionando! 🎉", tag: "tb-teste" };
      return resposta(200, await enviar(fixa));
    } catch {
      return resposta(500, { erro: "falha ao enviar teste" });
    }
  };
}
exports.createHandler = createHandler;
exports.handler = createHandler();
