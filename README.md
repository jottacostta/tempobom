# ClimaLivre ⛅

Previsão do tempo **gratuita e sem anúncios** — PWA (instalável no celular e PC).

## Recursos
- Clima atual, próximas 24 horas e previsão de 7 dias
- Busca de cidades com autocomplete + geolocalização
- **Qualidade do ar** (AQI, PM2.5, PM10)
- **Radar de chuva animado**
- Tema claro/escuro que segue o sistema
- Funciona offline (PWA) e instalável na tela inicial

## Tecnologia
HTML, CSS e JavaScript puro — sem backend, sem chave de API.

- Previsão e qualidade do ar: [Open-Meteo](https://open-meteo.com)
- Radar: [RainViewer](https://www.rainviewer.com)
- Mapa: [Leaflet](https://leafletjs.com) + [OpenStreetMap](https://www.openstreetmap.org)

## Rodar localmente
```bash
python -m http.server 8765
# abra http://localhost:8765
```

---
© JCSolutions
