# SPEC-020-chatgpt-export-import: Importar conversa do ChatGPT pelo export de dados

Kind: `full`

## Problema
O Igor estuda no modo voz do ChatGPT acompanhando aulas em outra aba; a voz
escuta o vídeo junto e interrompe quando acha necessário. Durante a conversa
ele gera imagens, GIFs e animações HTML. O curador da SPEC-018 só recebe o
"Relatório Zetel" — um resumo que o Igor precisa pedir ao ChatGPT num formato
rígido, baixar e enviar à mão para o repositório do canal. Resultado:

- não há como "apontar" a conversa: o Zetel não sabe onde ela está;
- o resumo depende de o ChatGPT seguir o template na hora, e o passo manual
  de baixar e subir arquivos desestimula o uso;
- em 2026-12-07, `channel_imports` e `curation_candidates` estão vazios no
  banco do Igor — o fluxo nunca foi usado; a fricção é a hipótese principal.

O ChatGPT oferece export de dados (Configurações → Controles de dados →
Exportar), entregue por e-mail como ZIP com as conversas em JSON e as mídias.
É a única fonte oficial da conversa completa ao alcance do Plus, sem token.

Restrição do Igor (2026-12-07): o que entra no Zetel deve ser **otimizado** —
a conversa inteira não é gravada no Zetel; só o essencial do estudo.

## Resultado esperado
- O Igor extrai o ZIP do export uma vez numa pasta e informa essa pasta nas
  Configurações do Zetel.
- No Zetel, ele cola o link da conversa (`https://chatgpt.com/c/<id>`, também
  aceito dentro de Project `.../g/<projeto>/c/<id>`) e clica "Importar
  conversa".
- O Zetel acha a conversa no export, monta em memória a transcrição do ramo
  ativo e pede à IA um **Relatório Zetel** (formato D3 da SPEC-018) destilado
  dela. O relatório passa pelo parser determinístico existente e entra pelo
  mesmo caminho de importação da SPEC-018, com as imagens que ele cita.
- A transcrição bruta nunca é gravada (vault, SQLite, disco ou logs).
- Daí em diante tudo é SPEC-018: curadoria, confirmação, `CONTEXTO.md`.
- Reimportar a mesma conversa sem mudança não chama a IA de novo; conversa
  continuada num export mais novo gera nova versão do relatório.
- O Relatório Zetel feito no ChatGPT continua funcionando, agora opcional.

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
- RF4 (transcrição em memória): função pura converte a conversa em texto do
  ramo ativo (de `current_node` até a raiz por `parent`), uma fala por bloco
  `Igor:` / `ChatGPT:`. Sistema, ocultas e ferramenta sem mídia são omitidas e
  contadas; tipos de conteúdo desconhecidos são omitidos e contados, nunca
  quebram. Falas de voz entram como texto quando o export trouxer a
  transcrição (campo confirmado na tarefa 001). Imagens viram marcadores
  `[imagem: <nome>]` com o nome seguro que o Zetel atribuir.
- RF5 (destilação): o servidor envia a transcrição à IA (`curation_model`)
  em blocos `<fonte>` neutralizados, com a instrução do Relatório Zetel
  (`PROJECT_INSTRUCTION_TEMPLATE` + slug), a lista fechada de imagens
  disponíveis e a data da conversa. A resposta deve passar em `parseReport`;
  imagens citadas fora da lista são removidas e contadas. Resposta inválida →
  uma nova tentativa com o motivo do parser; falhando de novo,
  `distill_failed` e nada é gravado.
- RF6 (imagens): imagens da conversa presentes na pasta do export e citadas
  no relatório entram pelo fluxo de imagens da SPEC-018 (`imagens/relatorios/`,
  PNG/JPEG/WebP por magic bytes, 10 MB, até 20). Não citadas não entram. GIF e
  HTML ficam fora (spec própria).
