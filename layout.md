# Tempo Bom — especificação do novo UX mobile

**Status:** especificação visual e funcional para orientar a implementação

**Escopo:** reorganização da experiência mobile em áreas acessadas por uma navegação fixa e horizontalmente rolável.

**Referência:** conceito visual aprovado na conversa: tela inicial clara, alerta resumido em destaque, previsão atual compacta e menu inferior persistente inspirado no padrão de navegação enviado pelo usuário.

## 1. Objetivo

A interface atual reúne quase todos os recursos em uma única página vertical. Isso obriga o usuário a percorrer muitos cartões para chegar ao radar, ao índice UV, às notícias ou a outros dados. O novo UX deve dividir o conteúdo em áreas claras, mantendo a navegação sempre disponível.

O usuário deve conseguir:

- Ver rapidamente a condição atual e os avisos importantes.
- Abrir a previsão por hora, a previsão de 14 dias e o radar com um toque.
- Acessar os recursos secundários sem percorrer uma página longa.
- Deslizar o menu inferior na horizontal para encontrar outras áreas.
- Continuar usando busca, geolocalização, locais salvos, tema, instalação e notificações.

O menu elimina a rolagem entre áreas independentes. Cada área ainda pode ter rolagem vertical própria quando seu conteúdo exigir isso, como a previsão de 14 dias ou a lista de notícias.

## 2. Princípios de experiência

1. **Uma finalidade por área:** previsão horária, radar, alertas e notícias não devem ficar empilhados na mesma tela.
2. **Início enxuto:** a tela inicial mostra o essencial e funciona como resumo, não como catálogo completo de cartões.
3. **Alerta encontrável:** um alerta ativo deve permanecer acessível e visível como resumo, mesmo quando a pessoa estiver em outra área.
4. **Navegação persistente:** a barra inferior permanece fixa enquanto o conteúdo muda.
5. **Rótulo junto ao ícone:** cada destino mostra ícone e texto; não depender apenas do significado do desenho.
6. **Mesmo padrão em todas as telas:** títulos, margens, cartões, cores, botões e estados seguem componentes compartilhados.
7. **Dados existentes preservados:** a mudança organiza a apresentação; não altera fontes, fórmulas, regras de alerta ou conteúdo meteorológico.

## 3. Arquitetura de informação

### 3.1 Menu inferior

O menu é uma única faixa horizontal, fixa na parte inferior da área do aplicativo e rolável para os lados. Ordem recomendada:

| Ordem | Rótulo | Conteúdo principal |
|---:|---|---|
| 1 | Início | Resumo do clima atual, MinuteCast e atalhos principais |
| 2 | Hoje | O que vestir, detalhes atuais e dica do dia |
| 3 | Por hora | Previsão horária das próximas 24 horas |
| 4 | 14 dias | Previsão diária estendida |
| 5 | Radar | Mapa animado de chuva |
| 6 | UV & Sol | Índice UV, nascer e pôr do sol, duração do dia e fase lunar |
| 7 | Qualidade do ar | AQI, PM2.5 e PM10 |
| 8 | Alertas | Alertas ativos, validade, riscos e instruções |
| 9 | Atividades | Condições estimadas para praia, corrida, ciclismo e outras atividades |
| 10 | Notícias | Notícias meteorológicas |
| 11 | Brasil agora | Ranking de cidades mais quentes e mais frias |

Os primeiros destinos devem estar disponíveis sem precisar adivinhar o gesto. Itens além da largura da tela continuam na mesma faixa e aparecem ao deslizar horizontalmente. O menu não deve quebrar em duas linhas nem virar uma lista vertical.

### 3.2 Indicação de que o menu continua

- Mostrar uma parte do próximo item na borda direita quando houver espaço, como no conceito visual.
- Usar um degradê ou máscara discreta na borda para sugerir conteúdo além da área visível.
- Não usar uma seta como único indicador. O menu também precisa aceitar gesto horizontal e toque/arraste.
- Quando a seleção mudar para um item fora da área visível, rolar o item ativo para dentro da tela.
- Preservar a posição horizontal do menu durante a troca de telas; não retornar à primeira opção a cada toque.

## 4. Especificação das telas

### 4.1 Estrutura global

Todas as áreas usam o mesmo cabeçalho:

1. Marca Tempo Bom à esquerda.
2. Ação de notificações e alternância de tema à direita.
3. Campo de busca da cidade com controle de geolocalização.
4. Resumo de alerta ativo, quando houver.
5. Título da área selecionada e seu conteúdo.
6. Menu inferior horizontal fixo.

