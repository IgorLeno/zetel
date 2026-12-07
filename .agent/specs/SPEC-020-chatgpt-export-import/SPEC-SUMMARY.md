# SPEC-020-chatgpt-export-import Summary

Titulo: Importar conversa do ChatGPT pelo export de dados
Kind: full
Status: PENDING_APPROVAL

O Igor cola o link `chatgpt.com/c/<id>`; o Zetel acha a conversa na pasta do
export oficial de dados do ChatGPT (extraída uma vez), gera transcrição
Markdown determinística do ramo ativo (inclusive voz, se o export trouxer) com
as imagens, e a importa como material versionado reusando `channel_imports`,
curadoria e `CONTEXTO.md` da SPEC-018. Sem migration, sem rede, sem tocar
outras conversas do export. GIF/HTML e contexto no chat do Zetel ficam para
specs próprias. Tarefa 001 confirma o formato real com um export do Igor.
