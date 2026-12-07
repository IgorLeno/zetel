# SPEC-021-chatgpt-share-import Summary

Titulo: Importar conversa do ChatGPT pelo link de compartilhamento
Kind: full
Status: PENDING_APPROVAL

Substitui a SPEC-020 (export traz todas as conversas; recusado pelo Igor).
O Igor cola `chatgpt.com/share/<id>`; o Zetel busca o JSON público
`backend-api/share/<id>` (testado em 2026-12-07: ramo ativo pronto, voz
transcrita), monta a transcrição só em memória e pede à IA um Relatório Zetel
(formato D3 da SPEC-018). O relatório passa pelo parser existente e entra pelo
fluxo de importação, curadoria e `CONTEXTO.md`. Conversa bruta nunca gravada;
identidade pelo hash da transcrição evita re-destilar. Sem migration nem
setting. Imagens, GIF/HTML e contexto no chat do Zetel ficam fora.
