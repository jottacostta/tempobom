// Confere os dados recebidos ao ativar as notificações.
// Só aceita endereços dos serviços de push dos navegadores: sem isso, qualquer
// pessoa poderia fazer o servidor enviar mensagens para endereços à escolha dela.
const HOSTS_PUSH = ["fcm.googleapis.com", "jmt17.google.com"];                                  // Chrome, Edge, Samsung…
const SUFIXOS_PUSH = [".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com"]; // Firefox, Safari, Windows

function endpointValido(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 2048) return false;
  let u;
  try { u = new URL(endpoint); } catch { return false; }
  if (u.protocol !== "https:" || u.port || u.username || u.password) return false;
  return HOSTS_PUSH.includes(u.hostname) || SUFIXOS_PUSH.some((s) => u.hostname.endsWith(s));
}

function bytesBase64(s) { return typeof s === "string" ? Buffer.from(s, "base64").length : 0; }

// Devolve a inscrição só com os campos usados, ou null se for inválida.
function limparInscricao(sub) {
  if (!sub || !endpointValido(sub.endpoint)) return null;
  const { p256dh, auth } = sub.keys || {};
  if (bytesBase64(p256dh) !== 65 || bytesBase64(auth) !== 16) return null; // tamanhos fixos do padrão Web Push
  return { endpoint: sub.endpoint, keys: { p256dh, auth } };
}

// Devolve o local só com os campos usados, ou null se for inválido.
function limparLocal(loc) {
  const { lat, lon, name } = loc;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon, name: String(name || "").slice(0, 100) };
}

module.exports = { endpointValido, limparInscricao, limparLocal };
