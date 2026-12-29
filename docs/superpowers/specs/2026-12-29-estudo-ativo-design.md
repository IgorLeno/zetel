# Estudo ativo no Zetel: leitor com roteiro

- **Data:** 2026-12-29
- **Status:** aprovado pelo Igor em 2026-12-29
- **Tamanho:** projeto, em três entregas

Itens marcados **[Igor]** foram decididos por ele na conversa. Itens marcados
**[proposta]** são escolhas deste documento, com o motivo, e podem ser trocados.

## 1. Intenção

Ler um livro ou assistir a uma videoaula sem fazer nada é chato, e quem só
assiste não estuda. O Zetel passa a ter um leitor que conduz o texto no ritmo do
BookTrack, mostra imagens e animações ao lado e **interrompe a leitura o tempo
todo** para perguntar um conceito ou dar uma definição clara do bloco. [Igor]

No BookTrack, um roteiro musical acompanha as linhas do livro. Aqui, um **roteiro
de estudo** acompanha o texto, e seus itens são visuais, perguntas e definições.

### Objetivos

1. Ler PDF original ou Markdown com o comportamento de leitura do BookTrack.
2. Interromper em pontos planejados com uma janela bonita e chamativa sobre o texto.
3. Mostrar ao lado o visual do trecho: animação, imagem, figura do material ou simulação.
4. Manter o conceito do Zetel: definições curtas e longas, da fonte, da IA e do Igor.
5. Retomar um estudo com um resumo rápido do que já foi visto.
6. Perguntar e responder por texto ou por voz.
7. Pedir animação, imagem ou definição por botões com ícones claros.

### Fora do escopo

- Trilha sonora, ambiência e avaliação de efeitos do BookTrack.
- OCR de PDF digitalizado.
- XP, sequências de dias, níveis e ranking (`PRODUCT_VISION.md` §21).
- Repetição espaçada entre dias. As respostas ficam guardadas e permitem isso depois.
- Remover o Documento Técnico, o Guia de Estudo ou o fluxo do ChatGPT.
- Celular como tela principal. O leitor deve funcionar em tela estreita, sem otimização.

### O que seria fracasso, mesmo funcionando

- A leitura andar sozinha enquanto o Igor só assiste.
- As interrupções parecerem prova ou formulário, a ponto de ele pular todas.
- O visual enfeitar sem explicar.
- Uma definição da IA aparecer como se fosse do livro.

### Como saber se deu certo

O Igor estuda um material curto do início ao fim, responde às interrupções,
fecha, volta no dia seguinte, usa Retomar e continua do mesmo ponto. No fim,
existem conceitos salvos no vault que ele confirmou.

## 2. O que já existe

| Peça | Situação hoje | Uso neste projeto |
|---|---|---|
| Leitor do BookTrack | JS puro sobre imagens de páginas; caixas de linha vêm de um processo Python | Portar as regras de ritmo, faixa e rolagem |
| `components/PdfReader.tsx` | PDF em canvas com camada de texto, uma página por vez | Base para desenhar o PDF e medir linhas |
| Segmentação de Markdown (`lib/ingestao-service.ts`) | Páginas com `anchor`, `content_text` e hash | Base do texto Markdown |
| `components/ChatPanel.tsx` | Chat com sessões, notas, memória, conceitos e voz | Reusar inteiro, embaixo do visual |
| Conceitos (`lib/concepts-service.ts`) | Um `.md` por conceito, com "Sua formulação" e "Formulação da parceira" | Destino das definições salvas |
| Notas | `rapida`, `literatura`, `elaborada`, `minha-nota` | Destino opcional das respostas |
| Microfone | O chat usa o reconhecimento do próprio navegador, sem chave; a rota Whisper existe no servidor, mas o chat não a usa | Resposta falada |
| Fala | Fila de TTS pela OpenRouter ou OpenAI | Pergunta e definição faladas |
| Guia de Estudo | JSON da LLM em template fixo, sem imagens | Não muda |

Correção de algo dito na conversa: ouvir o Igor **não exige** chave da OpenAI. O
chat já usa o reconhecimento de fala do navegador quando ele existe. No Chrome,
esse áudio pode ser processado por servidores do Google.

## 3. Abordagens

