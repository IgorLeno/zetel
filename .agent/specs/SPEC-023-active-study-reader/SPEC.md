# SPEC-023-active-study-reader: Leitor de estudo ativo

Kind: `full`

## Fontes fixadas
Esta spec aprova o conteúdo exato destes arquivos (SHA-256):

- Desenho: `docs/superpowers/specs/2026-12-29-estudo-ativo-design.md`
  `51ef00ddbb3906d0464344c7b0b92b87d6f2793c6331b1a50573861ec34d0054`
- Plano detalhado: `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`
  `7786111719f9f49fec5f225f47de99ac8b3ef4939808768581059deec35ebe7b`

Mudança em qualquer um deles precisa do acordo do Igor, registrado no handoff.

## Problema
Ler ou assistir sem fazer nada é chato e não é estudar. O Zetel não conduz a
leitura, não mostra visuais do trecho e não interrompe para perguntar.

## Resultado esperado
O Igor estuda um material curto do início ao fim, responde às interrupções,
fecha, volta no dia seguinte, usa Retomar e continua do mesmo ponto. No fim há
conceitos no vault que ele confirmou.

## Requisitos funcionais
- RF1: ler PDF com texto e Markdown no ritmo, na faixa e na rolagem do BookTrack
  (desenho §4.1).
- RF2: mostrar ao lado o visual do trecho: cena, imagem ou figura (§7.4).
- RF3: interromper com pergunta aberta ou definição, com três níveis de
  frequência e pulo livre (§5).
- RF4: avaliar a resposta por IA; sem IA, autoavaliação com referência (§5.2).
- RF5: trazer de volta uma vez o conceito em aberto (§5.5).
- RF6: Retomar com posição, pendências e resumo sob pedido (§6).
- RF7: salvar conceito, com curta, longa e origem, e nota, com confirmação (§8.5).
- RF8: chat embaixo do visual, ciente do trecho; usá-lo pausa a leitura (§4.2).
- RF9: roteiro ancorado por trecho literal, com validador e
  `pnpm roteiro:check` (§7).

## Requisitos nao funcionais
- RNF1: regras invioláveis do `CLAUDE.md` mantidas (§9).
- RNF2: cenas em iframe sem `allow-same-origin` e sem rede.
- RNF3: logs só com IDs, contagens, modelo e status.
- RNF4: tudo por teclado, com movimento reduzido respeitado (§12).
- RNF5: Documento Técnico, Guia, visão de PDF e chat atuais não mudam.

## Arquitetura
Desenho §8. Servidor entrega unidades de texto e roteiro validado; o navegador
mede linhas e toca uma unidade por vez; regras em funções puras; progresso e
respostas no SQLite; roteiro e conceitos no vault.

## Alternativas rejeitadas
- Converter tudo em PDF e usar o processo do BookTrack: corrigir o texto
  desalinha o roteiro.
- Embutir o BookTrack: amarra os projetos e fragiliza chat e janela.

## Riscos
- Medir linhas em Markdown com fórmulas e tabelas → portão humano na 003.
- HTML da fonte na página do app → sanitização e testes hostis na 002.
- Interrupções cansarem → frequência ajustável e aceite com uso real.
- Demais riscos: desenho §15.

## Estrategia de testes
Desenho §13 e testes de cada tarefa do plano. OpenRouter simulada.

## Rollout e rollback
Aditivo, na `main`, tarefa a tarefa. Enquanto a entrega não termina, o botão
**Ler** abre um leitor parcial. Reverter = remover essa entrada.

## Decisoes aprovaveis
- D1 (Igor, 2026-12-29): leitor novo dentro do Zetel, em três entregas; esta spec
  cobre só a primeira.
- D2 (Igor, 2026-12-29): estudo ativo é o centro; texto à esquerda, visual à
  direita e chat embaixo do visual.
- D3 (Igor, 2026-12-29): um agente novo por tarefa, com revisão ao fim de cada uma.
- D4: a leitura só volta por ação do Igor; perguntas são abertas.
- D5: `study_answers` guarda tentativa e `visto`, acrescentados ao desenho depois
  da primeira aprovação dele.
- D6: aprovar esta spec autoriza, para as tarefas dela e com gates e revisões
  PASS: commit, push normal para `main` e as transições DRAFT→READY e
  DONE→PUSHED→SESSION_CLOSED pelo domínio do `agentctl`, com handoff. Os portões
  humanos de 003, 009 e 013 continuam.
- D7: emenda à `PRODUCT_VISION.md` na 013: o estudo ativo com material acontece no
  leitor; o ChatGPT segue como opção para conversa livre e importação.
