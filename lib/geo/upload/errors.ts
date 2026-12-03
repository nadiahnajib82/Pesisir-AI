// A failed upload carries one translatable message (T-7). Thrown inside the readers and caught
// once in parseBoundaryUpload, which turns it into `{ ok: false, errors }`; never reaches a user
// as an English string.

import type { Msg } from '@/types';
import { msg } from '@/lib/i18n/msg';

export class UploadError extends Error {
  readonly msg: Msg;

  constructor(key: string, params?: Msg['params']) {
    super(key);
    this.name = 'UploadError';
    this.msg = msg(key, params);
  }
}
