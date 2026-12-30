---
schema_version: 2
task_id: "005"
axis: spec-compliance
reviewer: claude-subagent-reviewer
review_run_id: "spec-005-20261230T162659Z"
package_id: "pkg_f45d70b0c41fd7b60f9ddbae"
fixed_point: "07beb8b66fb7edae7eace7766c2b6d670dd83e69a76dbd4482ccb7caefc2c9ca"
result: PASS
blocking_findings: 0
reviewed_at: "2026-12-30T16:26:59Z"
---

```json
{
  "summary": "Atende ao brief. Schema da migration 013 idêntico (tabelas, CHECKs, índice); assinaturas; PATCH 204; `progress` no GET (200 e 409); todos os 400 listados; gatilhos de gravação (5 s se mudou, pausa, troca de unidade, pagehide com keepalive); só relógio e ↓ entram em `read`; os dois textos exatos; todos os testes dos passos 1 e 4; rota nova com runtime nodejs, posse por zetel_id, 404 genérico e logs só com IDs/contagem. Sem dependência nova, sem bloqueios. Gates aceitos pela evidência do pacote; nada foi reexecutado e a análise é por leitura. Desvios do implementador julgados: (1) aviso extra: aceitável (F003); (2) texto mudado com a mesma palavra sem aviso: conforme o passo 3 (F002); (3) corrida do `next dev` na primeira compilação: só de desenvolvimento, aceito; (4) log `aborted` do Next: sem conteúdo, aceito; (5) seção de outro Markdown: F001; (6) build e coverage: constam PASS na evidência. Outros: `mergeReadRanges`/`coverage` moraram em lib/reader-core.ts (reexportados pelo serviço, assinaturas iguais); o hook, reader.css e reader-route.test.ts estão fora de \"Files\" mas são necessários; o E2E existente passou a criar um estudo por teste sem perder asserções; o E2E novo não teve execução RED (desvio de processo, declarado). O aviso de PDF sem texto já existia; o que há de novo é só a posição no 409. O commit do passo 5 ainda está pendente. Alterações do dono em curation/study-guide ignoradas.",
  "findings": [
    {
      "id": "F001",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Unidade de outro Markdown do mesmo Zetel é aceita em vez de 400",
      "evidence": "A rota confere a seção só por zetel_id + anchor (`SELECT 1 FROM zetel_pages WHERE zetel_id = ? AND anchor = ?`), sem o arquivo; o brief pede 400 para unidade inexistente. Alcance: só cliente forjado ou defeituoso; na próxima abertura aparece o aviso de material mudado. Marcado com `shortcut:`.",
      "recommendation": "Aceitar e registrar no handoff, ou conferir contra as unidades do arquivo.",
      "location": {
        "file": "app/api/zetels/[id]/reader/[fileId]/progress/route.ts",
        "line": 24,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F002",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Fonte alterada sem sumir a unidade não abre no começo nem avisa",
      "evidence": "openingPosition só recomeça quando `unit` não existe; se o texto mudou e a palavra ainda existe (ou o anchor posicional `pagina-N` foi reaproveitado), abre na posição antiga sem aviso. Cumpre o passo 3 do brief (\"posição com unidade inexistente\"), mas é mais estreito que o critério \"Fonte alterada abre no começo com aviso\" e o Review Focus 4; o schema fixado não tem hash para detectar.",
      "recommendation": "Levar ao dono: aceitar a leitura do passo 3 ou abrir tarefa com coluna de hash.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 59,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F003",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Aviso não previsto quando a palavra guardada deixou de existir",
      "evidence": "\"O material mudou; continuei do fim deste trecho\" não está no brief nem no design. É pequeno, verdadeiro onde o texto do brief seria falso, e coberto por E2E.",
      "recommendation": "Confirmar o texto com o dono; manter.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 383,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F004",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Voltar de unidade com ↑ grava palavra 0 antes de medir as linhas",
      "evidence": "Com pos.word = Infinity e a unidade nova ainda sem linhas, `word` vale 0; o efeito de troca de unidade grava {unidade nova, 0}. A posição certa (última linha) só vai na próxima pausa, tique de 5 s ou pagehide; uma falha ou recarga antes disso deixa o começo da página. Análise por leitura, não reproduzido.",
      "recommendation": "Passar `unit: null` (ou adiar a gravação) enquanto pos.word não for finito e não houver linhas.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 180,
        "not_applicable_reason": null
      }
    }
  ]
}
```