| | Ganha | Perde |
|---|---|---|
| **A. Leitor novo dentro do Zetel** | Texto, janela, visual e chat sabem o trecho exato; Markdown se ajusta à tela | Refaz a interface e mede linhas em dois formatos |
| B. Tudo vira PDF e passa pelo processo do BookTrack | Aparência idêntica e um formato só | Apostila vira foto; corrigir o texto desalinha o roteiro; depende de Python |
| C. BookTrack embutido | Experimento mais rápido | Dois projetos amarrados; ligação frágil com chat e janela |

**Escolhida: A. [Igor]** O valor do BookTrack está no comportamento, e essa
lógica é pequena. O estudo ativo exige que todas as partes conheçam o trecho.

## 4. A tela

```text
+-----------------------------+---------------------------+
| ritmo · navegação · visual · Retomar                    |
+-----------------------------+---------------------------+
| TEXTO                       | VISUAL                    |
| linha                       |   animação / imagem /     |
|=faixa destacada=============|   figura / simulação      |
| +-------------------------+ |  [Animar][Imagem][Definir]|
| | JANELA: pergunta ou     | +---------------------------+
| | definição               | | CHAT                      |
| +-------------------------+ | pergunte ou peça algo     |
| linha                       |                           |
+-----------------------------+---------------------------+
```

- Texto à esquerda, visual à direita e chat embaixo do visual. **[Igor]**
- A janela cobre só o texto. O visual e o chat continuam utilizáveis enquanto ela
  está aberta. [proposta: consultar a animação ajuda a responder]
- O lado direito começa com 60% para o visual e 40% para o chat. O chat pode ser
  recolhido e a divisória pode ser arrastada. [proposta]
- Até 860 px de largura: visual no topo, texto embaixo e chat em folha
  sobreposta. [proposta]
- Entrada: botão **Ler** em cada PDF ou Markdown da aba Fontes, com endereço
  `?view=leitor&file=<id>`. As visões atuais continuam como estão. [proposta]
- Os botões Animar, Imagem e Definir só aparecem na entrega 2.

### 4.1 Comportamento herdado do BookTrack

| Regra | Valor |
|---|---|
| Tempo por linha | `max(0,6 s, palavras × 60 / ppm)`, mais 0,45 s antes de parágrafo novo |
| Ritmo | 100 a 350 ppm, passo 10, padrão 200 |
| Faixa | 1, 3, 5, 7, 9 ou 11 linhas, padrão 3 |
| Rolagem | zona de leitura (padrão), a cada 1/3/5/10 linhas, ou manual |
| Clique numa linha | leva a leitura até ela |
| Posição | salva e restaurada por material |

Atalhos: Espaço pausa; ↑/↓ linha; PgUp/PgDn página ou seção; +/− ritmo; `[`/`]`
zoom; H menu; F tela cheia; R Retomar. Ficam desligados quando o foco está num
campo de texto ou a janela está aberta.

### 4.2 Quando a leitura para

A leitura para, e só volta por ação do Igor, quando:

- uma janela abre;
- ele escreve no chat ou fala com a parceira;
- ele mexe numa simulação;
- a aba do navegador fica oculta.

**[proposta]** Retomar sozinho recriaria a videoaula que anda sem ele.

## 5. A janela de interrupção

### 5.1 Aparência

A janela usa a linguagem visual do Zetel: cantos macios, cor da parceira no
cabeçalho, ícone grande e entrada com movimento curto. O texto atrás fica
esmaecido. O rascunho mostrado na conversa é referência de estrutura; a aparência
final passa por uma validação visual do Igor na entrega 1.

Com `prefers-reduced-motion`, a janela aparece sem deslocamento.

### 5.2 Pergunta

1. A leitura termina o trecho e a janela abre com uma pergunta curta.
2. O Igor responde, escolhe **Não sei** ou **Pular**.
3. A IA avalia a resposta como `acertou`, `parcial` ou `errou`, diz em até três
   frases o que ficou bom e o que faltou, e a janela mostra a definição.
4. Ações: **Continuar**, **Conversar sobre isto** (leva pergunta e resposta ao
   chat), **Salvar conceito** e **Virar nota**.

As perguntas são abertas. [proposta: reconhecer uma alternativa é mais passivo do
que explicar com as próprias palavras]

