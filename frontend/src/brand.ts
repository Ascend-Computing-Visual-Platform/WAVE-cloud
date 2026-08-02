export const WAVE_EDITION =
  import.meta.env.VITE_WAVE_EDITION?.trim().toLowerCase() === "client"
    ? "client"
    : "cloud";

export const IS_WAVE_CLIENT = WAVE_EDITION === "client";
export const PRODUCT_NAME = IS_WAVE_CLIENT ? "WAVE Client" : "WAVE";
