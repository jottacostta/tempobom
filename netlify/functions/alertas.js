// Netlify Function: proxy dos avisos do INMET com CORS, filtrando pela localização.
// Chamada: /.netlify/functions/alertas?lat=-3.72&lon=-38.54

const INMET_URL = "https://apiprevmet3.inmet.gov.br/avisos/ativos";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

// Ponto dentro de um anel (ray casting). ring = [[lon,lat], ...]
function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = (yi > lat) !== (yj > lat) &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Suporta Polygon e MultiPolygon do GeoJSON. `geom` pode vir como string JSON.
function pointInGeometry(lon, lat, geom) {
  if (typeof geom === "string") {
    try { geom = JSON.parse(geom); } catch { return false; }
  }
  if (!geom || !geom.coordinates) return false;
  try {
    if (geom.type === "Polygon") {
      return pointInRing(lon, lat, geom.coordinates[0]);
    }
    if (geom.type === "MultiPolygon") {
      return geom.coordinates.some((poly) => pointInRing(lon, lat, poly[0]));
    }
  } catch { /* ignora polígono malformado */ }
  return false;
}

// Peso da severidade do INMET: Grande Perigo > Perigo > Perigo Potencial.
function gravidade(severidade) {
  const s = String(severidade || "").toLowerCase();
  if (s.includes("grande")) return 3;
  if (s.includes("potencial")) return 1;
  return s.includes("perigo") ? 2 : 0;
}

function normalizar(aviso) {
  return {
    descricao: aviso.descricao || "Aviso meteorológico",
    severidade: aviso.severidade || "",
    cor: aviso.aviso_cor || "#f59e0b",
    inicio: aviso.inicio || aviso.data_inicio || null,
    fim: aviso.fim || aviso.data_fim || null,
    riscos: Array.isArray(aviso.riscos) ? aviso.riscos : (aviso.riscos ? [aviso.riscos] : []),
    instrucoes: Array.isArray(aviso.instrucoes) ? aviso.instrucoes : (aviso.instrucoes ? [aviso.instrucoes] : []),
  };
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };

  const q = event.queryStringParameters || {};
  const lat = parseFloat(q.lat);
  const lon = parseFloat(q.lon);
  if (Number.isNaN(lat) || Number.isNaN(lon)) {
    return { statusCode: 400, headers: CORS, body: JSON.stringify({ erro: "Informe lat e lon." }) };
  }

  try {
    const res = await fetch(INMET_URL, { headers: { "User-Agent": "TempoBom/1.0" } });
    if (!res.ok) throw new Error("INMET " + res.status);
    const data = await res.json();

    const todos = [].concat(data.hoje || [], data.futuro || []);
    const relevantes = todos
      .filter((a) => pointInGeometry(lon, lat, a.poligono))
      .map(normalizar);

    // Junta avisos repetidos (mesmo tipo/severidade/risco em dias diferentes) num só,
    // somando o período — evita 3 cards idênticos para 05, 06 e 07/12.
    const grupos = {};
    for (const a of relevantes) {
      const key = `${a.descricao}|${a.severidade}|${(a.riscos[0] || "").slice(0, 80)}`;
      if (!grupos[key]) { grupos[key] = { ...a }; }
      else {
        const g = grupos[key];
        if (a.inicio && (!g.inicio || a.inicio < g.inicio)) g.inicio = a.inicio;
        if (a.fim && (!g.fim || a.fim > g.fim)) g.fim = a.fim;
      }
    }
    // Mais grave primeiro: o resumo do app e o push usam só o primeiro aviso.
    const avisos = Object.values(grupos).sort((a, b) => gravidade(b.severidade) - gravidade(a.severidade));

    return {
      statusCode: 200,
      headers: { ...CORS, "Cache-Control": "public, max-age=600" },
      body: JSON.stringify({ total: avisos.length, avisos }),
    };
  } catch (e) {
    return { statusCode: 502, headers: CORS, body: JSON.stringify({ erro: "Falha ao consultar o INMET", detalhe: String(e) }) };
  }
};
