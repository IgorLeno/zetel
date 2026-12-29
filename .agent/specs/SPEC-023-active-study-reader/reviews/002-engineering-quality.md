---
schema_version: 2
task_id: "002"
axis: engineering-quality
reviewer: claude-subagent-quality-reviewer
review_run_id: "eq-a66b2052-4ec4-4bad-884a-6e2ce40ac0fa"
package_id: "pkg_1482b390fd366883daabc2db"
fixed_point: "eb00ffd781616b1d0a97b8527a13400bf262afac274d4ab49bb2148132eb11d8"
result: PASS
blocking_findings: 0
reviewed_at: "2026-12-29T20:47:33Z"
---

```json
{
  "summary": "Sem bloqueadores. Nenhum vetor testado executou script: HTML cru, javascript:, data:, iframe, style, SVG e comandos KaTeX de classe, estilo e link foram neutralizados, e o sanitize é o último passo antes de serializar. A rota de imagens recusa travessia, symlink, diretório e tipo falso; resolveArquivo preserva o comportamento da rota de PDF. O casamento de unidades compara hash do arquivo, anchor e hash de cada página. Ponto principal: fórmula com link pode cobrir a interface se a tela da próxima tarefa não recortar o contêiner (F001). Além do pacote, foram lidos os arquivos citados do repositório e rodados scripts descartáveis; as suítes não foram repetidas.",
  "findings": [
    {
      "id": "F001",
      "severity": "MAJOR",
      "status": "OPEN",
      "title": "Fórmula hostil gera caixa clicável de tamanho arbitrário, capaz de cobrir a interface se a tela não recortar",
      "evidence": "Executado contra pageNodesToHtml: [$\\rule[-500em]{2000em}{1000em}$](https://evil.example) devolve um <a href> contendo span.mord.rule com border-right-width:2000em, border-top-width:1000em e bottom:-500em; \\kern{-80em} e \\raisebox{50em} também sobrevivem, com texto e cor de fundo à escolha do autor. rehypeKatex roda sem maxSize (linha 359) e lib/sanitize.ts:49 libera style em span. Antes isso ficava no iframe do Documento Técnico; agora html é destinado a dangerouslySetInnerHTML na origem do app. Não executa script e position:fixed/htmlStyle/htmlClass foram recusados. Não há consumidor neste diff, e o plano da tela (tarefa 3) não menciona recorte. O efeito visual não foi reproduzido em navegador.",
      "recommendation": "Antes de a tarefa 3 inserir o html, exigir no contêiner do leitor contain: paint (ou position: relative com overflow recortado) e um E2E com essa fórmula provando que o clique fora do contêiner não atinge o link. maxSize só no caminho do leitor é defesa adicional, não substitui o recorte: \\kern repetido acumula.",
      "location": {
        "file": "lib/render-service.ts",
        "line": 359,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F002",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "ids de heading sem prefixo entram no documento do app",
      "evidence": "O clobber de id foi removido para o iframe. Executado: \"# __next\" vira <h1 id=\"__next\"> e \"## Config\" vira id=\"config\"; como cada unidade cria um rehype-slug novo, headings iguais em unidades diferentes repetem o id. No DOM do app isso permite colidir com ids da interface e criar propriedades nomeadas em window. Não encontrei uso explorável concreto.",
      "recommendation": "No caminho do leitor, prefixar ou remover os ids dos headings; a unidade já é identificada por unit. Manter o Documento Técnico como está.",
      "location": {
        "file": "lib/sanitize.ts",
        "line": 42,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F003",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "needs_processing cobre casos que processar não resolve",
      "evidence": "PDF com extraction_status failed (linha 176) e Markdown anterior ausente do disco (linha 109) devolvem needs_processing. O plano da tela oferece Processar agora para esse estado: no primeiro caso a extração volta a falhar, no segundo processZetel lança porque um arquivo não foi encontrado (lib/ingestao-service.ts:664). O usuário fica em ciclo, sem saber a causa.",
      "recommendation": "Na tela, mostrar a falha depois de uma tentativa em vez de oferecer o botão de novo; ou distinguir a extração com falha na resposta 409.",
      "location": {
        "file": "lib/reader-source.ts",
        "line": 176,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F004",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Exceção na conversão vira 500 sem corpo",
      "evidence": "loadReaderSource não tem tratamento de exceção na rota. Executado: 1500 níveis de citação passam por parseMarkdownForSegmentation e segmentFile, mas pageNodesToHtml lança RangeError (Maximum call stack size exceeded). listPages também lança se o Zetel for para a lixeira durante os awaits. As mensagens observadas não contêm caminho nem nome de arquivo; o efeito é um 500 sem JSON que a tela possa mostrar.",
      "recommendation": "Envolver a chamada em try/catch, registrar só zetelId, fileId e status, e responder 500 com o erro genérico em JSON.",
      "location": {
        "file": "app/api/zetels/[id]/reader/[fileId]/route.ts",
        "line": 17,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F005",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Testes não cobrem Markdown com PDF no mesmo Zetel nem mudança em arquivo anterior",
      "evidence": "Todo carregamento de Markdown nos testes ocorre em Zetel sem PDF: remover o filtro isPdfFilename de lib/reader-source.ts:100 não derrubaria nenhum caso, embora quebrasse start e os anchors pagina-N. Também não há caso com o primeiro Markdown alterado ou apagado enquanto o segundo é aberto. Por leitura, o código atual trata esses casos corretamente.",
      "recommendation": "Acrescentar um caso com md, pdf, md (o segundo md sem heading) comparando com zetel_pages, e um com o primeiro md alterado para ter mais uma seção e depois apagado.",
      "location": {
        "file": "tests/integration/reader/reader-source.test.ts",
        "line": 73,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F006",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Aviso do KaTeX escreve caractere da fonte no console do servidor",
      "evidence": "Executado: $senha é segredo$ produz console.warn com o caractere acentuado literal. O padrão strict warn já existia, mas agora dispara a cada abertura de material, fora do logger. Só um caractere por aviso, não o texto.",
      "recommendation": "Passar strict: ignore ao rehypeKatex se o HTML do Documento Técnico permanecer idêntico.",
      "location": {
        "file": "lib/render-service.ts",
        "line": 359,
        "not_applicable_reason": null
      }
    }
  ]
}
```
