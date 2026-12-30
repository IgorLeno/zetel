---
schema_version: 2
task_id: "007"
axis: engineering-quality
reviewer: claude-subagent-reviewer
review_run_id: "eq-c7d6404c-f5d5-4136-9173-583b4b9598f8"
package_id: "pkg_86b8d5b028d4301e111c4fe7"
fixed_point: "6414cd245ede5f6b0b3cb471df897574621f00dffbf61b9e01c0d1a8da926643"
result: PASS
blocking_findings: 0
reviewed_at: "2026-12-30T17:47:08Z"
---

```json
{
  "summary": "Sem bloqueadores. Rota de assets: a lista fechada de caminhos, o caminho real, a leitura limitada no descritor, a conferência de bytes, a posse, a lixeira e os logs estão corretos por leitura do código e dos testes. Isolamento: origem opaca e fetch bloqueado; restam WebRTC e navegação do próprio iframe, sem acesso a dados do app. O setState durante o render converge, e a página sem medida mantém o visual anterior. Os efeitos de VisualStage têm limpeza; tema e movimento reduzido são reenviados quando mudam. Verificado por sondas próprias: rede, navegação e foco num Chrome 157 com página mínima (não o app), tempos e casos de borda de activeVisual. Só por leitura: compensação de rolagem, troca de aba ou janela com foco na cena e estabilidade dos E2E. Não verificado: outros navegadores. As suítes não foram repetidas; as evidências do pacote registram PASS. As mudanças em curation-service e study-guide-service são do dono e não foram avaliadas.",
  "findings": [
    {
      "id": "F001",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "A cena ainda consegue enviar pacotes por WebRTC",
      "evidence": "Sonda no Chrome 157 com a mesma CSP e o mesmo sandbox, em servidor próprio: WebSocket, sendBeacon, prefetch e preload não chegaram ao destino, mas um RTCPeerConnection com servidor STUN entregou 4 pacotes UDP. Acrescentar a diretiva webrtc 'block' não mudou nada nesse Chrome. A regra diz 'sem rede', e o risco residual do desenho (§9) só cita a navegação do iframe. Não bloqueia: a cena é opaca, não lê dados do app e só entra depois de revisada, então só poderia mandar o próprio conteúdo.",
      "recommendation": "Registrar WebRTC como risco residual no handoff e recusar RTCPeerConnection na revisão ou na validação das cenas.",
      "location": {
        "file": "app/api/zetels/[id]/reader/[fileId]/assets/[...path]/route.ts",
        "line": 33,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F002",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Depois que o iframe navega para fora, a página externa continua visível e suas mensagens são aceitas",
      "evidence": "Sonda: a cena trocou location por um endereço externo com query; a requisição saiu e a mensagem zetel:scene-interaction da página externa chegou com event.source igual ao contentWindow, porque o WindowProxy é o mesmo. Por leitura, ready também permanece true, então a página externa fica à mostra. O efeito das mensagens é só pausar ou revelar. A navegação é risco aceito no §9, mas é evitável: com frame-src 'self' na CSP da página que contém o iframe, a mesma sonda não gerou requisição nem mensagem.",
      "recommendation": "Avaliar Content-Security-Policy: frame-src 'self' nas páginas do app, conferindo antes os outros iframes.",
      "location": {
        "file": "components/reader/VisualStage.tsx",
        "line": 84,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F003",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Visual com lugar perdido reaparece em outra unidade ou ressuscita o anterior",
      "evidence": "A exclusão só vale na unidade em que o trecho deveria estar. Sonda com activeVisual: visual sem fim cujo início a tela não acha em p1 dá null em p1 e aparece em p2; e, com v1 sem fim e v2 de p1 a p3, se o fim de v2 não é achado em p3, volta a aparecer v1, que v2 já tinha substituído. O §7.4 diz que v1 vai só até o próximo visual, e o §7.3 que item não encontrado não aparece. Só ocorre quando servidor e tela discordam do texto ou a página do PDF falha.",
      "recommendation": "No fim perdido, zerar active em vez de continue; e deixar fora de activeVisual os ids já em lostIds. Cobrir os dois casos em teste.",
      "location": {
        "file": "lib/reader-cues.ts",
        "line": 87,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F004",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Mudança só de altura em tela estreita compensa a rolagem tarde",
      "evidence": "Por leitura, não reproduzido: até 860 px o visual ocupa 40% da altura. Se só a altura muda (teclado virtual, barra do navegador), a largura do texto não muda, o ResizeObserver do Markdown não dispara e o efeito [current, pos] não roda. A diferença de viewTop fica guardada e é aplicada de uma vez no próximo passo, como um salto; scrollPlacement só corrige se a linha sair da zona. A palavra guardada não muda.",
      "recommendation": "Observar também o tamanho do contêiner, ou atualizar viewTop sem compensar quando a mudança não veio da entrada ou saída do visual.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 271,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F005",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Uma cena que chama focus() ou avisa interação sozinha para a leitura",
      "evidence": "Sonda: input.focus() por script, sem gesto do usuário, dentro do iframe sandbox gerou blur na janela com o iframe como activeElement, a condição de touch(). Por leitura, mensagens repetidas de scene-interaction voltam a pausar logo após Continuar leitura. Os setState repetidos não criam laço de render.",
      "recommendation": "Pôr nas regras de produção de cenas: não focar ao abrir e só avisar interação em gesto do usuário.",
      "location": {
        "file": "components/reader/VisualStage.tsx",
        "line": 89,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F006",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "O E2E de isolamento prova menos do que o nome promete",
      "evidence": "O teste 'fica sem rede' cobre fetch e imagem. Não cobre WebSocket, WebRTC nem navegação, e os dois últimos passam nas sondas. O fetch para example.invalid falharia mesmo sem CSP; quem prova o bloqueio são os pedidos ao próprio app, inclusive no-cors. Também não há teste de troca de aba ou janela com o foco na cena.",
      "recommendation": "Incluir WebSocket, tirar a sonda de example.invalid e registrar no teste as saídas aceitas.",
      "location": {
        "file": "e2e/curator/reader.spec.ts",
        "line": 966,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F007",
      "severity": "NIT",
      "status": "OPEN",
      "title": "activeVisual refaz buscas lineares a cada render",
      "evidence": "Medido com 2.000 visuais: 20 ms por chamada com todos numa unidade e 13 ms em 1.000 unidades, a cada render e não só na troca de linha. locateCues com 2.000 itens na mesma unidade leva 305 ms, mas é memorizado e só roda ao medir. São extremos; não há travamento em roteiros comuns.",
      "recommendation": "Opcional: usar Map para a ordem das unidades e para located.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 191,
        "not_applicable_reason": null
      }
    }
  ]
}
```
