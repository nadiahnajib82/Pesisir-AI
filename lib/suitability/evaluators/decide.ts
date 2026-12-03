// Turns a measured range into an evaluator outcome through the configured bands (T-11). Pure.

import type { Msg } from '@/types';
import { msg } from '@/lib/i18n/msg';
import { bandOutcome, type Bands } from './bands';
import { insufficient, type EvaluatorOutcome } from './define';
import type { Measured } from './measures';
import { DSI_EVALUATOR_MESSAGE_KEYS as K } from './messages';

/**
 * The band outcome when the whole range falls in bands with one outcome. Otherwise
 * insufficient information, with a note when unassigned attributes are the reason.
 */
export function decide(
  bands: Bands,
  measured: Measured,
  evidence: Msg[],
  unknownAttribute: { layer: string; attribute: string } | null,
): EvaluatorOutcome {
  const outcome = bandOutcome(bands, measured.range);
  if (outcome !== null) return { applicability: 'yes', outcome, evidence };
  const why =
    unknownAttribute && measured.unknownFeatures > 0
      ? [msg(K.attributeUnknown, { ...unknownAttribute, count: measured.unknownFeatures })]
      : [];
  return insufficient([...evidence, ...why]);
}
