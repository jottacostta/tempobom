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
| `push-test.js` | Disparo manual de teste (POST com Authorization Bearer; nunca token na URL) |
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

## Segurança e migração das notificações (Corregedoria)

- O armazenamento usa chave versionada SHA-256 do endpoint completo. Inscrições antigas são migradas no próximo envio ou sincronização do navegador; grava-se a entrada canônica primeiro e substitui-se o legado por marcador somente com ETag correspondente. Não se tenta adivinhar registros já perdidos por colisão antiga: o navegador os recria ao sincronizar.
- Atualização e cancelamento da inscrição registrada exigem as próprias chaves Web Push (prova de posse), comparadas sem vazamento por tempo e sem retornar os valores. O descarte cria um marcador inativo sem localização/inscrição; o legado residual não ressuscita. A aplicação antiga ainda consegue cancelar localmente; reabra o PWA atualizado para cancelar também no servidor.
- A biblioteca Blobs usa versão 10.0.0 e gravações condicionais, necessárias para evitar sobrescrita concorrente. O namespace do store permanece `push-subs`. Os testes usam mocks, sem ler ou gravar o store real.
- O teste manual aceita apenas POST com `Authorization: Bearer` e JSON opcional `{"msg":"texto"}` (máximo 160 caracteres). Rotacione o token (aleatório, mínimo de 32 caracteres) em produção antes da publicação, pois a versão anterior utilizava query string que pode ter sido registrada em históricos/logs. Não teste na produção sem autorização: o endpoint envia a todos os inscritos.
- Não acione notificações nem migração em uma Deploy Preview com credenciais do store de produção; o Netlify Blobs site-wide é compartilhado. Homologue com store e credenciais isolados.
- Rollback: não reverta apenas as funções para a versão antiga após a migração; isso reintroduziria a colisão e a ausência de autorização. Preserve a leitura de chaves canônicas/marcadores e a autenticação. Se precisar de rollback operacional, pause envios e valide o estado do store em ambiente isolado antes de restaurar serviço.
- Leaflet 1.9.4 usa o CDN e os hashes SRI publicados pela [Leaflet](https://leafletjs.com/download.html). O radar mantém o horário local da cidade no painel e a comparação de instantes UTC para alinhar as imagens RainViewer.
- CI: `npm ci`, `npx playwright install chromium` e `npm test`; nenhuma credencial ou notificação real é necessária.
