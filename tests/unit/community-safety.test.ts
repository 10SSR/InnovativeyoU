import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  checkSpam,
  computeIsMinor,
  extractMentions,
  hasPersonalContactInfo,
  stripImageExif,
  validateUsernameFormat,
} from "@/lib/community/safety";

describe("community safety helpers", () => {
  it("validates username format and rejects reserved names", () => {
    expect(validateUsernameFormat("aarav.builds").ok).toBe(true);
    expect(validateUsernameFormat("ab").ok).toBe(false);
    expect(validateUsernameFormat("admin").ok).toBe(false);
    expect(validateUsernameFormat("innovativeyou").ok).toBe(false);
    expect(validateUsernameFormat("bad..name").ok).toBe(false);
    expect(validateUsernameFormat(".leadingdot").ok).toBe(false);
  });

  it("computes isMinor accurately from date of birth", () => {
    const minorYear = new Date().getUTCFullYear() - 15;
    const adultYear = new Date().getUTCFullYear() - 25;
    const tooYoungYear = new Date().getUTCFullYear() - 10;

    const minorRes = computeIsMinor(`${minorYear}-06-15`);
    expect(minorRes.ok).toBe(true);
    expect(minorRes.isMinor).toBe(true);

    const adultRes = computeIsMinor(`${adultYear}-01-01`);
    expect(adultRes.ok).toBe(true);
    expect(adultRes.isMinor).toBe(false);

    const tooYoungRes = computeIsMinor(`${tooYoungYear}-01-01`);
    expect(tooYoungRes.ok).toBe(false);
  });

  it("flags spam: repeated text, excessive links, banned phrases", () => {
    expect(checkSpam("Check out my cool Arduino line follower!").flagged).toBe(false);
    expect(
      checkSpam("Check out my cool Arduino line follower!", [
        "Check out my cool Arduino line follower!",
      ]).reasons
    ).toContain("repeated_text");
    expect(
      checkSpam(
        "https://a.com https://b.com https://c.com https://d.com spam links"
      ).reasons
    ).toContain("too_many_links");
    expect(checkSpam("Hey bro free money fast!").reasons).toContain("banned_phrase");
  });

  it("extracts @mentions without duplicates", () => {
    expect(extractMentions("Thanks @aarav.builds and @meera_bot and @aarav.builds!")).toEqual([
      "aarav.builds",
      "meera_bot",
    ]);
  });

  it("detects personal contact info (email/phone)", () => {
    expect(hasPersonalContactInfo("Reach me at maker@example.com")).toBe(true);
    expect(hasPersonalContactInfo("Call 9876543210")).toBe(true);
    expect(hasPersonalContactInfo("Using ESP32 at 3.3V")).toBe(false);
  });

  it("strips JPEG APP1 EXIF segment while preserving SOI and SOS data", () => {
    const soi = Buffer.from([0xff, 0xd8]);
    const app1Payload = Buffer.from("Exif\0\0FAKEGPS");
    const app1Len = Buffer.alloc(2);
    app1Len.writeUInt16BE(app1Payload.length + 2, 0);
    const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), app1Len, app1Payload]);
    const sos = Buffer.from([0xff, 0xda, 0x00, 0x04, 0x11, 0x22, 0xff, 0xd9]);

    const input = Buffer.concat([soi, app1, sos]);
    const cleaned = stripImageExif(input, "image/jpeg");
    expect(cleaned.includes(Buffer.from("FAKEGPS"))).toBe(false);
    expect(cleaned.subarray(0, 2).equals(soi)).toBe(true);
    expect(cleaned.includes(sos)).toBe(true);
  });
});
