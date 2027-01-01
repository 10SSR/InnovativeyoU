import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("firestore.rules & storage.rules hardening", () => {
  const firestoreRules = readFileSync(path.resolve(process.cwd(), "firestore.rules"), "utf8");
  const storageRules = readFileSync(path.resolve(process.cwd(), "storage.rules"), "utf8");

  it("blocks unauthenticated direct client creates on spam-prone collections", () => {
    for (const col of [
      "bulk_quotes",
      "search_logs",
      "contact_messages",
      "newsletter_subscribers",
    ]) {
      const pattern = new RegExp(`match\\s+\\/${col}\\/\\{[^}]+\\}\\s*\\{[\\s\\S]*?allow create:\\s*if false;`);
      expect(firestoreRules, `${col} should deny direct client create`).toMatch(pattern);
    }
  });

  it("prevents review self-approval and arbitrary custom_requests status changes", () => {
    expect(firestoreRules).toMatch(/match\s+\/reviews\/\{reviewId\}[\s\S]*?'is_approved'/);
    expect(firestoreRules).toMatch(/match\s+\/reviews\/\{reviewId\}[\s\S]*?is_approved == false/);
    expect(firestoreRules).toMatch(
      /match\s+\/custom_requests\/\{requestId\}[\s\S]*?request\.resource\.data\.status == 'cancelled'/
    );
  });

  it("enforces owner/privacy guards on users, posts, groups, stories, challenges, conversations, studioProjects", () => {
    expect(firestoreRules).toMatch(/match\s+\/users\/\{userId\}\s*\{\s*allow read: if isOwner\(userId\) \|\| isAdmin\(\);/);
    expect(firestoreRules).toMatch(/match\s+\/groups\/\{gid\}[\s\S]*?members\/\$\(request\.auth\.uid\)/);
    expect(firestoreRules).toMatch(/match\s+\/stories\/\{storyId\}[\s\S]*?expiresAt > request\.time/);
    expect(firestoreRules).toMatch(
      /match\s+\/challenges\/\{cid\}[\s\S]*?request\.resource\.data\.authorUid == request\.auth\.uid/
    );
    expect(firestoreRules).toMatch(
      /match\s+\/conversations\/\{cid\}[\s\S]*?hasAny\(\['memberUids', 'type'\]\)/
    );
    expect(firestoreRules).toMatch(
      /match\s+\/studioProjects\/\{studioProjectId\}[\s\S]*?hasAny\(\[\s*'ownerUid', 'status', 'approvedAt', 'createdAt'/
    );
  });

  it("restricts storage MIME types and splits delete from create/update", () => {
    expect(storageRules).toContain("function isRasterImage()");
    expect(storageRules).toContain("image/(jpeg|png|webp)");
    expect(storageRules).not.toContain("image/.*");
    expect(storageRules).toMatch(/match\s+\/avatars\/\{userId\}[\s\S]*?allow create, update:[\s\S]*?allow delete:/);
    expect(storageRules).toMatch(/match\s+\/project-files\/\{userId\}[\s\S]*?allow read, delete:/);
  });
});
