import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MAX_TRANSCRIPT_CHARS,
  activeBranch,
  parseShareLink,
  renderTranscript,
  type SharedConversation,
} from '@/lib/chatgpt-share';

/** Fixture anonimizada da SPEC-021 (tarefa 001); forma do JSON de `backend-api/share/<uuid>`. */
function fixture(): SharedConversation {
  return JSON.parse(readFileSync(resolve(__dirname, '../fixtures/chatgpt-share/conversation.json'), 'utf8'));
}

const UUID = '6b171765-962c-83e8-83db-f9f066a7843e';

describe('parseShareLink', () => {
  it.each([
    `https://chatgpt.com/share/${UUID}`,
    `https://chatgpt.com/share/${UUID}/`,
    `https://chatgpt.com/share/${UUID}?utm_source=x#top`,
    `https://chat.openai.com/share/${UUID}`,
    `  https://chatgpt.com/share/${UUID.toUpperCase()}  `,
  ])('aceita %s', (link) => {
    expect(parseShareLink(link)).toEqual({ ok: true, id: UUID });
  });

  it.each([
    `https://chatgpt.com/c/${UUID}`,
    `https://chatgpt.com/g/g-p-abc-curso/c/${UUID}`,
  ])('recusa conversa privada %s', (link) => {
    expect(parseShareLink(link)).toEqual({ ok: false, reason: 'private_link' });
  });

  it.each([
    '',
    'não é link',
    `http://chatgpt.com/share/${UUID}`,
    `https://chatgpt.com.evil.example/share/${UUID}`,
    `https://evil.example/chatgpt.com/share/${UUID}`,
    `https://user@chatgpt.com/share/${UUID}`,
    `https://chatgpt.com:8443/share/${UUID}`,
    'https://chatgpt.com/share/123',
    `https://chatgpt.com/share/${UUID}/continue`,
    `https://chatgpt.com/backend-api/share/${UUID}`,
  ])('recusa %s', (link) => {
    expect(parseShareLink(link)).toEqual({ ok: false, reason: 'invalid_link' });
  });
});

describe('activeBranch', () => {
  it('usa linear_conversation quando existe', () => {
    const ids = activeBranch(fixture()).map((node) => node.id);
    expect(ids).toHaveLength(17);
    expect(ids).not.toContain('00000000-0000-4000-8000-000000000050');
  });

  it('cai para current_node → raiz por parent', () => {
    const conversation = fixture();
    const expected = activeBranch(conversation).map((node) => node.id);
    delete conversation.linear_conversation;
    expect(activeBranch(conversation).map((node) => node.id)).toEqual(expected);
  });

  it('para em ciclo ou pai ausente sem erro', () => {
    const conversation = fixture();
    delete conversation.linear_conversation;
    const mapping = conversation.mapping!;
    const root = Object.values(mapping).find((node) => node.parent === null)!;
    root.parent = conversation.current_node!;
    expect(activeBranch(conversation).length).toBeLessThanOrEqual(Object.keys(mapping).length);

    const orphan = fixture();
    delete orphan.linear_conversation;
    orphan.mapping![orphan.current_node!].parent = 'nao-existe';
    expect(activeBranch(orphan).map((node) => node.id)).toEqual([orphan.current_node]);
  });

  it('entrada sem mapping nem linear_conversation vira ramo vazio', () => {
    expect(activeBranch({})).toEqual([]);
  });
});

describe('renderTranscript', () => {
  it('gera falas do ramo ativo, voz como texto e omite o resto', () => {
    const { text, counts } = renderTranscript(fixture());
    expect(text).toBe(
      [
        'Igor: Vamos começar pela lei de Stefan-Boltzmann?',
        'ChatGPT: Claro. Ela diz que a potência irradiada cresce com a quarta potência da temperatura.',
        'Igor: Pode escrever a fórmula?',
        [
          'ChatGPT: A fórmula é `P = σ A T^4`, com σ a constante de Stefan-Boltzmann.',
          '[imagem 1]',
          'Repare no diagrama: a curva sobe e o pico anda para a esquerda.',
        ].join('\n'),
        'Igor: Entendi, obrigado.',
      ].join('\n\n'),
    );
    expect(counts).toEqual({ messages: 7, omitted: 9, images: 1, chars: text.length, truncated: 0 });
  });

  it('não inclui texto de ferramenta, memória, raciocínio nem branch descartado', () => {
    const { text } = renderTranscript(fixture());
    for (const hidden of ['resultado de busca', 'lembrar:', 'Pensou por', 'diagrama de corpo negro', 'Versão descartada', 'Imagem gerada.']) {
      expect(text).not.toContain(hidden);
    }
  });

  it('é determinístico', () => {
    expect(renderTranscript(fixture())).toEqual(renderTranscript(fixture()));
  });

  it('acima do teto mantém o fim da conversa e marca o corte', () => {
    const conversation = fixture();
    const user = conversation.linear_conversation!.find((node) => node.message?.author?.role === 'user')!;
    user.message!.content = { content_type: 'text', parts: ['x'.repeat(MAX_TRANSCRIPT_CHARS)] };

    const { text, counts } = renderTranscript(conversation);
    expect(text.length).toBeLessThanOrEqual(MAX_TRANSCRIPT_CHARS);
    expect(text.startsWith('[início da conversa omitido: 1 fala]')).toBe(true);
    expect(text.endsWith('Igor: Entendi, obrigado.')).toBe(true);
    expect(counts.truncated).toBe(1);
    expect(counts.chars).toBe(text.length);
  });

  it('conversa vazia gera texto vazio', () => {
    expect(renderTranscript({})).toEqual({
      text: '',
      counts: { messages: 0, omitted: 0, images: 0, chars: 0, truncated: 0 },
    });
  });
});
