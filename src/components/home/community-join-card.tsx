import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";

export function CommunityJoinCard() {
  return (
    <section
      className="iyu-wrap"
      aria-labelledby="home-community-heading"
      style={{ marginTop: 28, marginBottom: 28 }}
    >
      <div className="iyu-glass flex flex-col items-start justify-between gap-5 rounded-3xl p-6 sm:flex-row sm:items-center sm:p-8">
        <div className="max-w-xl space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold text-text">
            <Users className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Innovators Community
          </span>
          <h2 id="home-community-heading" className="font-heading text-2xl font-bold text-text">
            Join the community
          </h2>
          <p className="text-sm text-muted">
            Share builds with live parts lists, ask hardware questions with Ask IU drafts, and
            connect with fellow makers across India.
          </p>
        </div>

        <Link
          href="/community"
          className="iyu-btn iyu-btn--primary inline-flex min-h-[44px] shrink-0 items-center gap-2 px-6"
          data-testid="home-join-community-cta"
        >
          Explore Community
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
