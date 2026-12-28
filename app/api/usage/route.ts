import { meter } from "../../../lib/limits";
import { verifiedMember, signInRequired, json } from "../../../lib/account";
export async function GET() {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  return json({
    model: process.env.OPENAI_API_KEY?.trim()
      ? "OpenAI"
      : process.env.ANTHROPIC_API_KEY
        ? "Claude"
        : "Qwen3",
    messages: meter("messages", false, user.id),
    images: meter("images", false, user.id),
  });
}
