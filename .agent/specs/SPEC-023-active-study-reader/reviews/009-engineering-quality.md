---
schema_version: 2
task_id: "009"
axis: engineering-quality
reviewer: claude-subagent-reviewer
review_run_id: "eq-1c4a1c8d-1a7e-4b2e-9b79-2ca7da35c696"
package_id: "pkg_38f791518bf9f533887311b9"
fixed_point: "310704e56bb96faebd2aff46528056dd3121d76b59bef03336351f98a5a68990"
result: PASS
blocking_findings: 0
reviewed_at: "2026-12-30T18:57:47Z"
---

```json
{
  "summary": "Sem bloqueadores. Disparo: só relógio e seta para baixo chegam a readLine; saltos, cliques e seta para cima não. A guarda por ref segura teclas repetidas, readAt impede reler a mesma posição e opened impede reabrir na visita mesmo com POST perdido; última linha, troca de unidade e fila de dois itens conferem. Relógio: toda parada passa por pause(), nada conta com a janela aberta e a posição é salva ao pausar. Foco: entra na janela, não prende, vai para Continuar leitura ou para o texto ao fechar; atalhos desligados; Esc vale dentro da janela. Referência e ideias esperadas não vão ao cliente antes de responder: o tipo do roteiro as omite e a rota só as devolve no POST. Marcadores e esmaecimento ficam fora do elemento medido; zoom e largura nova reposicionam a janela; useKeyboardInset remove os ouvintes e zera o recuo. Decisões do implementador aceitas: Continuar sempre liga o relógio, marcadores seguem a frequência, referência com selo Da IA, visual menor no celular. A ressalva de até recarregar é ampliada em F004. Verificado: leitura do código e dos testes, 48 capturas em folhas reduzidas, sonda de pendingRetry e hashes do pacote iguais aos da árvore. Não verificado: leitor de tela, teclado de celular real, execução no navegador; as suítes não foram repetidas. O ECONNRESET do log de E2E não foi investigado. As mudanças do dono em curation-service e study-guide-service não foram avaliadas. Para comparar com o contrato foram lidos também a rota de respostas, study-coach e reader-core, fora do pacote.",
  "findings": [
    {
      "id": "F001",
      "severity": "MAJOR",
      "status": "OPEN",
      "title": "Marcador \"respondida\" abre pergunta em branco depois que a volta foi pulada",
      "evidence": "Por leitura: openMarker usa a tentativa 2 sempre que existe uma linha dela, inclusive \"pulou\". Com q1:1:errou e q1:2:pulou, CueMarkers (linhas 25 e 26) escolhe a linha não pulada e anuncia \"respondida, Errou\", com marcador cheio; o clique abre a tentativa 2 com row \"pulou\", que QuestionCard trata como pergunta sem resposta. Resultado, comentário, referência e o texto da primeira resposta ficam inacessíveis até responder a segunda pergunta. O brief pede que reabrir uma respondida mostre o resultado. Nada se perde no banco. Nenhum E2E reabre o marcador nesse estado; o teste do fim do material pula as duas voltas e para aí.",
      "recommendation": "Em openMarker, escolher a tentativa pela mesma regra do marcador: última linha não pulada do item; sem ela, a pulada. Manter a preferência pelo rascunho. Acrescentar ao E2E do fim do material a reabertura pelo marcador.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 322,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F002",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Filtrar todas as respostas de itens removidos faz voltar conceito já encerrado",
      "evidence": "knownAnswers descarta qualquer linha cujo item saiu do roteiro, não só a que deixou o conceito em aberto. Sonda com pendingRetry no fim: a1 errou e depois a2 (mesmo conceito) acertou devolve null; sem as linhas de a2 devolve a1. Também: a volta gravada em a2 devolve null; sem ela devolve a1, e o conceito volta outra vez. Exige revisão do roteiro ou item perdido, e o conceito precisa ter duas perguntas. O bloqueio dos conceitos seguintes, que motivou o filtro, está resolvido.",
      "recommendation": "Decidir aberto e já voltou com todas as linhas, e só então ignorar conceitos cuja pergunta não existe mais; por exemplo, passar a pendingRetry o conjunto de itens disponíveis. Cobrir os dois casos em teste unitário.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 294,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F003",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "\"Não sei\" com texto digitado apaga a resposta sem perguntar",
      "evidence": "Por leitura: o botão chama run(\"dont_know\") sem olhar o texto. A linha gravada tem answer nulo, sendAnswer apaga o rascunho e a tela passa a mostrar settled.answer, ou seja, nada. A tentativa fica encerrada, sem como responder de novo. Pular e Esc pedem confirmação no mesmo estado. O brief só exige a confirmação no Esc, mas o efeito aqui é a mesma perda, por um botão ao lado de Responder.",
      "recommendation": "Com texto digitado, usar a mesma confirmação de descarte, ou desligar \"Não sei\" enquanto houver texto.",
      "location": {
        "file": "components/reader/QuestionCard.tsx",
        "line": 169,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F004",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Sair do leitor com resposta digitada perde o texto sem aviso",
      "evidence": "Por leitura: os rascunhos vivem em um useRef do StudyReader. Com a janela aberta, \"Voltar às fontes\" (ReaderBar.tsx:60) e a navegação do app continuam ativos, e não há beforeunload; recarregar ou sair descarta o texto. Uma resposta já enviada está coberta por keepalive. O relatório do implementador declara o limite só para recarregar.",
      "recommendation": "Guardar o rascunho em sessionStorage por arquivo, item e tentativa, ou avisar antes de sair; se o limite for aceito, registrar a decisão.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 155,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F005",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Continuar depois de abrir um marcador distante lê uma linha fora da vista",
      "evidence": "Por leitura: abrir pelo marcador rola o texto até o trecho dele (linhas 459 a 476). Ao continuar, start() só muda pos quando readAt.current é a posição atual; no caso do marcador normalmente não é. Sem pos novo, o efeito de rolagem (linhas 409 a 454) não roda, e o relógio conta a linha atual como lida enquanto ela pode estar fora da tela; a vista só volta no passo seguinte. Em página curta, como a dos testes, não aparece.",
      "recommendation": "Quando o item veio do marcador, criar um objeto de posição novo ao retomar, para a faixa voltar à vista antes de o relógio contar.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 340,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F006",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Avaliação que chega depois de fechar no fim do material não traz a volta",
      "evidence": "Por leitura: closeItem consulta retryItem(true) com as respostas do momento. Se a última pergunta é fechada durante a avaliação e o resultado chega como errou, readAt.current já é a posição e nada mais consulta as voltas; só ao subir e descer uma linha ou na próxima visita.",
      "recommendation": "Aceitar e registrar, ou consultar de novo quando uma resposta chegar com a leitura no fim e a janela fechada.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 329,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F007",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Alguns riscos ficaram sem teste",
      "evidence": "A ausência da referência e das ideias esperadas é conferida só no texto do diálogo, não na página inteira. Não há teste do filtro de itens removidos, de zoom com a janela aberta por marcador, nem de o leitor voltar ao normal quando o teclado de toque some e a janela fecha. Os demais cenários do brief têm asserções sobre comportamento real, com linhas conferidas no servidor.",
      "recommendation": "Trocar a verificação para o conteúdo da página e acrescentar os casos junto com as correções acima.",
      "location": {
        "file": "e2e/curator/reader.spec.ts",
        "line": 1260,
        "not_applicable_reason": null
      }
    }
  ]
}
```