O cabeçalho pode reduzir sua altura durante a rolagem vertical do conteúdo, desde que isso não esconda a busca, a localização atual ou um aviso ativo sem uma forma simples de reabri-los. O comportamento padrão recomendado é manter cabeçalho e barra inferiores estáveis, sem animações que prejudiquem a leitura.

### 4.2 Início

O Início é o painel de leitura rápida. Na primeira dobra da tela, priorizar:

1. Busca/localização.
2. Resumo compacto do alerta ativo, caso exista.
3. Cartão de clima atual.
4. MinuteCast das próximas duas horas.

O cartão de clima atual deve conter cidade, indicação de atualização, ícone meteorológico, temperatura em destaque, condição, sensação térmica e quatro métricas: umidade, probabilidade de chuva, vento e UV. No mobile, as métricas devem ter largura suficiente para leitura e toque; não reduzir texto para caber à força.

O resumo de alerta não deve repetir todo o texto do alerta. Exibir ícone, tipo, nível/severidade e um indicador de abertura. O toque leva diretamente à área **Alertas**.

O MinuteCast apresenta a mensagem principal e uma sequência compacta de barras de precipitação. O gráfico não deve ocupar altura excessiva quando não houver chuva.

Atalhos para **Por hora**, **14 dias** e **Radar** podem aparecer abaixo do resumo. Não replicar no Início os cartões completos dessas telas.

### 4.3 Hoje

Agrupa informações de contexto para o dia atual:

- Recomendação de roupa e itens úteis, incluindo guarda-chuva ou protetor solar quando aplicável.
- Detalhes atuais: ponto de orvalho, pressão, visibilidade, rajadas, direção do vento e nebulosidade.
- Dica do dia.

Organizar os detalhes em grade responsiva de cartões pequenos. Em telas estreitas, usar duas colunas; nunca reduzir a tipografia a ponto de prejudicar a leitura.

### 4.4 Por hora

Apresenta a previsão horária das próximas 24 horas. Manter horário, ícone/condição, temperatura e probabilidade de chuva em cada item. A lista pode ser horizontal, vertical ou agrupada por períodos, mas deve deixar explícito qual horário está sendo apresentado e permitir percorrer o dia sem perder o contexto.

Se for horizontal, fornecer rolagem visível/descobrível e não ocultar o controle de rolagem sem outro indício de conteúdo. Se for vertical, agrupar visualmente por período do dia para facilitar a leitura.

### 4.5 14 dias

Exibe os dados diários disponíveis: dia/data, condição, mínima, máxima e probabilidade de precipitação. Manter a barra de faixa térmica usada hoje, com contraste suficiente nos dois temas. Em tela estreita, priorizar alinhamento e leitura dos valores; não permitir que a barra substitua os números.

### 4.6 Radar

O mapa recebe uma tela própria e pode usar quase toda a largura disponível. Incluir:

- Título “Radar de chuva”.
- Mapa amplo, com controle de zoom e localização atual.
- Painel escuro sobreposto na parte inferior do mapa, com cidade, horário do quadro e resumo da precipitação.
- Linha do tempo de até duas horas, com intervalos de 15 minutos, intensidade prevista e controle de pausar/continuar.
- Seleção de um horário pelo controle deslizante ou tocando em um intervalo; o quadro RainViewer mais próximo deve ser exibido no mapa.
- Mensagens distintas para chuva em andamento, chuva prevista, ausência de precipitação e previsão indisponível.
- Legenda simples para intensidade da chuva.
- Créditos cartográficos exigidos pelo provedor.

O resumo e os pontos da linha do tempo usam a previsão `minutely_15` já carregada pelo Open-Meteo; os quadros do mapa continuam vindo do RainViewer. O mapa precisa recalcular seu tamanho após a troca de área, pois a biblioteca Leaflet pode ser montada enquanto o contêiner estava oculto. Ao abrir Radar, chamar `invalidateSize()` depois que a área estiver visível. Não recriar o mapa a cada visita se a instância existente continuar válida.

### 4.7 UV & Sol

Agrupa o gráfico horário do índice UV, o pico e os máximos dos próximos dias, além de nascer do sol, pôr do sol, duração da luz do dia, arco solar e fase da Lua. A área deve distinguir claramente “UV agora/pico” de “UV dos próximos dias”.

### 4.8 Qualidade do ar

Exibe AQI, classificação textual, PM2.5 e PM10, deixando claro que se trata da qualidade do ar estimada para o local e horário retornados pela fonte. Quando não houver dados, mostrar estado indisponível nesta área; não mostrar cartão vazio.

### 4.9 Alertas

