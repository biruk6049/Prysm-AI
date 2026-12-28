import { AuthEntry, type Search } from "../../components/auth-entry";
export default function Page({ searchParams }: { searchParams: Search }) {
  return <AuthEntry page="signup" search={searchParams} />;
}
