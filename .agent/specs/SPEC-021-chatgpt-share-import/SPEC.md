# SPEC-021-chatgpt-share-import: Importar conversa do ChatGPT pelo link de compartilhamento

Kind: `full`

Substitui a SPEC-020 (export de dados), descartada pelo Igor em 2026-12-07:
o export sempre traz todas as conversas, e ele não quer isso.

## Problema
O Igor estuda no modo voz do ChatGPT acompanhando aulas em outra aba; a voz
escuta o vídeo junto e interrompe quando acha necessário. Durante a conversa
ele gera imagens, GIFs e animações HTML. O curador da SPEC-018 só recebe o
"Relatório Zetel" — um resumo que o Igor precisa pedir ao ChatGPT num formato
rígido, baixar e enviar à mão para o repositório do canal. Resultado:

- não há como "apontar" a conversa: o Zetel não sabe onde ela está;
- o passo manual de baixar e subir arquivos desestimula o uso: em 2026-12-07,
  `channel_imports` e `curation_candidates` estão vazios no banco do Igor.

Restrições do Igor (2026-12-07):
- passar **uma** conversa por vez, nunca o acervo inteiro;
- o que entra no Zetel é **otimizado**: a conversa inteira não é gravada.

Teste em 2026-12-07 com um link real do Igor: `GET
https://chatgpt.com/backend-api/share/<id>` responde sem login um JSON só
daquela conversa (2,4 MB, 719 nós) com `mapping`, `current_node` e
`linear_conversation` (ramo ativo pronto). Falas de voz vêm em partes
`audio_transcription` (`text`, `direction` `in|out`); 141 mil caracteres de
diálogo visível. Imagens geradas vêm como `image_asset_pointer` com
`asset_pointer` `sediment://...` (download sem login não testado). A página
HTML `/share/<id>` em si não traz a conversa (só casca de 2,8 KB). O endpoint
é interno e não documentado.

## Resultado esperado
- Na conversa, o Igor usa "Compartilhar" do ChatGPT e copia o link
  `https://chatgpt.com/share/<id>`.
- No Zetel, ele cola o link e clica "Importar conversa".
- O Zetel busca o JSON da conversa, monta em memória a transcrição do ramo
  ativo e pede à IA um **Relatório Zetel** (formato D3 da SPEC-018) destilado
  dela. O relatório passa pelo parser determinístico existente e entra pelo
  mesmo caminho de importação da SPEC-018.
- O JSON e a transcrição brutos nunca são gravados (vault, SQLite, disco ou
  logs).
- Daí em diante tudo é SPEC-018: curadoria, confirmação, `CONTEXTO.md`.
- Reimportar o mesmo link sem mudança na conversa não chama a IA de novo;
  conversa continuada (e compartilhamento atualizado) gera nova versão.
- O Relatório Zetel feito no ChatGPT continua funcionando, agora opcional.

## Requisitos funcionais
- RF1 (link): o servidor aceita só `https://chatgpt.com/share/<uuid>` (e
  `https://chat.openai.com/share/<uuid>`), com ou sem query/hash; extrai o
  `<uuid>`. Link de conversa privada (`/c/<id>`) → `private_link` com a
  instrução "use Compartilhar no ChatGPT". Qualquer outra entrada →
  `invalid_link`.
- RF2 (busca): o servidor faz um único `GET` a
  `https://chatgpt.com/backend-api/share/<uuid>` com URL montada no servidor
  (nunca vinda do cliente), sem cookies nem credenciais, timeout 20 s, sem
  seguir redirect para outro host, resposta ≤ 20 MB e `application/json`.
  404 → `not_found` ("o compartilhamento foi apagado?"); outro erro, corpo
  grande, HTML ou JSON sem `mapping`/`linear_conversation` →
  `fetch_failed`. Sem nova tentativa automática.
