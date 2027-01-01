// Migração preguiçosa e não destrutiva das inscrições de push.
// A chave canônica usa o endpoint completo; cada atualização exige posse das chaves
// da inscrição já registrada. Gravações condicionais impedem substituições concorrentes.
const { createHash, timingSafeEqual } = require("node:crypto");
const { limparInscricao } = require("./validar");

function keyFor(endpoint) {
  return "v2-" + createHash("sha256").update(endpoint, "utf8").digest("hex");
}
function legacyKeyFor(endpoint) {
  return Buffer.from(endpoint).toString("base64").replace(/[^a-zA-Z0-9]/g, "").slice(0, 120);
}
function prova(sub) {
  return createHash("sha256").update(Buffer.from(sub.keys.auth, "base64url"))
    .update(Buffer.from(sub.keys.p256dh, "base64url")).digest("hex");
}
function endpointDo(registro) {
  return registro?.subscription?.endpoint ?? registro?.endpoint;
}
function possui(registro, sub) {
  if (!registro || endpointDo(registro) !== sub.endpoint) return false;
  const stored = registro.disabled ? registro.prova : limparInscricao(registro.subscription);
  const hash = registro.disabled ? stored : (stored && prova(stored));
  if (typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) return false;
  return timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(prova(sub), "hex"));
}

async function ler(store, key) {
  return store.getWithMetadata(key, { type: "json", consistency: "strong" });
}
async function lerLegado(store, endpoint) {
  const key = legacyKeyFor(endpoint);
  const entry = await ler(store, key);
  // Uma colisão antiga pode apontar para outra pessoa: não tocar nessa inscrição.
  return entry && endpointDo(entry.data) === endpoint ? { key, entry } : null;
}
async function marcarLegado(store, endpoint, canonica) {
  const legado = await lerLegado(store, endpoint);
  if (!legado) return;
  // Condição pelo ETag: o marcador não pode apagar uma inscrição diferente
  // que tenha surgido sob a chave antiga durante a migração.
  await store.setJSON(legado.key, { migratedTo: canonica }, { onlyIfMatch: legado.entry.etag });
}
function registroInativo(sub) {
  return { endpoint: sub.endpoint, prova: prova(sub), disabled: true, atualizado: new Date().toISOString() };
}
async function gravar(store, sub, loc, remover = false) {
  const key = keyFor(sub.endpoint);
  for (let i = 0; i < 3; i++) {
    const canonica = await ler(store, key);
    if (canonica && endpointDo(canonica.data) !== sub.endpoint) return 409;
    const legado = canonica ? null : await lerLegado(store, sub.endpoint);
    const anterior = canonica?.data ?? legado?.entry.data;
    if (anterior && !possui(anterior, sub)) return 403;
    // DELETE de inscrição que nunca existiu não reserva a chave de outra pessoa.
    if (remover && !anterior) return 200;
    const registro = remover ? registroInativo(sub) : { subscription: sub, loc, atualizado: new Date().toISOString() };
    const opcoes = canonica ? { onlyIfMatch: canonica.etag } : { onlyIfNew: true };
    const resultado = await store.setJSON(key, registro, opcoes);
    if (!resultado.modified) continue;
    // Registro canônico já persistido; CAS do legado evita duplicação/ressurreição
    // e remove os dados da entrada antiga. Se indisponível, próximo cron tenta.
    try { await marcarLegado(store, sub.endpoint, key); } catch { /* recuperação pelo cron */ }
    return 200;
  }
  return 409;
}

// Converte entradas antigas durante o cron. A versão canônica tem precedência,
// inclusive quando está desativada. Não envia duas vezes após uma migração.
async function obterParaEnvio(store, keyAntiga) {
  const entry = await ler(store, keyAntiga);
  if (!entry || entry.data?.disabled || !entry.data?.subscription) return null;
  const sub = limparInscricao(entry.data.subscription);
  if (!sub) return null;
  const key = keyFor(sub.endpoint);
  if (keyAntiga === key) return { key, entry, sub };
  if (keyAntiga !== legacyKeyFor(sub.endpoint)) return null;
  const existente = await ler(store, key);
  if (existente) {
    try { await marcarLegado(store, sub.endpoint, key); } catch { /* tenta depois */ }
    return null;
  }
  const resultado = await store.setJSON(key, { ...entry.data, subscription: sub }, { onlyIfNew: true });
  if (!resultado.modified) return null;
  try { await marcarLegado(store, sub.endpoint, key); } catch { /* tenta depois */ }
  const migrada = await ler(store, key);
  if (!migrada || migrada.data?.disabled || !possui(migrada.data, sub)) return null;
  return { key, entry: migrada, sub };
}
async function expirar(store, key, entry, sub) {
  // Se a inscrição foi atualizada enquanto enviávamos, não desative por um erro antigo.
  const resultado = await store.setJSON(key, registroInativo(sub), { onlyIfMatch: entry.etag });
  return resultado.modified;
}
module.exports = { keyFor, legacyKeyFor, possui, gravar, obterParaEnvio, expirar };
