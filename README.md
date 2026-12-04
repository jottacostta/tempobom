# Tempo Bom ⛅

Previsão do tempo **gratuita e sem anúncios** — PWA (instalável no celular e PC).

## Recursos
- Clima atual, próximas 24 horas e previsão de 7 dias
- Busca de cidades com autocomplete + geolocalização
- **Qualidade do ar** (AQI, PM2.5, PM10)
- **Radar de chuva animado**
- **Alertas de tempo severo do INMET** (filtrados pela localização)
- Tema claro/escuro que segue o sistema
- Instalável na tela inicial e funciona offline (PWA)

## Tecnologia
HTML, CSS e JavaScript puro — sem backend para o app; alertas via Netlify Function.

- Previsão e qualidade do ar: [Open-Meteo](https://open-meteo.com)
- Radar: [RainViewer](https://www.rainviewer.com)
- Mapa: [Leaflet](https://leafletjs.com) + [OpenStreetMap](https://www.openstreetmap.org)
- Alertas: [INMET](https://portal.inmet.gov.br) (via Netlify Function)

## Hospedagem
- Netlify (principal): https://tempobom.netlify.app
- GitHub Pages: https://jottacostta.github.io/tempobom/

## Rodar localmente
```bash
python -m http.server 8765
# abra http://localhost:8765
```

---
© JCSolutions
