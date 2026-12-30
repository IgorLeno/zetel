---
schema_version: 2
task_id: "006"
axis: engineering-quality
reviewer: claude-subagent-reviewer
review_run_id: "eq-495d8822-252c-47b7-af2f-157de1812945"
package_id: "pkg_0c1a25c0b307edb9aa8248da"
fixed_point: "9c25e704d1ae49dd9dabfda56746ee093c0995c6b585894291209be47bf2f396"
result: PASS
blocking_findings: 0
reviewed_at: "2026-12-30T17:02:11Z"
---

```json
{
  "summary": "Sem bloqueadores. As correções de F001, F002 e F004 estão certas e não trouxeram regressão nas linhas alteradas; F003 fica como limite conhecido. Revisão restrita à diferença entre este pacote e o anterior, com os arquivos atuais iguais aos hashes do pacote. Verificado por sondas próprias: erros em massa, tempos, igualdade da contagem de palavras e U+2011. O teto de definições foi conferido por leitura do código e do teste. Não verificados: a resposta HTTP do GET com o roteiro de erros em massa e o comando no banco real do dono. As suítes não foram repetidas; as evidências do pacote registram PASS. As mudanças em curation-service e study-guide-service são do dono e não foram avaliadas.",
  "findings": [
    {
      "id": "F001",
      "severity": "BLOCKING",
      "status": "RESOLVED",
      "title": "loadScript lançava RangeError com um roteiro cheio de erros",
      "evidence": "O retorno agora monta o objeto sem espalhar a lista, e FieldReader.fail para em 100 mensagens. A mesma sonda que lançava, com 140 mil a 960 mil definições inválidas (até 1,95 MB), devolve invalid com 100 erros, em 49 ms no maior caso. Há teste de integração com 400 mil.",
      "recommendation": "Nenhuma ação.",
      "location": {
        "file": "lib/study-script-service.ts",
        "line": 66,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F002",
      "severity": "MINOR",
      "status": "RESOLVED",
      "title": "O trabalho por roteiro não tinha teto total",
      "evidence": "O teto de 2.000 definições vale para o roteiro inteiro e tem teste nos dois lados do limite. Palavras contadas uma vez por unidade. Nas sondas: 2.000 itens numa unidade de 200 mil caracteres, de 6,7 s para 0,4 s; 100 itens em 2 milhões, de 6,4 s para 0,8 s; 2.000 definições com anchor inexistente em 840 mil caracteres, 0,2 s. A contagem é igual à anterior: 3.000 textos aleatórios, 2.049 avisos comparados, nenhuma diferença. Manter o mínimo do quote antes da normalização é aceitável: com o teto, o caso `a-------` leva 0,1 s.",
      "recommendation": "Nenhuma ação.",
      "location": {
        "file": "lib/study-script.ts",
        "line": 386,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F003",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Duas fontes com o mesmo nome base disputam a mesma pasta de roteiro",
      "evidence": "a.pdf e a.md levam a roteiros/a/, e a fonte que não está em source.file aparece com roteiro inválido. Decorre do brief e foi aceito como limite conhecido. O registro foi achado só no relato da tarefa; nos handoffs da SPEC ainda não aparece.",
      "recommendation": "Incluir o limite no handoff ao fechar a sessão.",
      "location": {
        "file": "lib/study-script.ts",
        "line": 319,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F004",
      "severity": "NIT",
      "status": "RESOLVED",
      "title": "O hífen U+2011 não era ignorado na comparação",
      "evidence": "Incluído só em quoteForm, com teste; a sonda agora acha o trecho com os offsets certos. comparisonForm e a seleção do chat não mudaram.",
      "recommendation": "Nenhuma ação.",
      "location": {
        "file": "lib/text-match.ts",
        "line": 40,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F005",
      "severity": "NIT",
      "status": "OPEN",
      "title": "A lista cortada em 100 erros não avisa que foi cortada",
      "evidence": "Por leitura: roteiro:check imprime as mensagens guardadas e errorCount fica em 100, sem indicar que há mais. Quem corrigir as 100 vê as demais na execução seguinte.",
      "recommendation": "Opcional: no comando, avisar quando a lista chega ao teto.",
      "location": {
        "file": "lib/study-script.ts",
        "line": 102,
        "not_applicable_reason": null
      }
    }
  ]
}
```