Se discordar da avaliação, o Igor troca o resultado na própria janela. A troca entra
como novo registro, e vale o mais recente.

Se a IA falhar ou não houver chave, a janela mostra a resposta de referência e o
Igor marca **Acertei**, **Em parte** ou **Errei**. O estudo nunca trava por isso.

### 5.3 Definição

Mostra o conceito, a versão curta e um botão para a longa. Um selo diz a origem:

- **Da fonte:** trecho literal, com página ou seção.
- **Da IA:** formulação gerada, sempre identificada.
- **Sua:** formulação escrita pelo Igor.

Ações: **Continuar**, **Escrever a minha**, **Salvar no Zetel** e **Conversar
sobre isto**.

### 5.4 Frequência

- Regra de produção: ao menos uma interrupção por bloco de ideia. Um bloco é o
  trecho que apresenta ou conclui uma ideia, normalmente de 150 a 400 palavras.
  [proposta: parar por tempo cortaria raciocínios no meio]
- Cada interrupção tem nível `essencial`, `normal` ou `extra`. O controle
  **Menos / Normal / Mais** mostra um, dois ou os três níveis. Padrão: Normal.
- Pular sempre é permitido.
- Saltar pelo texto não dispara as interrupções do caminho. Elas ficam como **não
  vistas**.
- Interrupção já respondida não abre de novo ao reler. Um marcador na margem
  permite reabri-la.

### 5.5 Volta do que ficou em aberto

Um conceito com `errou`, `parcial` ou `não sei` volta uma vez, depois de pelo
menos duas outras interrupções. Se o material acabar antes, volta no fim. A volta
usa a segunda pergunta do conceito, quando o roteiro tem uma, ou repete a
primeira. [proposta]

Depois dessa volta, o conceito continua em aberto no Retomar, sem insistir.

## 6. Retomar

Botão sempre visível no menu. A mesma janela abre sozinha ao entrar num material
que já tem progresso.

1. **Imediato, sem IA:** onde parou, seções lidas, conceitos acertados e em aberto.
2. **Resumir o que vi:** a IA escreve de três a cinco frases sobre o texto lido.
3. **Rever o que ficou em aberto:** abre as perguntas pendentes em sequência.
4. **Continuar leitura.**

O resumo só é gerado por clique, para não gastar a cada abertura. [proposta] Ele
usa apenas texto que a faixa já percorreu, com teto de 24 mil caracteres, dando
prioridade ao mais recente. Se cortar algo, a janela avisa. O último resumo fica
guardado e é reaproveitado enquanto a posição não mudar.

## 7. O roteiro de estudo

### 7.1 Onde fica

```text
<vault>/zetels/<slug>/roteiros/<material>/
  roteiro.json
  cenas/<id>.html        animações e simulações
  imagens/<id>.webp      imagens e figuras recortadas
```

`<material>` é o slug do nome do arquivo de origem. Fica fora de `artefatos/`
porque aquela pasta é regenerável, e o roteiro é trabalho revisado. O app só lê
esta pasta; quem escreve é a sessão de produção.

### 7.2 Formato

```json
{
  "schema": "zetel.roteiro/1",
  "revision": 3,
  "source": { "file": "termo.pdf", "content_hash": "<sha256>" },
  "concepts": [
    {
      "id": "entalpia",
      "name": "Entalpia",
      "aliases": ["H"],
      "definitions": [
        { "origin": "fonte", "short": "…", "at": { "page": 43, "quote": "…" } },
        { "origin": "ia", "short": "…", "long": "…" }
      ]
    }
  ],
  "cues": [
    {
      "id": "v01",
      "type": "visual",
      "start": { "page": 43, "quote": "A pressão constante, o calor" },
      "end": { "page": 44, "quote": "liberam calor para a vizinhança" },
      "kind": "scene",
      "asset": "cenas/v01.html",
      "alt": "Curva de energia dos reagentes aos produtos",
      "purpose": "Mostrar que a variação depende só do início e do fim"
    },
    {
      "id": "q01",
      "type": "question",
      "at": { "page": 43, "quote": "igual à variação de sua entalpia" },
      "level": "essencial",
      "concept": "entalpia",
      "prompt": "Por que o texto precisa dizer \"a pressão constante\"?",
      "expected": ["…", "…"],
      "reference_answer": "…",
      "retry_prompt": "…"
    },
    {
      "id": "d01",
      "type": "definition",
      "at": { "page": 45, "quote": "…" },
      "level": "normal",
      "concept": "calor-latente"
    }
  ]
}
```

