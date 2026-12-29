---
schema_version: 2
task_id: "003"
axis: engineering-quality
reviewer: claude-subagent-reviewer
review_run_id: "eq-6016b3f6-25e6-4367-9b44-cd5232ec6d57"
package_id: "pkg_5e77eac894c4bdad7d52e42f"
fixed_point: "e0af58ab3d96c709cbf8296cf8fa9969edb8e6bc7e6458b63f50ddf7dff65d14"
result: PASS
blocking_findings: 0
reviewed_at: "2026-12-29T21:37:00Z"
---

```json
{
  "summary": "Sem bloqueadores. O relógio usa um único timeout com limpeza e callback atualizado: não achei avanço duplo, avanço após desmontar nem erro na última linha da unidade ou do documento. A medição não realimenta o ResizeObserver, a posição fica guardada como palavra e a troca de unidade descarta medições antigas. Recorte, processamento único, erro 500, âncoras e links externos atendem ao pedido. O ponto principal é que a pausa do próprio leitor não passa por pause() (F001). A lacuna de palavra partida foi medida no Chrome com o código do leitor e é menor (F002). As suítes não foram repetidas; Firefox, Safari, leitor de tela e material real do dono não foram verificados. Além do pacote, foram lidos os arquivos citados do repositório.",
  "findings": [
    {
      "id": "F001",
      "severity": "MAJOR",
      "status": "OPEN",
      "title": "A pausa por Espaço e pelo botão não passa por pause()",
      "evidence": "togglePlay faz setPlaying((now) => !now) e atende o Espaço (linha 223) e o botão da barra (linha 315). pause() (linha 103) só é chamado pela aba oculta e pelo fim do material. A tarefa exige: Pausar é sempre por pause(), um único ponto que as próximas tarefas chamam. Hoje o efeito na tela é o mesmo, por isso não bloqueia; mas a tarefa 5 salva a posição ao pausar, e um efeito posto em pause() perderia a pausa mais comum.",
      "recommendation": "Fazer togglePlay chamar pause() quando playing for verdadeiro e setPlaying(true) no outro caso.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 217,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F002",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "URL partida em várias linhas deixa linhas da tela sem faixa própria",
      "evidence": "Só o primeiro retângulo é medido; texto colado à palavra anterior (linhas 43 a 46) também não amplia a caixa. Medido no Chrome com measureWords e groupWords, fontes de sistema no lugar da Literata: em um texto técnico sintético com quatro URLs em referências, 4 linhas sem cobertura a 390 px (22 linhas medidas) e 1 a 1280 px (14 linhas). Em quatro documentos do repositório, 2 linhas em 1559 a 390 px e nenhuma em 1037 a 1280 px. Nenhuma das cinco fórmulas em linha testadas deixou linha descoberta, pois a pontuação seguinte vira palavra. O que se pula é resto de URL ou caminho, e a faixa padrão de 3 linhas cobre o resto quando ele está entre linhas vizinhas. O E2E usa a mesma regra do primeiro retângulo (e2e/curator/reader.spec.ts:94) e não detecta o caso.",
      "recommendation": "Aceitável nesta entrega. Ao corrigir, medir cada pedaço como caixa da mesma palavra sem alterar a contagem de palavras, e pôr uma URL longa no material do E2E.",
      "location": {
        "file": "components/reader/MarkdownText.tsx",
        "line": 51,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F003",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Com a leitura parada, encolher a altura da janela pode tirar a linha atual da vista",
      "evidence": "Sem movimento, o efeito só soma delta ao scrollTop e retorna, sem testar se a linha cabe na nova altura. Mudança apenas de altura nem dispara medição, pois o observador olha o texto. Por leitura: linha a 560 px do topo e tela girada para 390 px de altura fica fora da vista até o próximo movimento. Durante a leitura, o passo seguinte corrige. O E2E de zoom e largura confere palavra e caixa, mas não a visibilidade.",
      "recommendation": "Observar também a área de rolagem e, se a linha atual sair da vista, reposicioná-la; acrescentar a verificação de visibilidade ao E2E.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 171,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F004",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Link com href # lança exceção no clique",
      "evidence": "[topo](#) chega à tela como href=\"#\". O id fica vazio e querySelector('#') lança SyntaxError, reproduzido no Chrome. preventDefault já rodou, então o app não navega e a leitura segue; sobra um erro não tratado no console.",
      "recommendation": "Retornar quando o id for vazio, ou levar ao começo do texto.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 209,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F005",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Bloqueio dos atalhos com janela aberta não tem teste",
      "evidence": "A regra existe em StudyReader.tsx:241 e corresponde ao aria-modal de PartnerSheet e Modal. O teste de atalhos só cobre um select: remover a linha 241 não derrubaria nenhum caso, e a janela de interrupção das próximas tarefas depende dela.",
      "recommendation": "Abrir a leitura com painel=arquivos na URL, apertar Espaço e seta para baixo e conferir que data-playing e data-line não mudam.",
      "location": {
        "file": "e2e/curator/reader.spec.ts",
        "line": 247,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F006",
      "severity": "MINOR",
      "status": "OPEN",
      "title": "Cor e raios literais fora das variáveis do app",
      "evidence": "--reader-edge mistura #7a4a00, que não existe em app/globals.css, e há raios fixos de 11px, 10px, 6px e 4px (linhas 42, 71, 125, 130 e 177). A restrição da entrega pede cores, fontes e raios vindos das variáveis.",
      "recommendation": "Derivar a borda de variáveis existentes, como --partner-mel com --text, e usar --r-sm nos raios.",
      "location": {
        "file": "components/reader/reader.css",
        "line": 5,
        "not_applicable_reason": null
      }
    },
    {
      "id": "F007",
      "severity": "NIT",
      "status": "OPEN",
      "title": "Segurar Espaço, H ou F alterna várias vezes",
      "evidence": "onKey não olha e.repeat; a repetição do teclado chama togglePlay, a barra ou a tela cheia em sequência. Para setas e ritmo a repetição é desejável.",
      "recommendation": "Ignorar e.repeat nos atalhos que alternam estado.",
      "location": {
        "file": "components/reader/StudyReader.tsx",
        "line": 239,
        "not_applicable_reason": null
      }
    }
  ]
}
```
