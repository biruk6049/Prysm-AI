import { Public } from "../../components/public";
import { Download } from "lucide-react";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
export default function Page() {
  if (!process.env.PRYSM_SOURCE_ARCHIVE) notFound();
  return (
    <Public title="Prysm · Sign-in update">
      <p>
        The source archive includes the app, market fixtures, Supabase
        migration, tests and setup guide. It excludes account data, API
        credentials and model weights.
      </p>
      <div className="row">
        <a className="primary" download="Prysm-Firebase.zip" href="/api/source">
          <Download />
          Download ZIP
        </a>
        <a href="/setup/auth" className="secondary">
          Sign-in setup
        </a>
      </div>
    </Public>
  );
}
