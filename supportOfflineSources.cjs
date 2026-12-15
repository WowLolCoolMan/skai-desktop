"use strict";

/*
 * Small, reviewed, offline citation index for the Support Persona prototype.
 *
 * This module is intentionally data-only: it never fetches a URL, reads a
 * profile, accepts conversation text, or stores user-derived memory. Summaries
 * are original short descriptions, not copied source text.
 */

const SOURCES = require("./supportOfflineSources.json");

const BY_ID = new Map(SOURCES.map(source => [source.id, source]));

function listOfflineSources() {
  return SOURCES.map(source => ({ ...source, references: source.references ? [...source.references] : undefined }));
}

function resolveOfflineSource(id) {
  if (typeof id !== "string" || !id.startsWith("support://offline-safety")) return null;
  const source = BY_ID.get(id);
  return source ? { ...source, references: source.references ? [...source.references] : undefined } : null;
}

function formatOfflineCitation(id) {
  const source = resolveOfflineSource(id);
  if (!source) return null;
  if (source.references) {
    const children = source.references.map(referenceId => resolveOfflineSource(referenceId)).filter(Boolean);
    return children.map(child => `[${child.title}](${child.url})`).join("; ");
  }
  return `[${source.title}](${source.url})`;
}

module.exports = { formatOfflineCitation, listOfflineSources, resolveOfflineSource };
