function nonEmptyString(value) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

export function readModelFitCodingPreference(storageValue) {
  if (typeof storageValue !== "string" || !storageValue.trim()) return null;
  try {
    const parsed = JSON.parse(storageValue);
    return parsed && typeof parsed === "object" && parsed.coding && typeof parsed.coding === "object"
      ? parsed.coding
      : null;
  } catch {
    return null;
  }
}

export function resolveModelFitCodingSelection(chat, savedCoding) {
  const model = nonEmptyString(savedCoding?.model);
  if (!model) {
    return {
      model: nonEmptyString(chat?.model) || "unknown",
      provider: nonEmptyString(chat?.provider) || "unknown",
      endpoint: nonEmptyString(chat?.endpoint) || null,
      source: "chat",
    };
  }

  return {
    model,
    provider: nonEmptyString(savedCoding?.provider) || "unknown",
    endpoint: nonEmptyString(savedCoding?.endpoint) || null,
    source: "coding",
  };
}

export function modelFitCodingIdentityMatches(roles, selection) {
  if (!Array.isArray(roles) || !selection) return false;
  const coding = roles.find((role) => role?.role === "coding");
  return coding?.runtime === selection.provider && coding?.modelId === selection.model;
}

export function modelFitCodingQueueMatches(item, selection, currentEndpoint) {
  return item?.workType === "coding"
    && item.route === "coding"
    && (item.endpoint ?? null) === (currentEndpoint ?? null)
    && modelFitCodingIdentityMatches(item.roles, selection);
}
