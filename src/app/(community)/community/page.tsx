import { FeedClient } from "@/components/community/feed-client";

export default function CommunityHomePage() {
  return (
    <>
      <h1 className="sr-only">Innovators Community</h1>
      <FeedClient />
    </>
  );
}
