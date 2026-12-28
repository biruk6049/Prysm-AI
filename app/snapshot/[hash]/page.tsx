import { notFound } from "next/navigation";
import { find } from "../../../lib/records";
import { Prism } from "../../../components/snapshot";
import { Public } from "../../../components/public";
export default async function Page({
  params,
}: {
  params: Promise<{ hash: string }>;
}) {
  const r = await find((await params).hash);
  if (!r) notFound();
  return (
    <Public title="Prism View">
      <Prism row={{ ...r }} full />
      <a className="quietlink" href="/scorecard">
        Browse all records →
      </a>
    </Public>
  );
}
