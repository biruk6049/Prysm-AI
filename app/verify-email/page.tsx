import { firebaseConfig } from "../../lib/firebase-server";
import { hasSupabase } from "../../lib/account";
import { Auth } from "../../components/auth";
export const dynamic = "force-dynamic";
export default function Page() {
  return <Auth legacy={hasSupabase && !!firebaseConfig()} initial="verify" />;
}
