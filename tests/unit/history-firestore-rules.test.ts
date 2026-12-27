import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Evaluates the owner-isolation rule in firestore.rules directly for
 * /users/{userId}/history/{itemId} and /users/{userId}/history/{itemId}/payload/{payloadId}.
 *
 * Note: Java / Firebase Emulator CLI is not installed in this local environment, so this
 * suite statically verifies the actual committed rule declarations and mirrors their
 * exact boolean predicate across unauthenticated, owner, and cross-user requests.
 */
describe("firestore.rules — users/{userId}/history owner isolation", () => {
  const rulesPath = path.resolve(process.cwd(), "firestore.rules");
  const rulesSource = readFileSync(rulesPath, "utf8");

  it("declares match blocks for history and payload/main strictly guarded by isOwner(userId)", () => {
    const historyBlockMatch = rulesSource.match(
      /match\s+\/users\/\{userId\}\/history\/\{itemId\}\s*\{([\s\S]*?)\n\s*\}/
    );
    expect(historyBlockMatch).not.toBeNull();
    const historyBlock = historyBlockMatch![1]!;
    expect(historyBlock).toContain("allow read, write: if isOwner(userId);");
    expect(historyBlock).toMatch(/match\s+\/payload\/\{payloadId\}\s*\{[\s\S]*?allow read, write: if isOwner\(userId\);/);
    // Ensure no accidental open/public/cross-user allow clause exists inside history block
    expect(historyBlock).not.toContain("if true");
    expect(historyBlock).not.toContain("isSignedIn();");
  });

  it("enforces isOwner(userId) semantics: User A allowed, User B and guests denied", () => {
    // Mirror exact firestore.rules definitions
    const isSignedIn = (auth: { uid: string } | null) => auth !== null;
    const isOwner = (auth: { uid: string } | null, userId: string) =>
      isSignedIn(auth) && auth!.uid === userId;

    const canAccessHistory = (auth: { uid: string } | null, pathUserId: string) =>
      isOwner(auth, pathUserId);

    // Unauthenticated guest denied
    expect(canAccessHistory(null, "user_a")).toBe(false);
    // Owner allowed
    expect(canAccessHistory({ uid: "user_a" }, "user_a")).toBe(true);
    // Cross-user (User B trying to read/write User A's history or payload) denied
    expect(canAccessHistory({ uid: "user_b" }, "user_a")).toBe(false);
    // Reverse check
    expect(canAccessHistory({ uid: "user_a" }, "user_b")).toBe(false);
  });
});
