import { Trophy } from "lucide-react";

export default function ChallengesComingSoonPage() {
  return (
    <div className="mx-auto max-w-lg py-8">
      <div className="iyu-comm-card flex flex-col items-center gap-3 p-10 text-center">
        <Trophy className="h-10 w-10 text-muted" aria-hidden="true" />
        <h1 className="font-heading text-xl font-bold text-text">Challenges</h1>
        <p className="text-sm text-muted">
          Community build challenges with entries, voting, and leaderboards arrive in Phase 2.
        </p>
      </div>
    </div>
  );
}
