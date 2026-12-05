// Disparo manual de teste (protegido por token) para validar o push.
// GET /.netlify/functions/push-test?token=SEGREDO[&msg=texto]
const { enviarParaTodos } = require("./lib/push");

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  const esperado = process.env.PUSH_TEST_TOKEN;
  if (!esperado || q.token !== esperado) {
    return { statusCode: 401, body: JSON.stringify({ erro: "não autorizado" }) };
  }
  try {
    const fixa = q.msg
      ? { title: "🔔 Tempo Bom", body: q.msg, tag: "tb-teste" }
      : { title: "🔔 Teste do Tempo Bom", body: "As notificações estão funcionando! 🎉", tag: "tb-teste" };
    const r = await enviarParaTodos(fixa);
    return { statusCode: 200, body: JSON.stringify(r) };
  } catch (e) {
    return { statusCode: 500, body: String(e) };
  }
};
