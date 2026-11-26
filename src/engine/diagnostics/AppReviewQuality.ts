/** Startup-only ablations; ignored outside the opt-in review. */
export interface AppReviewQuality { shadows: boolean; msaa: boolean; postprocessing: boolean; }
export function appReviewQuality(enabled: boolean, search: string): AppReviewQuality | undefined {
  if (!enabled) return;
  const params = new URLSearchParams(search);
  return { shadows: params.get("reviewShadows") !== "0", msaa: params.get("reviewMSAA") !== "0", postprocessing: params.get("reviewPost") !== "0" };
}
