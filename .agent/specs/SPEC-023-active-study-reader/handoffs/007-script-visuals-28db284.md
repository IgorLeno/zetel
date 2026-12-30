---
task_id: "007"
delivery_commit: 28db284
remote: "origin/main"
closed_at: 2026-12-30
---

# Handoff 007 — Visual ao lado do texto

- FULL, duas revisões; focados, E2E, build, test:ci, cobertura, typecheck e diff-check PASS.
- Entregue: `lib/reader-cues.ts` (`ClientCue`, `locateCues`, `activeVisual`),
  `components/reader/VisualStage.tsx`, rota `assets/[...path]` e `readScriptAsset`.
- Cenas em iframe `sandbox="allow-scripts"`, com `sandbox allow-scripts` também na CSP.
- Mexer na cena pausa a leitura; **Continuar leitura** retoma e devolve o teclado.

## Limites conhecidos

- Cena ou imagem acima de 10 MB, ou com bytes que não batem com a extensão, mostra o
  `alt`; `pnpm roteiro:check` não aponta esses casos.
- Até 860 px, sem visual ativo, o painel some, inclusive o aviso de material sem roteiro.
- Foco dentro da cena conferido só no Chrome.
- Uma cena ainda consegue mandar pacotes por WebRTC (medido no Chrome 157); só o
  conteúdo da própria cena poderia sair, porque ela não lê nada do app.
- Cena que chama `focus()` sozinha pausa a leitura: evitar na produção de cenas.