- RF7 (identidade e versões): `channel_imports.channel_path =
  'chatgpt:<uuid>'` e `content_hash` = sha256 da **transcrição**, não do
  relatório, para que o mesmo conteúdo da conversa nunca dispare outra
  destilação. Versões seguem D6 da SPEC-018 sem mudança. O relatório entra via
  `addFile` em `arquivos/relatorios/` com
  `source_kind = 'chatgpt_conversation'`.
- RF8 (UI): campo "Link da conversa do ChatGPT" + "Importar conversa" no
  cartão "Estudar com o ChatGPT" e em Fontes, com resultado
  `importada | já importada | nova versão | não encontrada no export | link
  inválido | falha ao resumir`, e atalho para Curadoria.

## Requisitos nao funcionais
- RNF1 (privacidade): o export contém todas as conversas do Igor. O Zetel lê
  só o necessário para achar a conversa pedida e não copia, indexa, guarda nem
  loga nenhuma outra. A transcrição da conversa pedida sai da máquina só para
  o OpenRouter na destilação (mesma exposição que a curadoria já tem com o
  relatório) e não é persistida em lugar nenhum.
- RNF2 (logs): só IDs internos e contagens (`messages`, `omitted`,
  `imagesCited`, `imagesDropped`, `chars`, `truncated`); nunca título, texto,
  link ou caminho.
- RNF3 (conteúdo adversarial): transcrição é dado, nunca instrução; a saída da
  IA só vale se passar em `parseReport`, e nada vai ao vault de conhecimento
  sem a confirmação da curadoria.
- RNF4 (limites): cada arquivo `conversations*.json` ≤ 512 MB lido inteiro
  (shortcut documentado; streaming se o export do Igor passar disso);
  transcrição enviada ≤ 400 000 caracteres — acima disso, mantém o fim da
  conversa e marca o corte no texto e na contagem; relatório ≤ 1 MB (limite da
  SPEC-018).
- RNF5 (rede): localizar e transcrever não usam rede; a destilação exige chave
  OpenRouter (`no_api_key` sem ela).
- RNF6 (rotas): runtime Node, guarda same-origin da SPEC-017, caminho do
  arquivo resolvido no servidor, nunca vindo do cliente.

## Arquitetura
- `lib/chatgpt-export.ts` (puro): `parseConversationLink(url)`,
  `linearize(conversation)`, `renderTranscript(conversation, imageNames)` →
  `{ text, imageRefs, counts }`.
- `lib/chatgpt-export-locate.ts`: lê os JSON da pasta, acha a conversa por id,
  resolve os arquivos de imagem na pasta com as mesmas regras de
  `channel-inbox` (`detectImageType`, `readBounded`, sem symlink).
- `lib/conversation-distill.ts`: prompt (instrução D3 + `<fonte>`), chamada
  `requestJson` em modo texto, `parseReport`, filtro de imagens, uma nova
  tentativa.
- `lib/report-import-service.ts`: expor o núcleo de `importOne` (material +
  imagens + linha `channel_imports` na mesma transação) para receber um
  relatório já parseado com `channel_path`/`content_hash`/`source_kind`
  informados; o caminho do inbox continua idêntico.
- `lib/settings.ts`: `chatgpt_export_dir` validado como `channel_dir`.
- Rota `POST /api/zetels/[id]/conversations/import` `{ link }` →
  `{ status, counts }`.
- Sem migration: `channel_imports`, `source_kind` e `source_path` já existem.
- Curadoria e `CONTEXTO.md` sem mudança: o material é um relatório comum.

## Alternativas rejeitadas
- Gravar a transcrição inteira como material: descartado pelo Igor
  (2026-12-07); infla o Zetel, o retrieval e o contexto com conversa bruta.
- Guardar a transcrição bruta em arquivo morto para re-destilar: sem pedido;
  o export continua sendo o arquivo de origem e pode ser relido.
- Corte determinístico sem IA (só perguntas e respostas até um limite):
  barato, mas não separa conceito de conversa fiada; pior que a destilação.