`kind` pode ser:

- `scene`: animação ou simulação em HTML. As duas usam o mesmo mecanismo.
- `image`: imagem gerada ou escolhida.
- `figure`: figura recortada do material. Exige `credit` com a página de origem.

### 7.3 Âncora por trecho

Cada item aponta para um **trecho literal** do texto: `page` + `quote` no PDF,
`anchor` + `quote` no Markdown. `occurrence` desfaz empates. O número da linha
nunca é gravado, porque muda com zoom e largura.

- A comparação ignora caixa, espaços repetidos e hifenização de fim de linha. Deve
  reusar a normalização de `verifyPdfSelection` em `lib/focus.ts`.
- O trecho não pode conter fórmula ou código, cujo texto difere entre o Markdown e
  a tela.
- No Markdown sem títulos, o `anchor` pode mudar com a ordem das fontes. Se ele não
  existir, a busca usa o `quote` no arquivo inteiro e só aceita resultado único.
- Item cujo trecho não é encontrado **não aparece**. O leitor mostra "3 itens do
  roteiro perderam o lugar" e o validador aponta quais.

### 7.4 Regras de exibição

- O visual entra quando a faixa alcança a linha de `start`.
- Ele sai na linha seguinte ao `end`. Sem `end`, fica até o próximo visual.
- Dois visuais não podem se sobrepor; o validador recusa.
- Sem visual ativo, o painel mostra só o título da seção. Nem todo trecho precisa de
  visual.
- `question` e `definition` disparam depois que a linha com o fim do trecho é lida.
- Duas interrupções na mesma linha abrem em sequência, na ordem do arquivo.
- Ao saltar no texto, vale o visual ativo na posição de chegada.

### 7.5 Validação

Um validador único atende ao app e ao comando `pnpm roteiro:check <slug>`.

- **Erros que recusam o roteiro:** esquema inválido, `id` repetido, conceito
  inexistente, arquivo fora da pasta ou ausente, visuais sobrepostos.
- **Avisos:** trecho não encontrado, hash da fonte diferente, mais de 600 palavras
  sem interrupção.

Roteiro recusado não impede a leitura. O texto abre sem roteiro, com aviso.

## 8. Arquitetura

### 8.1 Componentes

| Unidade | Responsabilidade |
|---|---|
| `lib/reader-core.ts` | Tempo por linha, faixa e rolagem, portados do BookTrack com seus testes. Puro |
| `lib/study-script.ts` | Tipos, validação, resolução de âncoras e item ativo por posição. Puro |
| `lib/study-script-service.ts` | Lê roteiro e arquivos do vault com proteção de caminho |
| `lib/study-progress-service.ts` | Posição, respostas e pendências no SQLite |
| `lib/study-coach.ts` | Avaliação da resposta e resumo do Retomar pela OpenRouter |
| `components/reader/StudyReader.tsx` | Monta a tela e controla o estado da leitura |
| `components/reader/PdfText.tsx` | Desenha o PDF e devolve linhas medidas |
| `components/reader/MarkdownText.tsx` | Desenha o Markdown e devolve linhas medidas |
| `components/reader/InterruptionWindow.tsx` | Janela de pergunta, definição e Retomar |
| `components/reader/VisualStage.tsx` | Mostra imagem, figura ou cena |

Os dois componentes de texto entregam o mesmo contrato: uma lista de linhas com
caixa, texto, contagem de palavras, início de parágrafo e posição no texto. O
resto do leitor não sabe se o material é PDF ou Markdown.

`PdfText` reaproveita o carregamento do pdf.js de `PdfReader`. A visão atual de PDF
não muda na entrega 1. `ChatPanel` recebe o trecho atual e avisa quando o Igor
começa a escrever ou falar.

### 8.2 Linhas

- **PDF:** itens de texto do pdf.js agrupados por linha de base, na ordem do
  arquivo. PDF com duas colunas e ordem interna ruim pode ler fora de ordem. Nesse
  caso, o Igor usa rolagem manual.