- RF3 (transcrição em memória): função pura converte a conversa em texto do
  ramo ativo, preferindo `linear_conversation` e caindo para `current_node` →
  raiz por `parent`. Uma fala por bloco `Igor:` / `ChatGPT:`. Partes `string`
  e `audio_transcription` viram texto; mensagens de sistema, ferramenta sem
  imagem, ocultas (`is_visually_hidden_from_conversation`) e conteúdos
  `thoughts`, `reasoning_recap`, `model_editable_context`, `code` são
  omitidos e contados; tipos desconhecidos são omitidos e contados, nunca
  quebram. Imagens viram marcadores `[imagem N]`.
- RF4 (destilação): o servidor envia a transcrição à IA (`curation_model`)
  em blocos `<fonte>` neutralizados, com a instrução do Relatório Zetel
  (`PROJECT_INSTRUCTION_TEMPLATE` + slug), o título e a data da conversa. A
  resposta deve passar em `parseReport`; uma nova tentativa com o motivo do
  parser; falhando de novo, `distill_failed` e nada é gravado.
- RF5 (imagens): V1 não importa imagens; o relatório não referencia imagens
  e marcadores `[imagem N]` só informam a IA de que houve uma imagem.
  Download de `sediment://` fica para tarefa futura após teste (D5).
- RF6 (identidade e versões): `channel_imports.channel_path =
  'chatgpt-share:<uuid>'` e `content_hash` = sha256 da **transcrição**, para
  que o mesmo conteúdo nunca dispare outra destilação. Versões seguem D6 da
  SPEC-018 sem mudança. O relatório entra via `addFile` em
  `arquivos/relatorios/` com `source_kind = 'chatgpt_share'`.
- RF7 (UI): campo "Link de compartilhamento do ChatGPT" + "Importar
  conversa" no cartão "Estudar com o ChatGPT" e em Fontes, com resultado
  `importada | já importada | nova versão | link privado | link inválido |
  compartilhamento não encontrado | falha ao buscar | falha ao resumir`, e
  atalho para Curadoria.

## Requisitos nao funcionais
- RNF1 (privacidade): o Zetel busca só o link colado. A conversa sai da
  máquina só para o OpenRouter na destilação (mesma exposição que a curadoria
  já tem) e não é persistida. A UI avisa que o link de compartilhamento deixa
  a conversa visível para quem tiver o link e que o Igor pode apagá-lo no
  ChatGPT depois de importar.
- RNF2 (logs): só IDs internos e contagens (`messages`, `omitted`, `images`,
  `chars`, `truncated`, `status`); nunca título, texto, link, uuid ou corpo de
  resposta.
- RNF3 (conteúdo adversarial): conversa é dado, nunca instrução; a saída da
  IA só vale se passar em `parseReport`, e nada vai ao conhecimento sem a
  confirmação da curadoria.
- RNF4 (limites): resposta ≤ 20 MB; transcrição enviada ≤ 400 000
  caracteres — acima disso, mantém o fim da conversa e marca o corte no texto
  e na contagem; relatório ≤ 1 MB (limite da SPEC-018).
- RNF5 (rede): a importação exige rede (ChatGPT e OpenRouter); sem chave
  OpenRouter → `no_api_key` antes de buscar.
- RNF6 (rotas): runtime Node, guarda same-origin da SPEC-017; o host
  buscado é fixo no servidor (sem SSRF).

## Arquitetura
- `lib/chatgpt-share.ts` (puro): `parseShareLink(url)`,
  `activeBranch(conversation)`, `renderTranscript(conversation)` →
  `{ text, counts }`.
- `lib/chatgpt-share-fetch.ts`: `fetchSharedConversation(uuid)` com os
  limites de RF2; injeta `fetch` para teste.
- `lib/conversation-distill.ts`: prompt (instrução D3 + `<fonte>`), chamada
  `requestJson` em modo texto, `parseReport`, uma nova tentativa.
- `lib/report-import-service.ts`: expor o núcleo de `importOne` (material +
  linha `channel_imports` na mesma transação) para receber um relatório já
  parseado com `channel_path`/`content_hash`/`source_kind` informados; o
  caminho do inbox continua idêntico.
