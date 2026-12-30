---
schema_version: 2
task_id: "004"
axis: engineering-quality
reviewer: claude-subagent-reviewer
review_run_id: "eq-a63e90a9-5775-4bcd-8ca3-e08b10db815b"
package_id: "pkg_b3398913fa4338e55a922886"
fixed_point: "4cdef8e59f5a448b0d2393231435da92fe7217db05e54d9458e428ba300c943c"
result: PASS
blocking_findings: 0
reviewed_at: "2026-12-30T14:43:58Z"
---

```json
{
  "summary": "Sem bloqueadores. Corridas, espera de 4 s, zoom, largura e worker foram conferidos por leitura e em uma cópia isolada com build de produção (porta 3017, dados temporários, já removida). Em 15 rodadas aleatórias de troca rápida de página, zoom e largura, canvas, data-lines e linha marcada coincidiram com a página atual, com um só canvas no DOM. Em páginas vazias seguidas, cada uma esperou cerca de 4 s e avançou uma vez; pausar durante a espera parou a leitura, e a última página vazia pausou. O worker carregou no build de produção no leitor e em ?view=pdf. Sair de um PDF pesado (6 momentos) e abrir outro funcionou. Os seis desvios do relato são aceitáveis: o topo com 0,8 da altura cobriu a tinta também com maiúsculas acentuadas; o desvio 5 fica incompleto em colunas desalinhadas (F001). As mudanças compartilhadas preservam o Markdown por leitura do código e pelos E2E já registrados. Não verificados: Firefox, Safari, leitor de tela real, troca entre monitores e PDFs reais do dono. As suítes não foram repetidas. Além do pacote, foram lidos os arquivos citados do repositório, o brief e o desenho.",
  "findings": [
    {
      "id": "F001",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Clique entre linhas de uma coluna pode levar a leitura para a outra coluna",
      "evidence": "goToPoint compara primeiro a distância vertical e só usa a horizontal no empate exato. Se as linhas das colunas não estão na mesma altura, o ponto entre duas linhas da coluna direita cai dentro da caixa de uma linha da esquerda (dy = 0) e ela vence. Medido no Chrome com um PDF de duas colunas defasadas em 8 pt (corpo 12, entrelinha 16): 16 de 68 cliques sobre a coluna direita foram para a esquerda. O E2E de colunas usa linhas alinhadas e clica no meio da linha, por isso não vê o caso.",
      "recommendation": "No PDF, preferir as linhas cuja largura contém o x do clique e só então escolher a mais próxima na altura; acrescentar ao E2E colunas defasadas e um clique no vão entre linhas.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 167,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F002",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Falha passageira ao abrir o PDF só se resolve recarregando a página",
      "evidence": "A promessa do documento é criada uma vez por url e fica rejeitada. Reproduzido: resposta 500 na rota do PDF, rota restaurada, e zoom, PgDn e PgUp continuam mostrando o aviso, sem canvas. O texto sugere tentar outra página, o que não ajuda quando foi o documento que falhou. O carregamento da fonte, no mesmo componente, já tem Tentar de novo. O relato do implementador reconhece a falta do botão.",
      "recommendation": "Oferecer Tentar de novo no aviso, remontando PdfText por key, ou recriar a tarefa de carga na próxima tentativa.",
      "location": {
        "file": "components/reader/PdfText.tsx",
        "line": 44,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F003",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "O E2E de PDF não confere a posição da faixa, só a da linha",
      "evidence": "expectOnInk mede apenas reader-line. Para reader-band há toBeVisible e, no teste de colunas, altura menor que 100. A faixa tem conta própria (bandTop, bandBottom e o filtro de vizinhas), então um deslocamento dela passaria, embora o passo 1 da tarefa peça que a faixa cubra a primeira linha. Hoje está correta: na sonda, com 40 linhas e k = 10, ela cobriu exatamente as linhas 9, 10 e 11.",
      "recommendation": "Em expectOnInk, verificar também que a caixa de reader-band contém a tinta de k e das vizinhas esperadas.",
      "location": {
        "file": "e2e/curator/reader.spec.ts",
        "line": 400,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F004",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Resultado tardio e pausa durante a espera vazia não têm teste que os force",
      "evidence": "O teste de virar rápido aperta PgDn duas vezes sem atrasar a primeira página, então pode passar mesmo sem a proteção live de PdfText. O teste da espera vazia não pausa no meio dos 4 s. A sonda desta revisão mostrou os dois comportamentos corretos.",
      "recommendation": "Pausar na página vazia e conferir que data-unit não muda após 5 s; se for simples, atrasar a primeira página no teste de troca rápida.",
      "location": {
        "file": "e2e/curator/reader.spec.ts",
        "line": 455,
        "not_applicable_reason": null
      }
    }
  ]
}
```
