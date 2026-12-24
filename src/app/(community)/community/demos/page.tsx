import { PlaySquare } from "lucide-react";

export default function DemosComingSoonPage() {
  return (
    <div className="mx-auto max-w-lg py-8">
      <div className="iyu-comm-card flex flex-col items-center gap-3 p-10 text-center">
        <PlaySquare className="h-10 w-10 text-muted" aria-hidden="true" />
        <h1 className="font-heading text-xl font-bold text-text">Demos (short video)</h1>
        <p className="text-sm text-muted">
          Vertical 60-second project demo videos arrive in Phase 3. For now, share photos and
          project builds from your feed.
        </p>
      </div>
    </div>
  );
}
