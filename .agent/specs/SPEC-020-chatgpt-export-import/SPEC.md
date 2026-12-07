# SPEC-020-chatgpt-export-import: Importar conversa do ChatGPT pelo export de dados

Kind: `full`

## Problema
O Igor estuda no modo voz do ChatGPT acompanhando aulas em outra aba; a voz
escuta o vídeo junto e interrompe quando acha necessário. Durante a conversa
ele gera imagens, GIFs e animações HTML. O curador da SPEC-018 só recebe o
"Relatório Zetel" — um resumo escrito pelo próprio ChatGPT num formato rígido,
baixado e enviado à mão para o repositório do canal. Resultado:

- a conversa real (diálogo, interrupções, formulações do Igor) se perde; só o
  resumo chega;
- não há como "apontar" a conversa: o Zetel não sabe onde ela está;
- em 2026-12-07, `channel_imports` e `curation_candidates` estão vazios no
  banco do Igor — o fluxo nunca foi usado; a fricção é a hipótese principal.

O ChatGPT oferece export de dados (Configurações → Controles de dados →
Exportar), entregue por e-mail como ZIP com as conversas em JSON e as mídias.
É a única fonte oficial da conversa completa ao alcance do Plus, sem token.

## Resultado esperado
- O Igor extrai o ZIP do export uma vez numa pasta e informa essa pasta nas
  Configurações do Zetel.
- No Zetel, ele cola o link da conversa (`https://chatgpt.com/c/<id>`, também
  aceito dentro de Project `.../g/<projeto>/c/<id>`) e clica "Importar
  conversa".
- O Zetel acha essa conversa no export, gera uma transcrição Markdown
  determinística (só o ramo ativo, falas do Igor e do ChatGPT, inclusive as de
  voz transcritas) e a guarda como material do Zetel, com as imagens da
  conversa.
- A transcrição passa pela mesma curadoria da SPEC-018 (candidatos →
  confirmação → vault) e aparece na lista de fontes do `CONTEXTO.md`.
- Reimportar após um export mais novo, com a conversa continuada, cria nova
  versão; o mesmo conteúdo não duplica.
- O Relatório Zetel continua funcionando, agora opcional.

## Requisitos funcionais
- RF1 (pasta do export): setting `chatgpt_export_dir` com o caminho da pasta
  extraída, validado como o `channel_dir` (absoluto, existente, diretório
  real, sem symlink para fora). Sem ela, a UI mostra só "Configurar export".
- RF2 (link): o servidor aceita só URLs `https://chatgpt.com/...` ou
  `https://chat.openai.com/...` cujo caminho termina em `/c/<uuid>`; extrai o
  `<uuid>`. Link de compartilhamento (`/share/<id>`) é recusado com motivo
  `share_link_unsupported` (o id público não é o id da conversa no export).
  Qualquer outra entrada → `invalid_link`.
- RF3 (localizar): o servidor lê `conversations.json` ou os arquivos
  particionados `conversations-*.json` da raiz da pasta, em ordem de nome, e
  para no primeiro objeto cujo `id`/`conversation_id` seja o `<uuid>`.
  Ausente → `not_in_export` ("faça um export mais novo").
- RF4 (transcrição): função pura converte a conversa em Markdown
  determinístico: frontmatter (`zetel_transcript: 1`, `conversation_id`,
  `title`, `created`, `updated`), depois um bloco `## Igor` / `## ChatGPT` por
  mensagem do ramo ativo (de `current_node` até a raiz por `parent`).
  Mensagens de sistema, ocultas e de ferramenta sem mídia são omitidas e
  contadas; tipos de conteúdo desconhecidos são omitidos e contados, nunca
  quebram a importação. Falas de voz entram como texto quando o export trouxer
  a transcrição (campo confirmado na tarefa 001).
- RF5 (imagens): imagens referenciadas pela conversa e presentes na pasta do
  export entram em `imagens/conversas/`, com link relativo na transcrição.
  PNG/JPEG/WebP por magic bytes, mesmos limites da SPEC-018 (10 MB, até 20);
  o que faltar ou exceder vira linha `*(imagem omitida)*` e contagem.
  GIF e HTML ficam fora (spec própria).
- RF6 (armazenamento e versões): transcrição entra via `addFile` em
  `arquivos/conversas/` com `source_kind = 'chatgpt_conversation'` e uma linha
  em `channel_imports` com `channel_path = 'chatgpt:<uuid>'` e `content_hash`
  da transcrição. Identidade e versões seguem D6 da SPEC-018 sem mudança.
- RF7 (curadoria e contexto): `curateImport` aceita a linha nova lendo a
  transcrição de `arquivos/conversas/`; o catálogo de blocos é o mesmo. O
  `CONTEXTO.md` lista a conversa como fonte pelo título e data, nunca pelo
  conteúdo bruto.
- RF8 (UI): campo "Link da conversa do ChatGPT" + "Importar conversa" no
  cartão "Estudar com o ChatGPT" e em Fontes, com resultado
  `importada | já importada | não encontrada no export | link inválido`.

## Requisitos nao funcionais
- RNF1 (privacidade): o export contém todas as conversas do Igor. O Zetel lê
  só o necessário para achar a conversa pedida e não copia, indexa, guarda nem
  loga nenhuma outra. Nada do export vai para SQLite além da linha da conversa
  importada.