- **Fonte não processada:** o leitor oferece processá-la antes de abrir, pelo fluxo
  atual. É esse passo que grava o texto das páginas e o hash usado pelo roteiro.
- **PDF sem texto:** abre sem faixa, ritmo ou roteiro, com aviso.
- **Markdown:** linhas medidas pelo navegador depois de desenhar o texto e refeitas
  ao mudar largura, zoom ou fonte. A posição de leitura é guardada por palavra, não
  por linha.
- Fórmula, tabela, código e imagem contam como uma linha única, com tempo mínimo de
  4 segundos. [proposta]

### 8.3 Dados

Migration `013_study_reader.sql`:

- `reading_progress`: material, posição (página ou anchor + palavra), trechos lidos,
  último resumo e a posição em que ele foi feito. Uma linha por material.
- `study_answers`: material, item, revisão do roteiro, conceito, resposta, modo
  (`texto` ou `voz`), tentativa (1 ou 2), resultado (`acertou`, `parcial`, `errou`,
  `nao_sei`, `pulou` ou, em definições, `visto`), comentário e data. Só acrescenta.

As duas apagam em cascata com o arquivo ou o Zetel. Ritmo, faixa, zoom, rolagem e
frequência são preferências de tela e ficam em cookie, como na SPEC-008.

### 8.4 Rotas

| Rota | Função |
|---|---|
| `GET /api/zetels/[id]/reader/[fileId]` | Dados do material, roteiro validado, progresso e, em Markdown, o HTML sanitizado por seção |
| `GET .../reader/[fileId]/assets/[...path]` | Cena ou imagem do roteiro |
| `PATCH .../reader/[fileId]/progress` | Salva a posição |
| `POST .../reader/[fileId]/answers` | Avalia e registra resposta, "não sei" ou pulo |
| `POST .../reader/[fileId]/recap` | Gera o resumo do Retomar |
| `POST .../reader/[fileId]/concepts` | Salva a definição confirmada no vault |

O servidor busca o texto da página, a pergunta e a resposta de referência pelo
`id`. O cliente nunca envia esses textos como verdade. O trecho atual mandado ao
chat é conferido contra a página, como já acontece com a seleção de PDF.

### 8.5 Conceitos e definições

Salvar usa `saveConcept` e o mesmo arquivo `conceitos/<slug>.md`:

- a formulação do Igor entra em **Sua formulação**;
- as versões curta e longa entram como **Formulação da parceira** ou, se vieram do
  material, **Formulação da fonte**, com rótulos **Curta** e **Longa**;
- a proveniência ganha o tipo `study_script`, montado no servidor com arquivo,
  página ou anchor, hash e item do roteiro.

Conceito existente recebe nova entrada; nada é sobrescrito. **Virar nota** abre o
cartão de nota atual, com as mesmas exigências de edição e confirmação.

## 9. Regras do projeto e segurança

| Regra | Como fica |
|---|---|
| 1. LLM entrega JSON no Guia | Mantida. No app, a LLM só devolve dados. Cenas em HTML são escritas nas sessões e revisadas pelo Igor |
| 2. Artefatos autocontidos; iframe sem `allow-same-origin` | Mantida para o Guia, o Documento Técnico e cada cena |
| 3. Servidor busca o conteúdo | Mantida (§8.4) |
| 6. Logs sem conteúdo | Só IDs, contagens, modelo e status; nunca pergunta, resposta ou resumo |
| 10. Notas e conceitos com confirmação | Mantida. Respostas ficam no SQLite, como o chat, e só vão ao vault com clique |

- **Cenas:** iframe com `sandbox="allow-scripts"` e a política de
  `lib/artifact-html-headers.ts`, sem acesso à rede. O app aceita mensagens só da
  janela daquele iframe e só os tipos previstos: `zetel:scene-ready` e
  `zetel:scene-interaction`. O app envia `zetel:theme`, `zetel:play` e `zetel:pause`.
- **Risco residual:** uma cena poderia navegar o próprio iframe para fora. Por isso
  só entram cenas produzidas e revisadas nas sessões.
- **Markdown na página do app:** hoje o texto aparece num iframe isolado; aqui ele
  entra na própria página, para permitir medir linhas. Usa a mesma sanitização do
  Documento Técnico, com testes de conteúdo hostil. Essa tarefa é FULL.
