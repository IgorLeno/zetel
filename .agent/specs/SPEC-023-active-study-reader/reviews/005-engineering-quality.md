---
schema_version: 2
task_id: "005"
axis: engineering-quality
reviewer: claude-subagent-reviewer
review_run_id: "eq-9b67e24e-bdca-4e5c-8481-0bc722bffb14"
package_id: "pkg_a9fd2c17bc4aa402ef51c1c6"
fixed_point: "07beb8b66fb7edae7eace7766c2b6d670dd83e69a76dbd4482ccb7caefc2c9ca"
result: PASS
blocking_findings: 0
reviewed_at: "2026-12-30T16:29:12Z"
---

```json
{
  "summary": "Sem bloqueadores. Migration 013: só cria tabelas e índice, roda em transação e é idempotente; foreign_keys fica ligado no singleton, removeFile e purgeZetel usam DELETE e a cascata vale; lixeira preserva o progresso, e reenviar o mesmo arquivo cria outro id, sem progresso. Hook: exercitado no Chromium em StrictMode com fetch simulado. Abrir e sair sem ler não gravou; pagehide e unmount com gravação em voo terminaram na posição nova; 11 s de falha geraram 2 tentativas, e a seguinte levou os trechos. Rota: posse, lixeira, tipos, frações e chaves como __proto__ são recusados pela consulta de unidade. Restauração: por leitura, palavra guardada, Infinity, zoom, página de PDF carregando e resposta atrasada estão corretos. Relógio: moveLine antes de pause marca a última linha e não muda de unidade no fim; saltos não marcam. As frações ficam entre 0 e 1 porque toda linha tem ao menos uma palavra. maxRetries do Playwright só repete ECONNRESET, nunca resposta HTTP, e a chamada é a preparação do vault; não esconde defeito do leitor. O uncaughtException aborted do Next só é registrado, o processo segue. Não verificados: retorno por bfcache em navegador real, Firefox, Safari e o banco real do dono. As suítes não foram repetidas. Além do pacote, foram lidos o repositório, o brief, o desenho e o relato. As mudanças em curation-service e study-guide-service são do dono e não foram avaliadas. O servidor em uso precisa ser reiniciado para aplicar a migration.",
  "findings": [
    {
      "id": "F001",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Um trecho recusado com 400 impede todas as gravações seguintes até recarregar",
      "evidence": "Em qualquer falha os trechos ficam em `sent` e voltam em toda gravação. A rota recusa o corpo inteiro se uma unidade de `read` não existe mais. Reproduzido com o hook real no Chromium e um fetch simulado com a mesma regra: a unidade a some com um trecho pendente, a leitura passa para b e depois c, ambas válidas, e as cinco gravações deram 400, inclusive a de pagehide; nada foi guardado. Precisa que a fonte aberta seja editada e reprocessada em outra aba; o aviso de falha aparece e recarregar resolve, por isso não bloqueia. O que se leu desde então se perde.",
      "recommendation": "Em resposta 400, descartar `sent` (repetir o mesmo corpo não adianta) e manter a repetição só para falha de rede e 5xx. Cobrir com um caso: 400 em uma unidade, avançar para outra válida, 204.",
      "location": {
        "file": "components/reader/hooks/useReadingProgress.ts",
        "line": 62,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F002",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Os testes de pausa e de saída por dentro do app passam sem essas gravações",
      "evidence": "Por leitura, sem mutação executada. O teste de pausa aceita qualquer PATCH dentro do prazo padrão; sem o efeito de `playing`, o intervalo de 5 s mandaria a mesma posição e o teste passaria. No teste de sair pelo link, cada PageDown já grava pela troca de unidade, então a gravação do unmount não tem nada próprio para levar. O hook não tem teste isolado.",
      "recommendation": "Na pausa, exigir a resposta em bem menos de 5 s, contando que o intervalo não tenha disparado. Na saída, apertar ArrowDown logo antes de clicar no link e conferir a palavra guardada.",
      "location": {
        "file": "e2e/curator/reader.spec.ts",
        "line": 647,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F003",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Voltar à posição já guardada com outra gravação em voo não agenda a correção",
      "evidence": "Com a em `stored` e b em voo, voltar para a sai no teste `place === s.stored` antes de marcar `again`. Se o leitor fecha antes da resposta, o servidor fica em b. Reproduzido no hook com resposta de 100 ms: guardado [b,0], esperado [a,0]. Com a tela aberta, o intervalo seguinte corrige. A janela é a duração de um PATCH local.",
      "recommendation": "Só tratar como igual quando não há gravação em voo: `!s.sending && place === s.stored && !all.length`.",
      "location": {
        "file": "components/reader/hooks/useReadingProgress.ts",
        "line": 36,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F004",
      "severity": "NIT",
      "status": "OPEN",
      "title": "O JSON guardado não tem teto nem limpeza de unidades antigas",
      "evidence": "MAX_RANGES limita cada pedido, não o total somado, e `request.json()` lê o corpo sem limite de tamanho. O cliente normal fica limitado pelas linhas de cada unidade. Seções que somem ao reprocessar continuam em `read`, e as frações antigas de uma seção reescrita com o mesmo anchor contam para o texto novo.",
      "recommendation": "Aceitável no uso local. Antes de usar `coverage` em decisão de estudo, descartar unidades inexistentes na gravação e decidir o que fazer com texto alterado.",
      "location": {
        "file": "lib/study-progress-service.ts",
        "line": 43,
        "not_applicable_reason": null
      }
    }
  ]
}
```
