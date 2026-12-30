---
task_id: "009"
delivery_commit: 9d56a6e
remote: "origin/main"
closed_at: 2026-12-30
---

# Handoff 009 — Janela de interrupção

- STANDARD, uma revisão; focados, E2E, test:ci, typecheck e diff-check PASS.
- Entregue: `InterruptionWindow`, `QuestionCard`, `DefinitionCard`, `CueMarkers`,
  `hooks/useStudyAnswers.ts` e o controle **Interrupções** na barra.
- Capturas enviadas ao Igor em 2026-12-30; ele não tinha comentado até o fechamento.

## Regras decididas na execução

- Com a janela aberta, atalhos de leitura e botões de ler, linha e unidade ficam desligados.
- **Continuar** sempre liga o relógio, mesmo quando ↓ ou um marcador abriu a janela.
- Item pulado numa visita anterior não reabre sozinho; fica no marcador.

## Limites conhecidos

- Em 360x640 a referência exige rolagem dentro da janela.
- Resposta cuja avaliação falha depois de fechar a janela só dura até recarregar a página.
- Teclado de celular real, leitor de tela e avaliação com IA real não foram testados.
