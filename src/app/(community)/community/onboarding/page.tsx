"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Check, Loader2, Shield, Upload, X } from "lucide-react";
import { INTEREST_TAGS } from "@/lib/community/constants";
import { CommunityAvatar } from "@/components/community/community-avatar";
import { useCommunity } from "@/components/community/community-context";
import { toast } from "@/components/ui/toast";

export default function CommunityOnboardingPage() {
  const router = useRouter();
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  const { authReady, isSignedIn, profile, profileLoading, refreshProfile } = useCommunity();
  const isEditing = Boolean(profile?.onboarded);

  const [username, setUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    error?: string;
  }>({ checking: false, available: null });
  const [displayName, setDisplayName] = useState("");
  const [photoURL, setPhotoURL] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [bio, setBio] = useState("");
  const [link, setLink] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [dob, setDob] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [hideLikeCounts, setHideLikeCounts] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    const t = window.setTimeout(() => {
      setUsername(profile.username);
      setDisplayName(profile.displayName);
      setPhotoURL(profile.photoURL);
      setBio(profile.bio);
      setLink(profile.link);
      setInterests(profile.interests ?? []);
      setIsPrivate(profile.isPrivate);
      setHideLikeCounts(profile.hideLikeCounts);
    }, 0);
    return () => window.clearTimeout(t);
  }, [profile]);

  // Live username availability check during onboarding
  useEffect(() => {
    if (isEditing) return;
    const trimmed = username.trim().toLowerCase();
    if (trimmed.length < 3) {
      return;
    }
    const timer = window.setTimeout(async () => {
      setUsernameStatus({ checking: true, available: null });
      try {
        const res = await fetch(
          `/api/community/username-check?username=${encodeURIComponent(trimmed)}`
        );
        const data = await res.json();
        setUsernameStatus({
          checking: false,
          available: Boolean(data.available),
          error: data.error,
        });
      } catch {
        setUsernameStatus({ checking: false, available: null });
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [username, isEditing]);

  const toggleInterest = (tag: string) => {
    setInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/community/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not upload photo.");
        return;
      }
      setPhotoURL(data.url);
      toast("Profile photo uploaded", { type: "success" });
    } catch {
      setError("Upload failed. Please try again.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(
        isEditing ? "/api/community/me" : "/api/community/onboarding",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isEditing
              ? { displayName, photoURL, bio, link, interests, isPrivate, hideLikeCounts }
              : {
                  username: username.trim().toLowerCase(),
                  displayName,
                  photoURL,
                  bio,
                  link,
                  interests,
                  dob,
                  isPrivate,
                  hideLikeCounts,
                }
          ),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not save your profile.");
        return;
      }
      await refreshProfile();
      toast(isEditing ? "Profile updated!" : "Welcome to Innovators!", { type: "success" });
      const uname = data.profile?.username || username.trim().toLowerCase();
      router.push(`/community/profile/${uname}`);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!hydrated || !authReady || profileLoading) {
    return (
      <div className="mx-auto max-w-lg py-6">
        <div className="iyu-comm-card h-96 animate-pulse p-6" />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-md py-10">
        <div className="iyu-comm-card space-y-4 p-8 text-center">
          <h1 className="font-heading text-xl font-bold text-text">Sign in to join Innovators</h1>
          <p className="text-sm text-muted">
            Create or sign in to your InnovativeyoU account to set up your maker profile.
          </p>
          <Link
            href="/sign-in?next=/community/onboarding"
            className="iyu-comm-btn-primary inline-flex w-full items-center justify-center px-5 text-sm"
            data-testid="community-onboarding-signin"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-text">
          {isEditing ? "Edit Innovator Profile" : "Join Innovators"}
        </h1>
        <p className="text-sm text-muted">
          {isEditing
            ? "Update your public profile details and privacy controls."
            : "Choose your unique handle and tell fellow makers what you build."}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="iyu-comm-card space-y-5 p-5 sm:p-6"
        data-testid="community-onboarding-form"
      >
        {/* Photo upload */}
        <div className="flex items-center gap-4">
          <CommunityAvatar src={photoURL} alt={displayName || "Avatar"} size="xl" />
          <div className="space-y-2">
            <label className="iyu-comm-btn-secondary inline-flex cursor-pointer items-center gap-2 px-4 text-xs">
              <Upload className="h-4 w-4" aria-hidden="true" />
              {uploadingPhoto ? "Uploading…" : "Upload photo"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handlePhotoUpload}
                className="sr-only"
                data-testid="community-onboarding-photo"
              />
            </label>
            <p className="text-[11px] text-muted">
              Max 8 MB. Location metadata (EXIF) is stripped automatically.
            </p>
          </div>
        </div>

        {/* Username */}
        <div>
          <label htmlFor="comm-username" className="mb-1 block text-xs font-semibold text-text">
            Username
          </label>
          <input
            id="comm-username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            disabled={isEditing}
            placeholder="e.g. aarav.builds"
            required
            className="iyu-comm-input disabled:opacity-60"
            data-testid="community-onboarding-username"
          />
          {!isEditing && username.trim().length >= 3 && (
            <p className="mt-1 flex items-center gap-1.5 text-xs" data-testid="community-username-status">
              {usernameStatus.checking ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" />
                  <span className="text-muted">Checking availability…</span>
                </>
              ) : usernameStatus.available ? (
                <>
                  <Check className="h-3.5 w-3.5 text-success" />
                  <span className="text-success">@{username.trim().toLowerCase()} is available</span>
                </>
              ) : usernameStatus.available === false ? (
                <>
                  <X className="h-3.5 w-3.5 text-danger" />
                  <span className="text-danger">{usernameStatus.error || "Not available"}</span>
                </>
              ) : null}
            </p>
          )}
        </div>

        {/* Display name */}
        <div>
          <label htmlFor="comm-display-name" className="mb-1 block text-xs font-semibold text-text">
            Display name
          </label>
          <input
            id="comm-display-name"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Your name or lab name"
            required
            maxLength={60}
            className="iyu-comm-input"
            data-testid="community-onboarding-display-name"
          />
        </div>

        {/* Age gate (onboarding only; DOB is discarded after computing isMinor) */}
        {!isEditing && (
          <div className="rounded-xl border border-border bg-surface-2/60 p-3.5">
            <label htmlFor="comm-dob" className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-text">
              <Shield className="h-4 w-4 text-accent" aria-hidden="true" />
              Date of birth (age gate)
            </label>
            <input
              id="comm-dob"
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              required
              className="iyu-comm-input mt-1 bg-surface"
              data-testid="community-onboarding-dob"
            />
            <p className="mt-1.5 text-[11px] text-muted">
              We never store or display your date of birth — only whether you are under 18.
              Under-18 accounts are set to private by default and hidden from stranger suggestions.
            </p>
          </div>
        )}

        {/* Bio */}
        <div>
          <label htmlFor="comm-bio" className="mb-1 block text-xs font-semibold text-text">
            Bio
          </label>
          <textarea
            id="comm-bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={280}
            placeholder="What are you building? (Do not include phone or email.)"
            className="iyu-comm-input resize-none"
            data-testid="community-onboarding-bio"
          />
        </div>

        {/* Link */}
        <div>
          <label htmlFor="comm-link" className="mb-1 block text-xs font-semibold text-text">
            Link (optional)
          </label>
          <input
            id="comm-link"
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://github.com/yourhandle"
            className="iyu-comm-input"
            data-testid="community-onboarding-link"
          />
        </div>

        {/* Interests */}
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-text">Interests</legend>
          <div className="flex flex-wrap gap-2">
            {INTEREST_TAGS.map((tag) => {
              const active = interests.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleInterest(tag)}
                  aria-pressed={active}
                  className={`min-h-[38px] rounded-full border px-3 text-xs font-medium transition-colors ${
                    active
                      ? "border-primary bg-primary text-primary-fg"
                      : "border-border bg-surface-2 text-text hover:bg-bg"
                  }`}
                  data-testid={`community-interest-${tag.toLowerCase().replace(/[^a-z0-9]/g, "-")}`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Privacy toggles */}
        <div className="space-y-2 border-t border-border pt-4">
          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 text-sm">
            <span>
              <strong className="block font-medium text-text">Private account</strong>
              <span className="text-xs text-muted">
                Only approved followers can see your posts.
              </span>
            </span>
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="h-5 w-5 accent-primary"
              data-testid="community-onboarding-private"
            />
          </label>

          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 text-sm">
            <span>
              <strong className="block font-medium text-text">Hide like counts</strong>
              <span className="text-xs text-muted">
                Reduce social pressure when browsing your feed.
              </span>
            </span>
            <input
              type="checkbox"
              checked={hideLikeCounts}
              onChange={(e) => setHideLikeCounts(e.target.checked)}
              className="h-5 w-5 accent-primary"
              data-testid="community-onboarding-hide-likes"
            />
          </label>
        </div>

        {error && (
          <p className="text-sm text-danger" role="alert" data-testid="community-onboarding-error">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || (!isEditing && usernameStatus.available === false)}
          className="iyu-comm-btn-primary w-full text-sm"
          data-testid="community-onboarding-submit"
        >
          {submitting
            ? "Saving…"
            : isEditing
              ? "Save changes"
              : "Complete profile"}
        </button>
      </form>
    </div>
  );
}
