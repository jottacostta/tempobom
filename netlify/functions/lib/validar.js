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

function normalizarChave(s, tamanho) {
  if (typeof s !== "string" || s.length > 100 || !/^[A-Za-z0-9_+/\-]+={0,2}$/.test(s)) return null;
  const valor = Buffer.from(s, "base64url");
  const normal = valor.toString("base64url");
  if (valor.length !== tamanho || normal !== s.replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_")) return null;
  return normal;
}

// Devolve a inscrição só com os campos usados, ou null se for inválida.
function limparInscricao(sub) {
  if (!sub || !endpointValido(sub.endpoint)) return null;
  const p256dh = normalizarChave(sub.keys?.p256dh, 65);
  const auth = normalizarChave(sub.keys?.auth, 16);
  if (!p256dh || !auth) return null; // tamanhos fixos do padrão Web Push
  return { endpoint: sub.endpoint, keys: { p256dh, auth } };
}

// Devolve o local só com os campos usados, ou null se for inválido.
function limparLocal(loc) {
  if (!loc || typeof loc !== "object" || Array.isArray(loc)) return null;
  const { lat, lon, name } = loc;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon, name: String(name || "").slice(0, 100) };
}

module.exports = { endpointValido, limparInscricao, limparLocal };
