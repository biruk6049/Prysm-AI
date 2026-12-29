// Display-only fallback. Entitlements and server limits never trust browser data.
export function browserUsage(owner: string, add?: "text" | "image") {
  const day = new Date().toISOString().slice(0, 10);
  const key = "prysm:usage:" + owner;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    const counts =
      saved?.day === day &&
      Number.isSafeInteger(saved.messages) &&
      Number.isSafeInteger(saved.images)
        ? saved
        : { day, messages: 0, images: 0 };
    if (add) {
      counts.messages++;
      if (add === "image") counts.images++;
      localStorage.setItem(key, JSON.stringify(counts));
    }
    return { messages: Number(counts.messages), images: Number(counts.images) };
  } catch {
    return null;
  }
}
