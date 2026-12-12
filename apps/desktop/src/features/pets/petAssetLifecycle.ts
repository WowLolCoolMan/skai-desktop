/** Ignore an asset callback once the selected companion has changed. */
export function isCurrentPetAssetGeneration(assetGeneration: number, activeGeneration: number): boolean {
  return assetGeneration === activeGeneration;
}