Lista alertas filtrados para a localização atual. Cada item contém:

- Tipo do aviso e severidade.
- Período de início e fim, quando disponível.
- Cor/indicador de risco retornado pela fonte.
- Riscos e instruções em linguagem legível.
- Seção de orientações que possa ser aberta e fechada.

O resumo de alerta ativo também aparece no Início e, enquanto o aviso estiver vigente, como uma faixa compacta no cabeçalho das outras áreas. O resumo serve como atalho: a informação completa fica nesta tela. O usuário pode recolher a faixa durante a sessão, mas recolher não deve apagar o aviso nem ocultá-lo permanentemente.

Se não houver alertas, apresentar estado vazio explícito: “Nenhum alerta ativo para esta localização”. Diferenciar ausência de alerta de falha ao consultar a fonte.

### 4.10 Atividades

Apresenta as classificações calculadas para praia e piscina, corrida, ciclismo, pesca, caminhada e observação de estrelas. Cada linha/cartão contém nome, avaliação e indicação visual. Não comunicar a classificação como garantia de segurança; preservar o caráter de estimativa do produto.

### 4.11 Notícias

Lista matérias com título, fonte e tempo relativo de publicação. Os links externos abrem em nova aba/janela com proteção apropriada. Tratar carregamento, lista vazia e falha da função Netlify com estados distintos e sem cartões em branco.

### 4.12 Brasil agora

Exibe os rankings “Mais quentes” e “Mais frias”, com cidade, UF e temperatura. Em telas estreitas, usar uma coluna por vez ou seções empilhadas; não comprimir duas tabelas a ponto de cortar nomes de municípios.

## 5. Padrão visual

### 5.1 Direção visual

- Manter o modo claro como apresentado no conceito: fundo azul muito claro, cartões brancos e texto azul-marinho.
- Usar o azul da marca para ações, seleção ativa, links e foco.
- Usar âmbar para alertas de atenção e vermelho somente quando a severidade exigir.
- Reservar gradientes para pequenos destaques; não usar fundo saturado atrás de textos longos.
- Manter sombras suaves, bordas finas e cantos moderados. Evitar cartões excessivamente arredondados e sombras pesadas.
- Preservar a alternância claro/escuro já existente e definir tokens equivalentes para ambos.

### 5.2 Tokens e medidas iniciais

Os valores abaixo são uma base de implementação; validar em aparelhos reais e ajustar sem quebrar a escala:

| Token | Valor inicial recomendado | Uso |
|---|---|---|
| `--space-1` | 4 px | Ajustes internos pequenos |
| `--space-2` | 8 px | Ícone e texto, distância curta |
| `--space-3` | 12 px | Espaçamento entre controles |
| `--space-4` | 16 px | Padding padrão de cartões |
| `--space-5` | 20 px | Separação entre áreas |
| `--radius-control` | 12 px | Botões e campos |
| `--radius-card` | 18 px | Cartões principais |
| `--nav-height` | 76 px mais safe area | Barra inferior |
| `--content-max` | 720 px | Largura de conteúdo em telas maiores |

Consolidar cores, sombras, raios e espaçamentos em propriedades CSS reutilizáveis. Não duplicar valores de cor em cada componente.

### 5.3 Tipografia e ícones

- Usar a pilha de fontes do sistema já adotada, com pesos consistentes: regular para leitura, médio para rótulos e semibold/bold para hierarquia.
- Garantir contraste mínimo de 4.5:1 em texto normal e 3:1 em texto grande e componentes gráficos essenciais.
- Usar uma família visual consistente de ícones. Preferir SVGs locais/inline ou ícones já disponíveis; não misturar emojis com ícones lineares como se fossem uma mesma família.
- Ícones da navegação devem ter traço, caixa e alinhamento consistentes. Todos os botões mantêm texto visível.

## 6. Comportamento do menu inferior

### 6.1 Estados

- **Inativo:** ícone e rótulo em cor secundária, sem fundo chamativo.
- **Ativo:** fundo azul de destaque ou cápsula azul, ícone/texto com contraste alto e indicador sem depender apenas da cor.
- **Com alerta:** incluir um badge pequeno e acessível no item Alertas quando houver alertas ativos. O badge não deve cobrir o ícone nem piscar.
- **Foco por teclado:** contorno claramente visível.
- **Desabilitado:** evitar desabilitar abas; se um recurso estiver sem dados, manter a área navegável e explicar o estado.

### 6.2 Interação

