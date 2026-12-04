// Netlify Function: notícias sobre o tempo (Google Notícias RSS) com CORS e JSON limpo.
// Chamada: /.netlify/functions/noticias

const QUERY = '"previsão do tempo" OR meteorologia OR tempestade OR "onda de calor" OR "frente fria"';
const RSS_URL = `https://news.google.com/rss/search?q=${encodeURIComponent(QUERY)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

function decode(s) {
  if (!s) return "";
  return s
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function pick(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? decode(m[1]) : "";
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  try {
    const res = await fetch(RSS_URL, { headers: { "User-Agent": "TempoBom/1.0" } });
    if (!res.ok) throw new Error("RSS " + res.status);
    const xml = await res.text();
    const items = (xml.match(/<item>[\s\S]*?<\/item>/g) || []).slice(0, 8).map((b) => {
      let title = pick(b, "title");
      let source = pick(b, "source");
      // Google formata "Manchete - Fonte"; separa a fonte do título quando possível
      if (!source && title.includes(" - ")) {
        const i = title.lastIndexOf(" - ");
        source = title.slice(i + 3);
        title = title.slice(0, i);
      } else if (source && title.endsWith(" - " + source)) {
        title = title.slice(0, title.length - source.length - 3);
      }
      return { title, link: pick(b, "link"), source, pubDate: pick(b, "pubDate") };
    }).filter((x) => x.title && x.link);

    return {
      statusCode: 200,
      headers: { ...CORS, "Cache-Control": "public, max-age=1800" },
      body: JSON.stringify({ total: items.length, noticias: items }),
    };
  } catch (e) {
    return { statusCode: 502, headers: CORS, body: JSON.stringify({ erro: "Falha ao buscar notícias", detalhe: String(e) }) };
  }
};
