---
schema_version: 2
task_id: "001"
axis: engineering-quality
reviewer: claude-subagent-reviewer
review_run_id: "eq-f4d87ba4-d9d4-4a4e-8f4e-ba4de6e4a7bc"
package_id: "pkg_ca83f3de6a9caa4c50c1d6b5"
fixed_point: "fb6d31cf71e716b4f770c765c740ef6bcc0341606aff7efc5200ab609a98cf73"
result: PASS
blocking_findings: 0
reviewed_at: "2026-12-29T20:27:08.000Z"
---

```json
{
  "summary": "Sem bloqueadores. Aderência ao brief: nada faltando; as assinaturas de types/study-reader.ts, lib/reader-core.ts e lib/reader-lines.ts batem com as interfaces; mínimo 0,6 s, pausa 0,45 s, atômico 4 s e linha extra à frente em faixa par estão implementados; nada extra em funcionalidade e nenhuma dependência nova; nada mal entendido. lineSeconds e scrollPlacement equivalem a booktrack/reader/core.js (every passa a ser obrigatório); bandLines prende à unidade em vez de página e capítulo. O agrupamento de PDF fecha linha por hasEOL, como o brief pede. Os arquivos lib/curation-service.ts, lib/study-guide-service.ts e os dois testes deles, presentes no patch, são edições prévias do dono, fora desta tarefa: não foram revisados e não devem entrar no commit dela. Verificação só por leitura; suítes não reexecutadas; comportamento com medidas reais do DOM e do pdf.js não verificado.",
  "findings": [
    {
      "id": "F001",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Teste de sobreposição não distingue menor altura de maior altura",
      "evidence": "tests/unit/reader/reader-lines.test.ts, caso 'junta por sobreposição vertical': as duas caixas têm altura 10, então trocar Math.min por Math.max no limiar de sameRow (lib/reader-lines.ts) continuaria passando.",
      "recommendation": "Acrescentar um par com alturas diferentes, por exemplo {top 0, height 20} e {top 14, height 10}, que deve virar uma linha só.",
      "location": {
        "file": "tests/unit/reader/reader-lines.test.ts",
        "line": 11,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F002",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Palavra partida entre itens do pdf.js não tem teste",
      "evidence": "groupPdfItems concatena item.str sem separador para não partir palavras (lib/reader-lines.ts), mas todos os itens do teste separam palavras com item de espaço ou linha própria; juntar com espaço passaria nos testes e inflaria words e wordStart.",
      "recommendation": "Acrescentar item('pala', 0, {hasEOL: false}) seguido de item('vra', 0) e esperar words 1.",
      "location": {
        "file": "tests/unit/reader/reader-lines.test.ts",
        "line": 39,
        "not_applicable_reason": null
      }
    }
  ]
}
```
