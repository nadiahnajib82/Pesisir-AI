// dsi.development_activities (T-11): what the selected activities mean for the site.

import { z } from 'zod';
import { ItemIdSchema } from '@/lib/config';
import { msg } from '@/lib/i18n/msg';
import { SCORED_OUTCOMES, worstOutcome, type ScoredOutcome } from './bands';
import { defineEvaluator, insufficient } from './define';
import { DSI_EVALUATOR_MESSAGE_KEYS as K } from './messages';

export const DevelopmentActivitiesParams = z.strictObject({
  /** Outcome for each activity id from the development form. A selected activity not listed here is unknown. */
  activities: z.record(ItemIdSchema, z.enum(SCORED_OUTCOMES)),
});

export const developmentActivities = defineEvaluator({
  reads: 'site',
  params: DevelopmentActivitiesParams,
  evaluate(params, { context }) {
    const selected = context.input.activities;
    // Absent means the form was never filled in: unknown, not "none".
    if (selected === undefined) return insufficient([msg(K.activitiesUnknown)]);
    if (selected.length === 0) return { applicability: 'yes', outcome: worstOutcome([], 0)!, evidence: [msg(K.activitiesNone)] };

    const known: ScoredOutcome[] = [];
    let unlisted = 0;
    const evidence = [...new Set(selected)].map((activity) => {
      const outcome = Object.hasOwn(params.activities, activity) ? params.activities[activity] : undefined;
      if (outcome === undefined) {
        unlisted += 1;
        return msg(K.activityUnlisted, { activity });
      }
      known.push(outcome);
      return msg(K.activitySelected, { activity, outcome });
    });
    const outcome = worstOutcome(known, unlisted);
    return outcome === null ? insufficient(evidence) : { applicability: 'yes', outcome, evidence };
  },
});