- **Assets:** só `.html`, `.png`, `.jpg` e `.webp` dentro da pasta do roteiro. Links
  simbólicos e caminhos com saída são recusados. Imagens conferidas pelos bytes.
- **Texto da fonte e resposta do Igor** entram no prompt como dados delimitados,
  nunca como instrução.

## 10. Entregas

Cada entrega funciona sozinha e termina com validação do Igor.

### Entrega 1: estudar de verdade um material curto

- Leitor de PDF e Markdown com o comportamento de §4.
- Janela de pergunta, definição e Retomar, com respostas digitadas.
- Roteiro, validador, progresso, respostas e salvar conceito.
- Visual e chat à direita.
- Um roteiro real, produzido em sessão, com 10 a 15 páginas, pelo menos um visual
  `scene`, um `figure` e cerca de uma interrupção por bloco. Imagem pode vir de
  arquivo já existente.

**Pronto quando:**

1. O Igor completa o ciclo de §1 no material escolhido.
2. A faixa acompanha as linhas em PDF e em Markdown, inclusive após mudar o zoom.
3. Recarregar a página volta ao mesmo trecho.
4. Sem chave ou sem rede, a leitura e as perguntas continuam, com autoavaliação.
5. Alterar o texto da fonte gera aviso, sem mostrar item no lugar errado.

### Entrega 2: voz e botões de gerar

**Voz.** Cada janela pode ser lida em voz alta, e a resposta pode ser falada. O
texto reconhecido aparece para correção antes de enviar. Reusa a fila de fala e o
microfone do chat; a parte comum sai de `ChatPanel` sem mudar o chat. O modo
**Conversa** emenda fala da pergunta, escuta, avaliação falada e botão Continuar. O
Live do Gemini não entra.

**Botões**, sempre com ícone e nome:

| Botão | Resultado |
|---|---|
| Definir | Versões curta e longa do trecho ou da seleção, com selo **Da IA** |
| Imagem | Uma imagem do trecho, por modelo configurável da OpenRouter |
| Animar | Dados da LLM em um modelo pronto |

Modelos de animação: processo em etapas, fluxo, linha do tempo, comparação e
gráfico de função. Se nenhum servir, o app diz isso e oferece guardar o pedido para
a próxima sessão. [proposta: manter a regra 1 e evitar animação quebrada]

O gerado aparece na hora e só fica preso ao trecho com **Manter**. Os mantidos e os
pedidos ficam em `extras.json`, ao lado do roteiro, com escrita atômica. Assim, uma
nova versão do roteiro não apaga o que o Igor criou. Pedido de animação feito no
chat segue o mesmo caminho.

Imagem mostra o modelo antes do primeiro uso e tem limite diário configurável, no
padrão da busca web. O valor inicial é 10. [proposta]

**A verificar antes de planejar a entrega:** modelos de imagem disponíveis na
OpenRouter, formato da resposta e preço atual.

**Pronto quando:** o Igor faz uma seção inteira falando e cria uma definição, uma
imagem e uma animação que continuam lá ao reabrir.

### Entrega 3: apostila e guia de produção

**Apostila.** Quando o estudo tem várias fontes, uma sessão escreve um Markdown
contínuo, sem repetição. **[Igor: texto novo escrito por IA]**

- Entra como material comum, com `source_kind = 'study_compilation'`.
- Um arquivo lateral `<nome>.fontes.json` liga cada seção às fontes e trechos. O
  leitor mostra **De onde veio** em cada seção.
- O validador recusa seção sem fonte. Conhecimento acrescentado pela IA precisa ser
  marcado no texto.
- A apostila fica fora da busca de trechos do chat, para a IA não citar o próprio
  texto como fonte.
- Divergência entre fontes aparece no texto, não é escondida.

**Guia de produção** em `docs/ROTEIRO_DE_ESTUDO.md`, para Claude ou Codex:

1. Ler o material inteiro e listar conceitos e dependências.
2. Dividir em blocos de ideia.
3. Escrever perguntas e definições antes dos visuais.
4. Escolher visual só onde ele explica melhor do que o texto.
5. Produzir cenas, imagens e simulações, com critérios de qualidade e exemplos.
6. Rodar o validador, assistir no leitor e pedir a revisão do Igor.

