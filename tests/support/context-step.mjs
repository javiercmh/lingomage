// What the pipeline does with a saved "context" step, for tests that stand in for runContentOperation.
import { createContextStep } from '../../js/reader/story-context.js';
export async function runContextStep(deps, spec) {
  if (!spec.needsContext) return spec;
  return { ...spec, input: { ...spec.input, ...await createContextStep(deps)(spec).done } };
}
