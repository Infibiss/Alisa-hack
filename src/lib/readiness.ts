export type ScoreMetrics = {
  accuracy: number;
  depth: number;
  confidence: number;
};

export function clampScore(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function calculateReadiness(metrics: ScoreMetrics): number {
  return clampScore(metrics.accuracy * 0.4 + metrics.depth * 0.35 + metrics.confidence * 0.25);
}

export function mergeMetricScore(previous: number | null | undefined, incoming: number): number {
  if (previous === null || previous === undefined) return clampScore(incoming);
  return clampScore(previous * 0.7 + incoming * 0.3);
}

export function mergeMetrics(
  previous: Partial<ScoreMetrics> | null | undefined,
  incoming: ScoreMetrics
): ScoreMetrics {
  return {
    accuracy: mergeMetricScore(previous?.accuracy, incoming.accuracy),
    depth: mergeMetricScore(previous?.depth, incoming.depth),
    confidence: mergeMetricScore(previous?.confidence, incoming.confidence)
  };
}
