export function chooseAvailable(candidates, availableModels) {
  return candidates.find((model) => availableModels.has(model)) ?? null;
}

export function formatRoute(model, effort) {
  return model ? `${model}${effort ? `:${effort}` : ""}` : "UNVERIFIED";
}
