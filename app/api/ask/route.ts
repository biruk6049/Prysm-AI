import { answer } from "../../../lib/ai/answer";
import { verifiedMember, signInRequired } from "../../../lib/account";
export async function POST(req: Request) {
  const member = await verifiedMember();
  return member ? answer(req, member.id) : signInRequired();
}
