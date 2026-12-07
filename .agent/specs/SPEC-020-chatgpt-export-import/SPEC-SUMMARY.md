# SPEC-020-chatgpt-export-import Summary

Titulo: Importar conversa do ChatGPT pelo export de dados
Kind: full
Status: PENDING_APPROVAL

O Igor cola o link `chatgpt.com/c/<id>`; o Zetel acha a conversa na pasta do
export oficial do ChatGPT (extraída uma vez), monta a transcrição do ramo
ativo só em memória e pede à IA um Relatório Zetel (formato D3 da SPEC-018)
destilado dela. O relatório passa pelo parser existente e entra pelo mesmo
fluxo de importação, curadoria e `CONTEXTO.md`, com as imagens citadas. A
conversa bruta nunca é gravada (D7, Igor 2026-12-07). Identidade pelo hash da
transcrição evita re-destilar. Sem migration. GIF/HTML e contexto no chat do
Zetel ficam para specs próprias. Tarefa 001 confirma o formato real.
