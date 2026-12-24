import { Users } from "lucide-react";

export default function GroupsComingSoonPage() {
  return (
    <div className="mx-auto max-w-lg py-8">
      <div className="iyu-comm-card flex flex-col items-center gap-3 p-10 text-center">
        <Users className="h-10 w-10 text-muted" aria-hidden="true" />
        <h1 className="font-heading text-xl font-bold text-text">Groups</h1>
        <p className="text-sm text-muted">
          Topic and college maker groups arrive in Phase 2. You can already tag posts by topic
          and discover them in Explore and Search.
        </p>
      </div>
    </div>
  );
}
