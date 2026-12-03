// Published NCVI path (ARCHITECTURE.md §8.2; T-9). Pure: no database, network or clock.
//
// Reads the UPZP's published NCVI from the SiteContext built by lib/geo (T-6). The value
// applies to the whole UPZP: the result's spatial unit is always the UPZP and it always
// carries the `upzp_scale` limitation, so it is never presented as a lot-level result.

import type { CalcStep, Msg, SiteContext, SpatialUnit, VulnerabilityResult } from '@/types';
import { msg } from '@/lib/i18n/msg';
import { CVI_MESSAGE_KEYS as K, classifyVulnerability, classStep, type CviEngineConfig } from '@/lib/cvi';

/** The parts of the methodology the published path reads. */
export type NcviEngineConfig = Pick<CviEngineConfig, 'publishedNcvi' | 'classification'>;

/**
 * The published NCVI for the site's UPZP. `index` is `null`, with a limitation saying why,
 * when the methodology names no source, the site is in no UPZP, the UPZP comes from another
 * dataset than the methodology names, or the UPZP has no published value. Never 0.
 */
export function publishedNcvi(method: NcviEngineConfig, context: Pick<SiteContext, 'upzp' | 'spatialUnit'>): VulnerabilityResult {
  const { upzp } = context;
  const source = method.publishedNcvi;
  const limitations: Msg[] = [];

  // A UPZP is always reported at UPZP scale. Without one there is no published value; the
  // context's own unit is kept so the result still says which scale it speaks for.
  const spatialUnit: SpatialUnit = upzp ? { scale: 'upzp', id: upzp.code } : context.spatialUnit;
  if (upzp) limitations.push(msg(K.ncviUpzpScale, { upzp: upzp.code }));

  let index: number | null = null;
  let publicationRef: string | undefined;

  if (source === null) {
    limitations.push(msg(K.ncviNotConfigured));
  } else if (!upzp) {
    limitations.push(msg(K.ncviNoUpzp));
  } else if (upzp.dataset.id !== source.layerId) {
    limitations.push(msg(K.ncviSourceMismatch, { upzp: upzp.code, datasetId: upzp.dataset.id, expected: source.layerId }));
  } else if (upzp.ncvi === null) {
    limitations.push(msg(K.ncviNotPublished, { upzp: upzp.code }));
  } else {
    index = upzp.ncvi.value;
    publicationRef = upzp.ncvi.reference;
  }

  if (upzp && index !== null) {
    const { id, version } = upzp.dataset;
    if (upzp.dataset.isDemo) limitations.push(msg(K.ncviDemoData, { datasetId: id, version }));
    if (upzp.dataset.status !== 'verified') limitations.push(msg(K.ncviUnverifiedData, { datasetId: id, version }));
  }

  const cls = classifyVulnerability(method.classification, index);
  if (cls === null) limitations.push(msg(K.unclassified));

  const breakdown: CalcStep[] = [
    {
      label: msg(K.stepPublished, { upzp: upzp?.code ?? '', document: source?.reference.document ?? '' }),
      expression: upzp ? `NCVI(${upzp.code})` : '—',
      value: index,
    },
    classStep(method.classification, index),
  ];

  const result: VulnerabilityResult = {
    source: 'published',
    spatialUnit,
    components: [],
    index,
    classLabel: cls?.label ?? null,
    contributingFactors: [],
    limitations,
    breakdown,
  };
  if (publicationRef !== undefined) result.publicationRef = publicationRef;
  return result;
}