**Pronto quando:** uma sessão nova, só com o guia, produz apostila e roteiro
aprovados pelo Igor a partir de três ou mais fontes, com ao menos uma simulação.

## 11. Erros e casos de borda

| Caso | Comportamento |
|---|---|
| Material sem roteiro | Leitor, chat e Retomar funcionam; painel visual explica que não há roteiro |
| Cena não carrega em 5 s | Mostra o texto alternativo e segue |
| Avaliação demora mais de 30 s | Oferece autoavaliação; a resposta digitada não se perde |
| JSON da IA inválido | Tratado como falha da avaliação |
| Falha ao salvar progresso | Aviso discreto e nova tentativa; a leitura segue |
| Dois leitores do mesmo material | Vale a última posição salva; respostas nunca se sobrescrevem |
| Fonte removida | Progresso e respostas saem em cascata; a pasta do roteiro fica no vault |

## 12. Acessibilidade

- Ao abrir, o foco vai para a janela; ao fechar, volta para o texto. Esc equivale a
  Pular. Com resposta já digitada, Esc pede confirmação.
- Tudo funciona por teclado. Resultado da avaliação é anunciado ao leitor de tela.
- Resultado nunca é indicado só por cor.
- Todo visual tem `alt`. Com movimento reduzido, cenas iniciam paradas.

## 13. Testes

- **Unitários:** regras portadas do BookTrack, âncoras (hífen, acento, repetição,
  trecho perdido), item ativo por posição, volta de conceito e validador.
- **Integração:** rotas, isolamento entre Zetels, caminhos maliciosos, HTML hostil,
  avaliação com OpenRouter simulada, proveniência e migration.
- **E2E sem IA real:** ler, ser interrompido, responder, recarregar, retomar e salvar
  conceito, em um PDF e em um Markdown.
- **Manual com o Igor:** ritmo, aparência da janela, qualidade das perguntas e dos
  visuais.
- Chamadas reais à OpenRouter seguem a autorização e o orçamento do `CLAUDE.md`.

## 14. Encaixe no projeto

- **Visão do produto.** A emenda de 2026-10-21 levou a conversa para o ChatGPT. Este
  desenho pede nova emenda em `docs/PRODUCT_VISION.md`: *o estudo ativo com material
  acontece no leitor do Zetel; o ChatGPT continua como opção para conversas livres e
  importação*. A emenda entra com a entrega 1, depois desta aprovação.
- **SPEC-022** (chat sem fontes) está aprovada e não implementada. Ela não conflita,
  mas também altera `ZetelWorkspace`. Recomendação: fazê-la antes ou depois, nunca
  em paralelo.
- **Fluxo formal.** A entrega 1 vira a próxima spec livre em `.agent/specs/`, hoje
  SPEC-023, com tarefas pequenas. As entregas 2 e 3 ganham specs próprias depois da
  validação anterior.
- **Perfis:** migration, rotas de arquivo e Markdown na página são FULL. O restante
  começa em STANDARD.
- **Reversão:** o leitor é uma visão nova. Remover a entrada devolve o app ao estado
  atual; as tabelas novas podem ficar sem uso.

## 15. Riscos

| Risco | Resposta |
|---|---|
| Medir linhas em Markdown com fórmulas e tabelas | Primeira tarefa da entrega 1, com material real, antes da interface |
| Interrupções cansarem | Controle de frequência, pulo livre e ajuste com o uso real |
| Avaliação injusta da IA | Mostrar sempre a referência e permitir corrigir o resultado |
| Produzir roteiro ser lento | Entrega 1 mede o tempo de um material; o guia da entrega 3 usa esse dado |
| `ChatPanel` ser grande e frágil | Só acrescentar trecho e aviso de atividade na entrega 1 |

## 16. Para o Igor confirmar

1. **Material da entrega 1:** qual PDF ou texto curto usar no teste. Pode ser
   escolhido no início da entrega.
2. **"Outras definições que já tínhamos discutido":** os documentos registram a sua
   formulação, a da parceira e a da fonte, além dos quatro tipos de nota. Este
   desenho cobre esses casos e acrescenta curta e longa. Se havia outro tipo, ele
   precisa entrar em §5.3.

O restante, como nomes internos, medidas finas da interface e divisão das tarefas,
fica para o plano.
