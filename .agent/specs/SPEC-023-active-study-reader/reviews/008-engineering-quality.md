---
schema_version: 2
task_id: "008"
axis: engineering-quality
reviewer: claude-subagent-reviewer
review_run_id: "eq-e57692e2-9058-42a8-bfb5-20f9771c6f97"
package_id: "pkg_52be2a07d5a03eea14731718"
fixed_point: "00d99b2f1a98d0f6c8ea3018672f805e09eb744e80c2e9fa8eeece5b87644516"
result: PASS
blocking_findings: 0
reviewed_at: "2026-12-30T18:01:40Z"
---

```json
{
  "summary": "Sem bloqueadores. Concorrência: entre a conferência do arquivo e a gravação ou o registro no Map não há await; clique duplo gera uma chamada e uma linha, o segundo texto recebe a linha do primeiro, a entrada sai em finally e arquivo removido no meio não grava. O Map é por processo, limite declarado e aceitável em app local. pendingRetry: o desvio do texto literal do brief está certo, porque o §5.5 manda voltar uma vez e sem insistir, e os testes nomeados continuam atendidos; pela regra literal, uma volta pulada se repetiria. Consequência aceita: erro novo num conceito que já voltou não volta de novo. Confiança: conceito, revisão, pergunta e referência saem do roteiro; trecho e resposta não fecham o próprio bloco; logs e erros sem conteúdo. request.json() lê o corpo inteiro antes do limite de 4.000, como a rota de progresso; limite do Next não verificado. passageOf: Markdown é unido com linha em branco e o PDF normaliza CRLF; página de PDF sem linha em branco usa a janela de 2.000 caracteres, que sempre contém o item. Tempo de 30 s cobre também a leitura do corpo da resposta. study-flow só tem import type, seguro no navegador. Tarefa 9: o contrato serve; o GET não traz reference, mas skip num item já respondido devolve linha e referência sem gravar; o GET 409 não traz answers. Verificado por sondas próprias: pendingRetry, cortes, extractJson e tempo de sanitizeSourceText. O resto foi por leitura do código e dos testes. Não verificado: qualidade do prompt com modelo real. As suítes não foram repetidas; o pacote registra PASS. As mudanças do dono em curation-service e study-guide-service não foram avaliadas.",
  "findings": [
    {
      "id": "F001",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Item que saiu do roteiro prende a volta de todos os conceitos seguintes",
      "evidence": "pendingRetry só recebe respostas e devolve sempre o primeiro conceito pronto. Sonda: com 'gone:a:1:errou' seguido de 'q2:b:1:errou', devolve 'gone'. Se uma revisão do roteiro removeu ou perdeu o item 'gone', o POST responde 404, nenhuma linha de tentativa 2 é gravada e a função continua devolvendo 'gone'; o conceito b nunca volta. A assinatura é a do brief, então a proteção cabe a quem chama.",
      "recommendation": "Na tarefa 9, passar a pendingRetry só respostas cujo cueId ainda existe em script.cues, com um teste; ou documentar essa exigência na função.",
      "location": {
        "file": "lib/study-flow.ts",
        "line": 46,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F002",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "correct aceita item pulado e fecha a tentativa sem resposta",
      "evidence": "Por leitura: latest(attempt) devolve também a linha 'pulou', e correct grava acertou, parcial ou errou com answer nulo. Depois disso settled() considera a tentativa respondida, e answer passa a devolver essa linha: a pessoa não consegue mais responder a pergunta que pulou. A tela prevista não oferece a troca em item pulado, mas a rota é quem garante a regra. Não há teste para o caso.",
      "recommendation": "Tratar row.result === 'pulou' como sem resposta para corrigir (409) e cobrir em teste.",
      "location": {
        "file": "app/api/zetels/[id]/reader/[fileId]/answers/route.ts",
        "line": 91,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F003",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "A troca de resultado perde o modo da resposta original",
      "evidence": "Por leitura: a linha nova copia texto e comentário da anterior, mas mode vem do pedido, com padrão 'texto'. Uma resposta por voz corrigida sem mode fica gravada como texto. O cliente não tem como acertar depois de recarregar, porque StudyAnswer não traz mode. Hoje não há efeito visível; passa a importar com a voz, na entrega 2.",
      "recommendation": "Em correct, ler mode da linha original no banco e ignorar o do pedido.",
      "location": {
        "file": "app/api/zetels/[id]/reader/[fileId]/answers/route.ts",
        "line": 93,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F004",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Cortes por unidade UTF-16 podem partir um caractere",
      "evidence": "O início do trecho (end - 2.000), o fim do trecho e o corte do comentário em 600 usam índices UTF-16. Sonda: um comentário com emoji na posição 599 volta do SQLite com caracteres de substituição no fim. No trecho, sobra um surrogate isolado no JSON enviado; se o provedor o recusar (não verificado), aquele item cai sempre na autoavaliação. Letras matemáticas de PDF, como o x itálico, ocupam duas unidades.",
      "recommendation": "Aplicar toWellFormed() ou descartar o surrogate solto nas pontas, no trecho e no comentário.",
      "location": {
        "file": "app/api/zetels/[id]/reader/[fileId]/answers/route.ts",
        "line": 45,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F005",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Comentário com bloco de código derruba uma avaliação válida",
      "evidence": "Sonda: extractJson lança SyntaxError quando o JSON é válido mas o comentário contém uma cerca de três crases, porque a expressão extrai o miolo da cerca antes de tentar o JSON inteiro. O efeito é cair na autoavaliação, sem perda. O defeito já existia na função reutilizada.",
      "recommendation": "Pedir no prompt comentário sem Markdown, ou tentar JSON.parse do texto inteiro primeiro.",
      "location": {
        "file": "lib/study-coach.ts",
        "line": 54,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F006",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Trocar tarde o resultado reinicia a espera de duas interrupções",
      "evidence": "Sonda: q1 errou, q2 e q3 respondidas devolve q1; se depois q1 é trocada de errou para parcial, devolve null até haver duas interrupções novas. É a leitura literal de 'depois dela', e o fim do material ainda traz o conceito, então só atrasa.",
      "recommendation": "Opcional: contar a espera a partir da primeira resposta não pulada do item.",
      "location": {
        "file": "lib/study-flow.ts",
        "line": 50,
        "not_applicable_reason": null
      }
    }
  ]
}
```