- Toque em uma opção ativa a respectiva área sem recarregar a aplicação.
- Atualizar o estado ativo e o título da área.
- Não alterar a cidade escolhida ao trocar de área.
- Em telas móveis, permitir gesto horizontal nativo no menu com `overflow-x: auto`, `-webkit-overflow-scrolling: touch` e `overscroll-behavior-x: contain`.
- Opcionalmente aplicar `scroll-snap-type: x proximity`; evitar travar o gesto em cada item.
- Ao selecionar um destino fora da área visível, usar `scrollIntoView({ inline: "nearest", block: "nearest" })` no botão ativo.
- Respeitar `prefers-reduced-motion`; nesse caso, trocar de área sem animação suave.
- A barra precisa continuar fixa quando o conteúdo da área rolar verticalmente.

### 6.3 Safe area e sobreposição

Usar `env(safe-area-inset-bottom)` para afastar a barra dos controles de sistema/notch. Reservar o mesmo espaço no final do conteúdo para que o último cartão não fique atrás do menu. A barra de navegação do sistema Android permanece externa ao app e não deve ser desenhada como parte do menu web.

## 7. Organização técnica sugerida

### 7.1 Estrutura sem duplicar componentes

Organizar os componentes atuais em contêineres de área. Exemplo conceitual:

```html
<main id="content" class="content">
  <section id="view-home" data-view="home">...</section>
  <section id="view-today" data-view="today">...</section>
  <section id="view-hourly" data-view="hourly">...</section>
  <section id="view-daily" data-view="daily">...</section>
  <section id="view-radar" data-view="radar">...</section>
  <!-- Demais áreas -->
</main>
<nav class="bottom-nav" aria-label="Áreas do Tempo Bom">...</nav>
```

Os IDs existentes usados pelo JavaScript devem permanecer únicos. Mover os elementos atuais para seus novos contêineres, em vez de copiar cartões e criar IDs repetidos. Isso preserva os seletores já usados em `app.js` e evita atualizações divergentes.

### 7.2 Mapeamento do conteúdo atual

| Elemento/ID atual | Novo destino |
|---|---|
| `current` | Início |
| `minutecastSec` | Início |
| `alertsSec` | Alertas; resumo compacto global no cabeçalho |
| `wearSec` | Hoje |
| `detailsSec` | Hoje |
| `tipSec` | Hoje ou Início como cartão pequeno; exibir em apenas um lugar |
| `hourlySec` | Por hora |
| `dailySec` | 14 dias |
| `radarSec` | Radar |
| `uvSec` | UV & Sol |
| `sunmoonSec` | UV & Sol |
| `aqiSec` | Qualidade do ar |
| `activitiesSec` | Atividades |
| `newsSec` | Notícias |
| `rankSec` | Brasil agora |
| `placeholder` e `error` | Estado global do conteúdo; posicionar na área aplicável sem cobrir o menu |

Se uma área agrupar mais de uma seção atual, colocar as seções dentro do mesmo contêiner de destino. Não renderizar a mesma seção em duas áreas.

### 7.3 Estado e navegação

Manter uma única variável de estado para a área ativa, por exemplo `activeView`. Implementar funções pequenas e centralizadas:

- `activateView(viewId, options)`: valida destino, atualiza visibilidade, título, classe ativa e atributos acessíveis.
- `restoreView()`: restaura uma rota local válida na inicialização, se a decisão de persistência for aprovada.
- `updateAlertSummary(alerts)`: atualiza faixa global e badge sem depender da área aberta.
- `scrollActiveNavItemIntoView()`: deixa o item selecionado visível na faixa horizontal.

Não adicionar manipuladores de clique a cada renderização dos dados. Delegar eventos no menu ou registrar cada botão uma vez durante a inicialização. Evitar usar links com `href="#..."` se isso provocar saltos verticais para dentro do documento.

### 7.4 URL e voltar do Android

Escolher um único padrão de navegação e documentá-lo antes de codificar:

- **Recomendado:** refletir a área como hash simples (`#inicio`, `#radar`, etc.) ou query state, sem recarregar a página. Isso permite compartilhar/restaurar a área e integra o botão Voltar do navegador.
- Ao pressionar Voltar, retornar à área anterior quando houver histórico de navegação entre áreas; se não houver, manter o comportamento normal de saída/volta do navegador.
- Não criar uma entrada de histórico para cada atualização de clima ou rolagem.
- Se a equipe optar por não alterar URL, restaurar pelo menos a aba inicial com segurança e não deixar o botão Voltar preso em estados artificiais.

## 8. Estados de carregamento e falhas

