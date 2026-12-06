# Tempo Bom ⛅

Previsão do tempo **gratuita e sem anúncios** — PWA instalável (celular e PC), com recursos de nível "premium" liberados de graça.

🔗 **No ar:** https://tempobom.netlify.app · 🪞 Espelho: https://jottacostta.github.io/tempobom/

## Recursos

- **Clima atual** com sensação térmica, umidade, chance de chuva, vento e UV
- **Por hora** (24 h) agrupada por período (madrugada/manhã/tarde/noite)
- **14 dias** com barra de amplitude térmica
- **MinuteCast** — chuva nos próximos minutos/horas
- **O que vestir** e **Mais detalhes** (ponto de orvalho, pressão, visibilidade, rajadas, direção do vento, nebulosidade)
- **UV & Sol** — índice UV por hora/dias, nascer/pôr do sol, duração do dia e **fase da lua**
- **Qualidade do ar** (AQI, PM2.5, PM10)
- **Radar de chuva animado**
- **Alertas de tempo severo do INMET**, filtrados pela localização, com resumo persistente
- **Boas condições para** praia, corrida, ciclismo, pesca, caminhada e observação de estrelas
- **Brasil agora** — ranking das cidades mais quentes e mais frias
- **Dica do dia** e **notícias do tempo**
- **Notificações push** (opt-in): resumo diário e alertas, mesmo com o app fechado
- Busca de cidades (base BR com IBGE + global) e **geolocalização**
- **Locais favoritos** e **compartilhar** card do clima
- **Navegação por áreas**: menu inferior no celular e barra lateral no desktop
- Tema claro/escuro que segue o sistema · instalável e **offline** (PWA)

## Tecnologia

HTML, CSS e JavaScript puro (sem framework). Funções serverless no Netlify para o que precisa de proxy/CORS ou agendamento.

- Previsão, qualidade do ar e UV: [Open-Meteo](https://open-meteo.com) (sem chave)
- Radar: [RainViewer](https://www.rainviewer.com) · Mapa: [Leaflet](https://leafletjs.com) + [OpenStreetMap](https://www.openstreetmap.org)
- Alertas: [INMET](https://portal.inmet.gov.br) via Netlify Function (ponto-em-polígono), com **fallback** pela [API do RadarMeteorológico](https://radarmeteorologico.com.br/api-publica)
- Ranking de temperaturas e base de municípios (IBGE): [RadarMeteorológico](https://radarmeteorologico.com.br)
- Notícias: Google News RSS (via Netlify Function)
- Notificações: Web Push (VAPID) + função agendada (Netlify Scheduled Functions) + Netlify Blobs

### Funções serverless (`netlify/functions/`)

| Função | Papel |
|---|---|
| `alertas.js` | Proxy dos avisos do INMET com CORS, filtrando por localização |
| `noticias.js` | Notícias meteorológicas (Google News RSS) |
| `subscribe.js` | Guarda/remove inscrições de push (Netlify Blobs) |
| `push-cron.js` | Envio agendado do resumo diário + alertas (cron em `netlify.toml`) |
| `push-test.js` | Disparo manual de teste (protegido por token) |
| `lib/push.js` | Lógica compartilhada de montagem/envio das notificações |

Variáveis de ambiente usadas pelas notificações (configuradas só no Netlify, nunca versionadas): `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`, `PUSH_TEST_TOKEN`, `BLOBS_SITE_ID`, `BLOBS_TOKEN`.

## Rodar localmente

```bash
python -m http.server 8765
# abra http://localhost:8765
```

As funções serverless e as notificações push só funcionam no ambiente Netlify (ou via `netlify dev`).

## Deploy

```bash
git push                       # GitHub (espelho no GitHub Pages)
netlify deploy --prod --dir .  # Netlify (host principal)
```

---
© JCSolutions
