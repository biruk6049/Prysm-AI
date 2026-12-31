export function safePath(input: unknown) {
  if (input === "/settings") return input;
  return typeof input === "string" &&
    /^\/app(?:\/[\w-]+(?:\/[A-Z0-9][A-Z0-9.-]{0,23})?)?(?:\?[a-zA-Z0-9=&_-]+)?$/.test(
      input,
    )
    ? input
    : "/app";
}