- Rota `POST /api/zetels/[id]/conversations/import` `{ link }` →
  `{ status, counts }`.
- Sem migration e sem setting novo.
- Curadoria e `CONTEXTO.md` sem mudança: o material é um relatório comum.

## Alternativas rejeitadas
- Export de dados do ChatGPT (SPEC-020): traz todas as conversas; recusado
  pelo Igor.
- Gravar a transcrição inteira como material: recusado pelo Igor; infla o
  Zetel, o retrieval e o contexto com conversa bruta.
- Ler a página HTML `/share/<id>`: não traz a conversa sem executar JS.
- Colar a conversa copiada da página: possível fallback futuro se o endpoint
  mudar; perde estrutura e pede seleção manual.
- Bookmarklet com a sessão do Igor (`/backend-api/conversation/<id>`): lida
  com token de sessão; o link público não precisa de credencial.
- Corte determinístico sem IA: não separa conceito de conversa fiada.

## Riscos
- Endpoint interno muda ou passa a exigir login → `fetch_failed` claro;
  fixture de regressão; fallback "colar conversa" vira spec se acontecer.
- Conversa pública por link → aviso na UI (RNF1); apagar o compartilhamento
  no ChatGPT após importar não afeta o que já entrou.
- Compartilhamento "congelado": o ChatGPT pode exigir atualizar o link para
  refletir mensagens novas → UI diz "atualize o compartilhamento" quando o
  hash não mudar e o Igor esperava novidade (texto de ajuda, sem lógica).
- IA não seguir o formato → `parseReport` recusa; uma nova tentativa; depois
  `distill_failed` sem gravar nada.
- IA inventar conteúdo → instrução "registre fielmente"; nada vai ao
  conhecimento sem confirmação humana; validação humana na tarefa 005.
- Custo/tamanho do prompt em sessões longas → teto RNF4.

## Estrategia de testes
- Unit: `parseShareLink` (chatgpt.com, chat.openai.com, query/hash, `/c/`,
  lixo, host parecido); `activeBranch` (`linear_conversation`, fallback por
  `parent`, ciclo/pai ausente); `renderTranscript` (determinístico, voz,
  omitidos contados, marcador de imagem, corte acima do teto).
- Integração com `fetch` e OpenRouter mockados: 200 válido, 404, HTML,
  corpo grande, redirect para outro host; importa, reimporta igual sem chamar
  a IA (`unchanged`), conversa maior (`new_version`), resposta inválida duas
  vezes (`distill_failed`, nada gravado), `no_api_key`; nenhum arquivo, linha
  ou log contém texto da conversa; rota sob same-origin.
- Regressão: testes do relatório (SPEC-018) seguem verdes sem mudança.
- Nenhum teste automático acessa chatgpt.com.
- Gates FULL nas tarefas 003 e 004; demais conforme `TASKS.md`.

## Rollout e rollback
- Aditivo, sem migration nem setting.
- Rollback = esconder o campo e ignorar linhas `chatgpt-share:`; relatórios
  importados permanecem como materiais comuns.

## Decisoes aprovaveis
- D1 (Igor, 2026-12-07): fonte = link de compartilhamento do ChatGPT, uma
  conversa por vez, buscada no endpoint público
  `backend-api/share/<uuid>`.
- D2: links privados `/c/<id>` recusados com instrução de compartilhar.
- D3: transcrição do ramo ativo montada só em memória, sem LLM, como entrada
  da destilação; nunca persistida.
- D4 (Igor, 2026-12-07): entra no Zetel só o Relatório Zetel destilado pela
  IA, no formato D3 da SPEC-018; identidade pelo hash da transcrição.
- D5: imagens fora da V1; download de `sediment://` só após teste
  documentado em tarefa própria.
- D6: GIF, HTML/animações e contexto no chat do Zetel ficam fora; viram specs
  próprias.
- D7: SPEC-020 fica `BLOCKED` como substituída por esta spec; nada dela é
  implementado.
