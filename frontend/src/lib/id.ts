export function createClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  const uuidTemplate = "10000000-1000-4000-8000-100000000000";
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    return uuidTemplate.replace(/[018]/g, (character) => {
      const value = Number(character);
      const randomByte = crypto.getRandomValues(new Uint8Array(1))[0] ?? 0;
      return (value ^ (randomByte & (15 >> (value / 4)))).toString(16);
    });
  }

  return `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