- Ao trocar de área com dados já carregados, mostrar imediatamente o conteúdo existente.
- Quando uma chamada estiver pendente, usar um estado de carregamento dentro da área, com altura estável para reduzir deslocamentos.
- Em falha de uma fonte, explicar qual seção não conseguiu carregar; outras áreas continuam operacionais.
- Diferenciar “sem dados”, “nenhum alerta” e “erro de conexão”.
- Preservar o funcionamento offline do shell PWA. Se um recurso depender de rede, mostrar que o dado pode estar desatualizado ou indisponível.
- Trocar cidade atualiza os dados das áreas sem levar o usuário de volta ao Início, a menos que uma decisão de produto determine o contrário. A escolha recomendada é preservar a área ativa.
- Não anunciar mudança de tela inteira por leitor de tela; anunciar o título da nova área com região `aria-live="polite"` ou foco controlado.

## 9. Responsividade e acessibilidade

### Mobile

- Abaixo de 768 px, usar a navegação inferior fixa e rolável.
- Considerar largura mínima de toque de 44 × 44 px para cada item, incluindo o espaço de toque.
- Manter rótulos curtos, mas sem abreviações ambíguas.
- Em aparelhos estreitos, reduzir espaçamentos laterais antes de reduzir fonte.

### Tablet e desktop

- Acima de 768 px, manter o conteúdo centrado e limitar a largura para leitura.
- O menu pode virar navegação lateral ou uma barra superior sem rolagem, desde que as mesmas áreas e ordem sejam preservadas.
- O mapa pode crescer; cartões de métricas podem usar mais colunas.
- Não esticar o cartão de clima para preencher toda a largura sem hierarquia.

### Acessibilidade

- Usar `<nav>` com nome acessível e botões semânticos.
- Expor área selecionada com `aria-current="page"` (ou padrão de tabs completo, se usar `role="tablist"`; não misturar os dois modelos sem necessidade).
- Ícones decorativos recebem `aria-hidden="true"`; nomes dos botões ficam no texto visível ou em `aria-label` complementar.
- Garantir navegação por teclado e foco visível.
- Não transmitir severidade ou seleção apenas pela cor.
- Respeitar zoom do navegador, fonte ampliada e preferência por movimento reduzido.
- Alertas e dados devem ter ordem de leitura coerente no DOM, independentemente do posicionamento visual.

## 10. Critérios de aceite

O novo UX está pronto para revisão quando:

- A navegação inferior fica visível durante a rolagem vertical e pode ser deslizada horizontalmente.
- Cada botão abre uma área correspondente e mantém indicação clara da seleção ativa.
- Um destino selecionado fora da faixa é trazido à região visível do menu.
- A tela Início mostra o clima atual, o MinuteCast e um resumo clicável de alerta sem empilhar os demais módulos.
- Alertas completos e instruções ficam na área Alertas; o resumo continua fácil de encontrar em todas as áreas enquanto ativo.
- Por hora, 14 dias, Radar, UV & Sol, Qualidade do ar, Atividades, Notícias e Brasil agora mantêm seus dados atuais.
- A busca, a geolocalização, os favoritos, tema, notificações, instalação e PWA offline continuam funcionando.
- O mapa abre dimensionado corretamente após deixar de estar oculto.
- Nenhum ID usado por `app.js` aparece duplicado; nenhuma seção é renderizada em dois lugares.
- Estados vazios, carregamentos e falhas são legíveis e não deixam cartões vazios.
- A barra inferior não cobre o último conteúdo nem a área segura do dispositivo.
- A interface funciona em modo claro e escuro, com contraste e foco acessível.
- Em desktop, a navegação permanece utilizável e as áreas continuam acessíveis.

## 11. Sequência recomendada de implementação

1. Criar os contêineres de áreas e mover as seções existentes sem alterar os cálculos.
2. Implementar navegação horizontal fixa e ativação de área por estado centralizado.
3. Construir o resumo global de alerta e o badge do destino Alertas.
4. Ajustar estilos compartilhados, tokens, safe areas e estados ativo/foco.
5. Garantir a inicialização do Leaflet ao abrir Radar.
6. Tratar rolagem, retorno do navegador, restauração da área e mudança de cidade.
7. Revisar responsividade, acessibilidade e modo escuro.
8. Validar os fluxos em celular e desktop com os dados reais do app.

## 12. Fora do escopo desta especificação

- Alterar fontes meteorológicas ou o formato das respostas das APIs.
- Alterar a regra de classificação de alertas ou os índices calculados.
- Remover funcionalidades existentes.
- Introduzir uma dependência de framework ou biblioteca de ícones sem necessidade.
- Transformar o menu horizontal em abas que recarregam a página.
