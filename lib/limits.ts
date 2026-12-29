import { access } from "./billing";
import { hasAdminDb, supabase } from "./db";

export async function dailyUsage(owner: string) {
  if (!hasAdminDb) return null;
  const { data, error } = await supabase
    .from("usage")
    .select("kind,n")
    .eq("owner", owner)
    .eq("day", new Date().toISOString().slice(0, 10));
  if (error || !data) return null;
  const counts = { messages: 0, images: 0 };
  for (const row of data) {
    const kind: string = row.kind;
    if (kind === "messages" || kind === "images") counts[kind] = row.n;
  }
  return counts;
}

export async function allowance(owner: string) {
  const [{ limits }, counts] = await Promise.all([
    access(owner),
    dailyUsage(owner),
  ]);
  return {
    messages: { max: limits.messages, count: counts?.messages ?? null },
    images: { max: limits.images, count: counts?.images ?? null },
  };
}

export async function consume(owner: string, image: boolean) {
  if (!hasAdminDb) return null;
  const { limits } = await access(owner);
  const { data, error } = await supabase.rpc("consume_question", {
    member_id: owner,
    with_image: image,
    message_limit: limits.messages,
    image_limit: limits.images,
  });
  if (error || !Number.isInteger(data)) throw Error("Unable to record usage");
  return { count: data as number, max: limits.messages, blocked: data < 0 };
}
