---
schema_version: 2
task_id: "007"
axis: spec-compliance
reviewer: claude-subagent-reviewer
review_run_id: "spec-007-20261230T174525Z"
package_id: "pkg_8cfc8a5c4c2b9ae3c5937f00"
fixed_point: "6414cd245ede5f6b0b3cb471df897574621f00dffbf61b9e01c0d1a8da926643"
result: PASS
blocking_findings: 0
reviewed_at: "2026-12-30T17:45:25Z"
---

```json
{
  "summary": "Atende ao brief e aos três critérios de aceitação; sem bloqueios. Conferidos por leitura, um a um: tipos e assinaturas de reader-cues e readScriptAsset; locateCues (linhas unidas por \\n, offset em linha, perdidos somados ao aviso); activeVisual de start a end inclusive e troca do §7.4; rótulo da unidade e texto de sem roteiro; CSP do artefato + `; sandbox allow-scripts`; iframe só com allow-scripts; mensagens só de iframe.contentWindow e só dos dois tipos; interação chama o pause() único; theme/play/pause com targetOrigin '*'; alt após 5 s; Reproduzir com movimento reduzido; credit abaixo da figura; texto à esquerda, visual à direita, e em cima até 860 px. Rota: runtime nodejs, posse por zetel_id, 404 genérico igual para tudo, log só com IDs, imagem pelos bytes. Testes nomeados: todos presentes. activeVisual: antes, início, linha do end, seguinte, unidade anterior, unidade posterior, sem end. Rota: ../roteiro.json, roteiro.json, link simbólico, .svg, HTML como .png, CSP. E2E: linha certa, clique pausa, sem ready mostra alt, fetch falha. O E2E não teve execução RED (declarado). Decisões julgadas: (1) painel oculto até 860 px sem visual: aceitável, mas desvia do texto literal (F002); (2) play/pause só pelo movimento reduzido: conforme, pois o §4 quer o visual utilizável com a leitura parada e o §12 só exige início parado; (3) limite de 10 MB: aceitável, o desenho não fixa valor, mas o validador não o conhece (F003); (4) visuais em ordem de leitura no GET: necessário e correto, e as interrupções mantêm a ordem do arquivo exigida no §7.4; (5) foco: conforme ao §4.2 e ao teclado do §12; o botão Continuar leitura é um acréscimo justificado, e entrar na cena por Tab também pausa. quoteForm/quoteMatches no lugar de findQuote é a mesma regra. Gates aceitos pela evidência do pacote, não reexecutados; só activeVisual/locateCues foram sondados com um script descartável. Foco fora do Chrome não verificado. Conferidas 4 das 30 capturas. Alterações do dono em curation e study-guide ignoradas.",
  "findings": [
    {
      "id": "F001",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Visual contado como perdido aparece na unidade seguinte",
      "evidence": "activeVisual só descarta o item sem lugar na unidade em que ele começa ou termina. Reproduzido: visual sem fim que começa em p2 e a tela não acha dá lost=['v1'] e null em p2, mas 'v1' ativo em p3. Variante: v0 sem fim e v1 de p1 a p2 com o fim perdido em p2 fazem v0 voltar em p2. O §7.3 diz que item não encontrado não aparece, e o aviso já o conta como perdido. Só ocorre quando o servidor acha o trecho e a tela não; na unidade seguinte o visual ainda está no intervalo resolvido pelo servidor.",
      "recommendation": "Em StudyReader, tirar de `cues` os ids de lostIds antes de activeVisual, e cobrir com teste. Isso resolve o primeiro caso; decidir se v0 deve voltar no segundo.",
      "location": {
        "file": "lib/reader-cues.ts",
        "line": 87,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F002",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Até 860 px, material sem roteiro não mostra a explicação",
      "evidence": "`.visual-stage--empty { display: none }` esconde também \"Este material ainda não tem roteiro\". O brief e o §11 pedem que o painel explique, sem exceção por largura. O nome da seção continua na barra e os avisos de roteiro inválido ou perdido continuam visíveis. Tela estreita não é prioridade (§1) e o E2E fixa a escolha.",
      "recommendation": "Manter e confirmar com o dono, ou mostrar a frase na faixa de avisos em tela estreita.",
      "location": {
        "file": "components/reader/reader.css",
        "line": 274,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F003",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Validador aprova arquivo que a rota depois recusa",
      "evidence": "loadScript só confere arquivo regular. Imagem ou cena acima de 10 MB, ou imagem com bytes de outro tipo, passa no roteiro:check e no leitor vira só o texto alternativo. É seguro, mas o autor não recebe aviso. O §7.5 não lista esse erro; o implementador declarou.",
      "recommendation": "Registrar no handoff; numa tarefa futura, validar tamanho e tipo em loadScript com a mesma regra da rota.",
      "location": {
        "file": "lib/study-script-service.ts",
        "line": 84,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F004",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Arquivos alterados fora da lista \"Files\"",
      "evidence": "A rota GET, lib/study-script.ts (só export de ASSET_RE) e study-script-service.test.ts não estão na lista, e a tarefa restringe o escopo a ela. São mudanças pequenas e necessárias: tipos comuns, ordem dos visuais e reuso da validação de caminho.",
      "recommendation": "Aceitar e registrar no handoff.",
      "location": {
        "file": "app/api/zetels/[id]/reader/[fileId]/route.ts",
        "line": 39,
        "not_applicable_reason": null
      }
    }
  ]
}
```
