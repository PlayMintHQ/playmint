// Vite defines this constant for the dedicated preview and its local build.
export const offlineArtPreview = import.meta.env?.PLAYMINT_ART_PREVIEW === true;
export const brokerEnabled = import.meta.env?.PLAYMINT_GENERATIVE_BETA === true;
