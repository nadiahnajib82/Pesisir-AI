import type { Msg } from '@/types';

/**
 * Build a translatable message. Engines return these instead of English strings;
 * the interface renders them through `messages/en.json` / `messages/ms.json`.
 */
export function msg(key: string, params?: Msg['params']): Msg {
  if (!/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/i.test(key)) {
    throw new Error(`Invalid message key: "${key}"`);
  }
  return params === undefined ? { key } : { key, params };
}
