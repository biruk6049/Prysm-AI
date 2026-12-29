import { allowance } from "../../../lib/limits";
import { hasNvidia } from "../../../lib/ai/nvidia";
import { verifiedMember, signInRequired, json } from "../../../lib/account";
export async function GET() {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  const model = hasNvidia() ? "NVIDIA NIM"
    : process.env.OPENAI_API_KEY?.trim() ? "OpenAI"
    : process.env.ANTHROPIC_API_KEY ? "Claude" : "AI unavailable";
  return json({ model, ...await allowance(user.id) });
}