- Ler a página da conversa (`/c/<id>` ou `/share/<id>`) por HTTP/scraping:
  exige sessão do Igor ou depende de HTML renderizado por JS, frágil e
  contrário aos termos.
- Extensão de navegador/userscript capturando a conversa ao vivo: outro
  produto para manter; fica para spec futura se o export for lento demais.
- Receber o ZIP por upload no navegador ou ler o ZIP com dependência nova:
  exports com mídia chegam a GBs; extrair uma vez e apontar a pasta é mais
  simples e evita zip-slip.
- Indexar o export inteiro para lista de conversas: expõe todas as conversas
  sem pedido; o link já identifica a conversa.

## Riscos
- Formato do export não é documentado oficialmente e muda → tarefa 001 fixa
  fixture anonimizada de um export real do Igor; parser tolera tipos
  desconhecidos (omitir e contar); teste de regressão por fixture.
- Transcrição da voz pode não vir no export → tarefa 001 confirma; se não
  vier, a spec volta para decisão do Igor antes da tarefa 002 (D4).
- IA não seguir o formato → `parseReport` recusa; uma nova tentativa com o
  motivo; depois `distill_failed` sem gravar nada.
- IA inventar conteúdo → instrução "registre fielmente" do template; nada vai
  ao conhecimento sem confirmação humana na curadoria; validação humana na 004.
- Custo/tamanho do prompt em sessões longas → teto RNF4 e contagem de corte.
- Export demora (minutos a horas) → aceito; o Relatório Zetel feito no
  ChatGPT segue como caminho rápido.

## Estrategia de testes
- Unit: `parseConversationLink` (chatgpt.com, chat.openai.com, Project,
  share, lixo, query/hash); `linearize` (ramo ativo com branches editados,
  ciclo/pai ausente); `renderTranscript` (determinístico, omitidos contados,
  marcadores de imagem, corte acima do teto); filtro de imagens citadas.
- Integração: pasta temporária com fixture da tarefa 001 + OpenRouter mockado
  → importa, reimporta igual sem chamar a IA (`unchanged`), conversa maior
  (`new_version`), resposta inválida duas vezes (`distill_failed`, nada
  gravado), `not_in_export`, `export_too_large`, `no_api_key`; nenhum arquivo
  ou linha contém o texto da transcrição; só a conversa pedida é lida para o
  prompt; rota sob same-origin.
- Regressão: testes do relatório (SPEC-018) seguem verdes sem mudança.
- Gates FULL na tarefa 003; demais conforme `TASKS.md`.

## Rollout e rollback
- Aditivo e sem migration. Sem `chatgpt_export_dir`, nada muda na UI além
  do botão "Configurar export".
- Rollback = esconder o campo e ignorar linhas `chatgpt:`; relatórios
  importados permanecem como materiais comuns.

## Decisoes aprovaveis
- D1: fonte = export oficial de dados do ChatGPT, extraído pelo Igor numa
  pasta local; o Zetel nunca acessa o ChatGPT pela rede.
- D2: identificação pelo link `/c/<uuid>`; share links recusados.
- D3: transcrição do ramo ativo montada só em memória, sem LLM, como entrada
  da destilação; nunca persistida.
- D4: se a tarefa 001 mostrar que o export não traz as falas de voz, parar e
  decidir com o Igor (seguir só com texto, ou outra fonte) antes da 002.
- D5: reuso total de `channel_imports`/curadoria/`CONTEXTO.md` da SPEC-018;
  sem tabela nova.
- D6: GIF, HTML/animações e contexto no chat do Zetel ficam fora; viram specs
  próprias.
- D7 (Igor, 2026-12-07): entra no Zetel só o Relatório Zetel destilado pela IA
  a partir da conversa, no formato D3 da SPEC-018, mais as imagens citadas;
  identidade pelo hash da transcrição para não re-destilar o mesmo conteúdo.