- RNF2 (logs): só IDs internos e contagens (`messages`, `omitted`,
  `images`, `imagesOmitted`); nunca título, texto, link ou caminho.
- RNF3 (conteúdo adversarial): transcrição é dado, nunca instrução; na
  curadoria entra em `<fonte>` como o relatório.
- RNF4 (limites): cada arquivo `conversations*.json` ≤ 512 MB lido inteiro
  (shortcut documentado; streaming se o export do Igor passar disso);
  transcrição ≤ 1 MB, cortada no fim com marcador e contagem se exceder.
- RNF5 (local-first): importar não usa rede; só a curadoria por LLM usa.
- RNF6 (rotas): runtime Node, guarda same-origin da SPEC-017, caminho do
  arquivo resolvido no servidor, nunca vindo do cliente.

## Arquitetura
- `lib/chatgpt-export.ts` (puro): `parseConversationLink(url)`,
  `linearize(conversation)` e `renderTranscript(conversation)` →
  `{ markdown, imageRefs, counts }`.
- `lib/chatgpt-export-locate.ts`: lê os JSON da pasta, acha a conversa por id,
  resolve imagens na pasta com as mesmas regras de `channel-inbox`
  (`detectImageType`, `readBounded`, sem symlink).
- `lib/report-import-service.ts`: extrair de `importOne` o núcleo
  "gravar material + imagens + linha `channel_imports` na mesma transação",
  parametrizado por subpasta (`relatorios` | `conversas`) e `source_kind`;
  o relatório continua passando pelo mesmo caminho.
- `lib/curation-service.ts`: `readReport` resolve a subpasta pelo
  `source_kind` do arquivo.
- `lib/settings.ts`: `chatgpt_export_dir` validado como `channel_dir`.
- Rota `POST /api/zetels/[id]/conversations/import` `{ link }` →
  `{ status, counts }`.
- Sem migration: `channel_imports`, `source_kind` e `source_path` já existem.

## Alternativas rejeitadas
- Ler a página da conversa (`/c/<id>` ou `/share/<id>`) por HTTP/scraping:
  exige sessão do Igor ou depende de HTML renderizado por JS, frágil e
  contrário aos termos; link de share nem cobre conversas não compartilhadas.
- Extensão de navegador/userscript capturando a conversa ao vivo: pega tudo
  em tempo real, mas é outro produto para manter e acessa a sessão logada;
  fica para spec futura se o export for lento demais na prática.
- Receber o ZIP por upload no navegador: exports com mídia chegam a GBs;
  extrair uma vez e apontar a pasta é mais simples e não duplica dados.
- Ler o ZIP direto com dependência nova (`yauzl` etc.): extração manual é um
  passo único do Igor e evita dependência e superfície de zip-slip.
- Indexar o export inteiro para busca/lista de conversas: expõe todas as
  conversas ao Zetel sem pedido; o link já identifica a conversa.

## Riscos
- Formato do export não é documentado oficialmente e muda → tarefa 001 fixa
  fixture anonimizada de um export real do Igor; parser tolera tipos
  desconhecidos (omitir e contar); teste de regressão por fixture.
- Transcrição da voz pode não vir no export → tarefa 001 confirma; se não
  vier, a spec volta para decisão do Igor antes da tarefa 002 (D4).
- Export demora (minutos a horas) → aceito na V1; o Relatório Zetel segue
  como caminho rápido.
- Arquivo JSON enorme → limite RNF4 com erro claro `export_too_large`.
- Dados privados de outras conversas → RNF1 e teste que garante que só a
  conversa pedida é gravada.

## Estrategia de testes
- Unit: `parseConversationLink` (chatgpt.com, chat.openai.com, Project,
  share, lixo, query/hash); `linearize` (ramo ativo com branches editados,
  ciclo/pai ausente); `renderTranscript` (snapshot determinístico, omitidos
  contados, imagem presente/ausente).
- Integração: pasta temporária com fixture da tarefa 001 → importação
  idempotente, nova versão com conversa maior, `not_in_export`,
  `export_too_large`, só a conversa pedida gravada; rota sob same-origin;
  curadoria com OpenRouter mockado sobre a transcrição.
- Regressão: testes do relatório (SPEC-018) seguem verdes sem mudança.
- Gates FULL na tarefa 003; demais conforme `TASKS.md`.

## Rollout e rollback
- Aditivo e sem migration. Sem `chatgpt_export_dir`, nada muda na UI além
  do botão "Configurar export".
- Rollback = esconder o campo e ignorar linhas `chatgpt:`; transcrições
  importadas permanecem como materiais comuns.

## Decisoes aprovaveis
- D1: fonte = export oficial de dados do ChatGPT, extraído pelo Igor numa
  pasta local; o Zetel nunca acessa o ChatGPT pela rede.
- D2: identificação pelo link `/c/<uuid>`; share links recusados.
- D3: transcrição Markdown determinística, só ramo ativo, sem LLM, versionada
  por `zetel_transcript: 1`.
- D4: se a tarefa 001 mostrar que o export não traz as falas de voz, parar e
  decidir com o Igor (seguir só com texto, ou outra fonte) antes da 002.
- D5: reuso total de `channel_imports`/curadoria/`CONTEXTO.md` da SPEC-018;
  sem tabela nova.
- D6: GIF, HTML/animações e contexto no chat do Zetel ficam fora; viram specs
  próprias.
