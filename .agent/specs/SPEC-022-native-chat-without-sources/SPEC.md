# SPEC-022-native-chat-without-sources: Conversar com o Zetel sem fontes

Kind: `full`

## Problema
Desde a SPEC-018 o estudo principal acontece no ChatGPT, e a SPEC-021 trouxe
a importação da conversa pelo link de compartilhamento. O Igor quer também
poder **começar um estudo do zero conversando com o agente nativo do Zetel**,
sem ter fonte nenhuma: a conversa é o ponto de partida, e o material vem
depois (ou nunca).

Hoje isso não é possível pela tela:

- `ZetelWorkspace` só monta a leitura e o chat interno (`LeituraPanel` →
  `ChatPanel`) quando o Zetel tem ao menos um arquivo (`hasSources`). Sem
  fontes, a tela inicial mostra só o cartão "Estudar com o ChatGPT" e o painel
  "Primeiro passo · fontes"; o atalho "Usar o chat interno" só existe com
  fontes.
- O servidor do chat (`POST /api/zetels/[id]/chat`) só exige fonte quando o
  turno pede uma página (`pageIndex`) ou bloco do Guia; sem foco, a
  recuperação de trechos volta vazia e o bloco `DADOS DE FONTE` não entra no
  prompt. Não há teste cobrindo esse caminho.

## Resultado esperado
- Na tela inicial de um Zetel sem fontes, abaixo de "Importar conversa", há a
  opção **"Conversar com o Zetel"**.
- Ela abre o chat interno no centro da tela, com sessões, notas, memória e
  sugestões de conceito como já existem, sem exigir fonte nem leitura.
- Um botão volta ao cartão "Estudar com o ChatGPT"; o painel de fontes segue
  acessível pela gaveta "Fontes & notas".
- Quando o Zetel ganha a primeira fonte (arquivo, web, relatório ou conversa
  importada), a tela passa ao layout normal (leitura + chat) e as sessões de
  conversa já existentes continuam lá.
- Sem fontes, o parceiro responde com conhecimento geral e deixa claro quando
  não há material do Zetel sustentando a resposta; não inventa citações
  `[fonte:Sn]`.

## Requisitos funcionais
- RF1 (servidor sem fontes): um turno de chat num Zetel sem arquivos, sem
  `pageIndex` e sem bloco do Guia responde normalmente (sem erro), sem bloco
  `DADOS DE FONTE`, com `sources` vazio na resposta e sugestões de
  nota/memória/conceito funcionando com `fontes: []`.
- RF2 (instrução sem material): quando o turno não tem nenhuma fonte, o prompt
  ganha uma linha fixa: o Zetel ainda não tem material; use conhecimento geral,
  diga quando algo não vem do material e não use `[fonte:Sn]`. Determinístico,
  sem LLM extra.
- RF3 (entrada na tela inicial): botão "Conversar com o Zetel" no cartão
  "Estudar com o ChatGPT" do layout sem fontes; ao clicar, o centro mostra o
  `ChatPanel` com foco nulo (sem página, sem Guia, modo `tecnico`).
- RF4 (voltar): o cabeçalho do chat sem fontes tem "Estudar com o ChatGPT",
  que volta ao cartão sem desmontar o chat (preserva stream em andamento,
  como no layout com fontes).
- RF5 (transição): ao adicionar a primeira fonte, a página recarrega no
  layout com fontes (comportamento atual de `router.refresh()`); as sessões do
  Zetel são as mesmas.

## Requisitos nao funcionais
- RNF1: nenhuma rota, tabela ou migration nova; reuso de `ChatPanel`,
  sessões e serviços de nota/memória/conceito.
- RNF2: regras invioláveis mantidas — memória global lida sob demanda,
  notas/memórias só com confirmação, logs só com IDs e contagens.
- RNF3: o layout sem fontes continua leve: o `ChatPanel` só é montado depois
  do clique (sem buscar sessões antes).
- RNF4: acessibilidade igual à do chat atual (foco vai ao campo de mensagem ao
  abrir; botão de voltar com rótulo).

## Arquitetura
- `lib/chat-prompt.ts`: quando `sources` está vazio e não há `pageContent`
  nem bloco do Guia, acrescenta a linha de RF2 ao conteúdo de sistema.
- `components/ZetelWorkspace.tsx`: no ramo `!hasSources`, estado local
  `centerView` (`chatgpt` | `interno`) como o do `LeituraPanel`; monta o
  `ChatPanel` sob demanda.
- `components/ChatGptStudyCard.tsx`: `onUseInternalChat` passa a ser usado
  também no layout sem fontes, com rótulo "Conversar com o Zetel" quando não
  há fontes.
- Testes: integração do chat sem fontes (OpenRouter mockado) e teste de UI do
  layout sem fontes.

## Alternativas rejeitadas
- Criar um "Zetel de conversa" separado: duplicaria o modelo; o Zetel já é a
  unidade de estudo e pode começar vazio.
- Criar uma fonte vazia automática para destravar o layout: polui fontes,
  leitura e `CONTEXTO.md` com material falso.
- Montar a leitura vazia (`LeituraPanel`) sem fontes: mostra "Montar
  documento" sem nada para montar; o chat sozinho é mais claro.
- Esconder o chat atrás da flag da SPEC-019: a SPEC-019 não foi criada e o
  Igor pediu o chat de volta como opção.

## Riscos
- O parceiro sem material pode alucinar com confiança → RF2 e teste que
  garante a linha no prompt; validação humana do tom.
- Componentes do chat supõem leitura montada (página, guia) → foco nulo já é
  caso existente (chat antes de escolher página); teste de UI cobre.
- Conflito com o layout recém-alterado do cartão (SPEC-021) → esta spec só
  acrescenta um botão e o ramo do centro.

## Estrategia de testes
- Integração: rota do chat com Zetel sem arquivos e OpenRouter mockado →
  200, sem `DADOS DE FONTE`, com a linha de RF2, `sources` vazio; sugestão de
  conceito com `fontes: []` aceita.
- Unit: `buildOpenRouterMessages` com e sem fontes (linha de RF2 só sem
  fontes, foco e Guia).
- UI/E2E não-live: Zetel sem fontes → "Conversar com o Zetel" → campo de
  mensagem visível → "Estudar com o ChatGPT" volta ao cartão.
- Regressão: testes do chat e do curador seguem verdes.

## Rollout e rollback
- Aditivo e sem migration. Rollback = remover o botão; o chat com fontes não
  muda.

## Decisoes aprovaveis
- D1 (Igor, 2026-12-08): o estudo pode começar por uma conversa com o agente
  nativo do Zetel, sem fontes; spec própria, fora da SPEC-021.
- D2: sem fontes, o centro mostra só o chat (sem leitura vazia).
- D3: sem material, o parceiro usa conhecimento geral sinalizado (RF2); nada
  de busca na web nesta spec.
- D4: o que nasce da conversa vira conhecimento pelos caminhos existentes
  (notas, memória, conceitos com confirmação) e chega ao `CONTEXTO.md` pelas
  notas/conceitos confirmados; sem caminho novo.
