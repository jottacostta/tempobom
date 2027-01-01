// Função AGENDADA: envia o resumo diário / alertas para todos os inscritos.
// Agendada via netlify.toml (cron). Horário em UTC: 10:00 UTC = 07:00 BRT.
const { enviarParaTodos } = require("./lib/push");

exports.handler = async () => {
  try {
    const r = await enviarParaTodos(null); // mensagem por local de cada inscrito
    console.log("push-cron:", JSON.stringify(r));
    return { statusCode: 200, body: JSON.stringify(r) };
  } catch (e) {
    console.error("push-cron: falha no envio");
    return { statusCode: 500, body: JSON.stringify({ erro: "falha no envio" }) };
  }
};
