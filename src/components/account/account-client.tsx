"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User,
  MapPin,
  Shield,
  Package,
  LogOut,
  Plus,
  Upload,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { signOut, updatePassword } from "firebase/auth";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { getFirebaseAuth, getFirebaseStorage } from "@/lib/firebase/client";
import type { Address, Profile } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { ThemeSwitch } from "@/components/layout/theme-toggle";

export function AccountClient({
  initialProfile,
  initialAddresses,
}: {
  initialProfile: Profile;
  initialAddresses: Address[];
}) {
  const router = useRouter();
  const [profile, setProfile] = useState(initialProfile);
  const [fullName, setFullName] = useState(initialProfile.full_name ?? "");
  const [phone, setPhone] = useState(initialProfile.phone ?? "");
  const [experienceLevel, setExperienceLevel] = useState<
    "beginner" | "intermediate" | "pro"
  >(initialProfile.preferences?.experienceLevel ?? "beginner");
  const [preferredPlatform, setPreferredPlatform] = useState<
    "arduino" | "esp32" | "pico" | "any"
  >(initialProfile.preferences?.preferredPlatform ?? "any");
  const [preferredVoltage, setPreferredVoltage] = useState<"3.3V" | "5V" | "any">(
    initialProfile.preferences?.preferredVoltage ?? "any"
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [addresses, setAddresses] = useState<Address[]>(initialAddresses);
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [addrForm, setAddrForm] = useState({
    name: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    pincode: "",
    phone: "",
    is_default: false,
  });

  const [newPassword, setNewPassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          phone: phone || null,
          preferences: {
            experienceLevel,
            preferredPlatform,
            preferredVoltage,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setProfile(data.profile);
      toast("Profile updated", { type: "success" });
    } catch (err) {
      toast("Failed to update profile", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast("Invalid file type", { description: "Use JPG, PNG, or WebP.", type: "warning" });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast("File too large", { description: "Max avatar size is 2 MB.", type: "warning" });
      return;
    }
    setUploadingAvatar(true);
    try {
      const storage = getFirebaseStorage();
      const ext = file.name.split(".").pop() || "png";
      const storageRef = ref(storage, `avatars/${profile.id}/avatar-${Date.now()}.${ext}`);
      await uploadBytes(storageRef, file, { contentType: file.type });
      const avatarUrl = await getDownloadURL(storageRef);

      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar_url: avatarUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setProfile(data.profile);
      toast("Avatar updated", { type: "success" });
    } catch (err) {
      toast("Avatar upload failed", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/account/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(addrForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAddresses((prev) => [data.address, ...prev]);
      setShowAddAddress(false);
      setAddrForm({
        name: "",
        line1: "",
        line2: "",
        city: "",
        state: "",
        pincode: "",
        phone: "",
        is_default: false,
      });
      toast("Address saved", { type: "success" });
    } catch (err) {
      toast("Could not save address", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    }
  };

  const handleDeleteAddress = async (id: string) => {
    const res = await fetch(`/api/account/addresses?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      toast("Address removed", { type: "info" });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast("Password must be at least 8 characters", { type: "warning" });
      return;
    }
    try {
      const auth = getFirebaseAuth();
      if (!auth.currentUser) {
        toast("Please sign in again before changing password", { type: "warning" });
        return;
      }
      await updatePassword(auth.currentUser, newPassword);
      setNewPassword("");
      toast("Password updated", { type: "success" });
    } catch (err) {
      toast("Password update failed", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(getFirebaseAuth());
    } catch {
      // ignore client signout error
    }
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/");
    router.refresh();
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirm !== "DELETE") {
      toast("Type DELETE to confirm", { type: "warning" });
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch("/api/account", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast("Account deleted", { description: data.note, type: "info" });
      router.push("/");
      router.refresh();
    } catch (err) {
      toast("Deletion failed", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-bold">Your Account</h1>
          <p className="text-sm text-muted">
            Manage your profile, saved shipping addresses, and security settings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ThemeSwitch variant="labeled" />
          <Link href="/account/guides">
            <Button variant="outline" size="sm" data-testid="account-nav-guides">
              My PDF Guides
            </Button>
          </Link>
          <Link href="/account/custom">
            <Button variant="outline" size="sm" data-testid="account-nav-custom">
              Custom Requests
            </Button>
          </Link>
          {profile.role === "admin" && (
            <Link href="/admin">
              <Button variant="accent" size="sm">
                <ShieldCheck className="h-4 w-4" />
                Admin Panel
              </Button>
            </Link>
          )}
          <Link href="/account/orders">
            <Button variant="outline" size="sm">
              <Package className="h-4 w-4" />
              My Orders
            </Button>
          </Link>
          <Button variant="ghost" size="sm" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              Profile Details
            </CardTitle>
            <CardDescription>
              Tier:{" "}
              <Badge variant={profile.tier === "premium" ? "ai" : "default"}>
                {profile.tier.toUpperCase()}
              </Badge>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-border bg-surface-2 text-lg font-bold text-primary">
                {profile.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name || "Avatar"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (profile.full_name?.[0] || profile.email?.[0] || "U").toUpperCase()
                )}
              </div>
              <label className="cursor-pointer">
                <span className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-medium hover:bg-border/60">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingAvatar ? "Uploading..." : "Upload Avatar"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleAvatarUpload}
                  disabled={uploadingAvatar}
                />
              </label>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted">Email</label>
                <Input value={profile.email ?? ""} disabled className="mt-1 opacity-70" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted">Full Name</label>
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted">Phone</label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  className="mt-1"
                />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border">
                <div>
                  <label className="text-[11px] font-medium text-muted">Experience</label>
                  <select
                    value={experienceLevel}
                    onChange={(e) =>
                      setExperienceLevel(e.target.value as "beginner" | "intermediate" | "pro")
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-border bg-bg px-2 text-xs"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="pro">Pro</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted">Platform</label>
                  <select
                    value={preferredPlatform}
                    onChange={(e) =>
                      setPreferredPlatform(
                        e.target.value as "arduino" | "esp32" | "pico" | "any"
                      )
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-border bg-bg px-2 text-xs"
                  >
                    <option value="any">Any</option>
                    <option value="arduino">Arduino (5V)</option>
                    <option value="esp32">ESP32 (3.3V)</option>
                    <option value="pico">Pico W (3.3V)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted">Logic Rail</label>
                  <select
                    value={preferredVoltage}
                    onChange={(e) =>
                      setPreferredVoltage(e.target.value as "3.3V" | "5V" | "any")
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-border bg-bg px-2 text-xs"
                  >
                    <option value="any">Any</option>
                    <option value="3.3V">3.3V</option>
                    <option value="5V">5V</option>
                  </select>
                </div>
              </div>
              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? "Saving..." : "Save Profile"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="h-5 w-5 text-primary" />
                Saved Addresses
              </CardTitle>
              <CardDescription>Used for fast checkout across India.</CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowAddAddress((v) => !v)}
            >
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {showAddAddress && (
              <form
                onSubmit={handleAddAddress}
                className="space-y-2.5 rounded-xl border border-border bg-surface-2 p-4"
              >
                <Input
                  placeholder="Recipient name"
                  required
                  value={addrForm.name}
                  onChange={(e) => setAddrForm({ ...addrForm, name: e.target.value })}
                />
                <Input
                  placeholder="Address line 1"
                  required
                  value={addrForm.line1}
                  onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
                />
                <Input
                  placeholder="Address line 2 (optional)"
                  value={addrForm.line2}
                  onChange={(e) => setAddrForm({ ...addrForm, line2: e.target.value })}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    placeholder="City"
                    required
                    value={addrForm.city}
                    onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                  />
                  <Input
                    placeholder="State"
                    required
                    value={addrForm.state}
                    onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    placeholder="6-digit Pincode"
                    required
                    value={addrForm.pincode}
                    onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })}
                  />
                  <Input
                    placeholder="10-digit Mobile"
                    required
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={addrForm.is_default}
                    onChange={(e) => setAddrForm({ ...addrForm, is_default: e.target.checked })}
                  />
                  Set as default address
                </label>
                <Button type="submit" size="sm">
                  Save Address
                </Button>
              </form>
            )}

            {addresses.length === 0 ? (
              <p className="text-sm text-muted">No saved addresses yet.</p>
            ) : (
              <div className="space-y-2.5">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="flex items-start justify-between rounded-xl border border-border bg-bg p-3 text-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2 font-medium">
                        {addr.name}
                        {addr.is_default && <Badge variant="primary">Default</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ""}, {addr.city}, {addr.state} -{" "}
                        {addr.pincode}
                      </p>
                      <p className="text-xs text-muted">Phone: {addr.phone}</p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteAddress(addr.id)}
                      aria-label="Delete address"
                    >
                      <Trash2 className="h-4 w-4 text-danger" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            Security &amp; Account Deletion
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          <form onSubmit={handleChangePassword} className="space-y-3">
            <label className="text-xs font-medium text-muted">Change Password</label>
            <Input
              type="password"
              minLength={8}
              placeholder="New password (min 8 characters)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Button type="submit" variant="outline" size="sm">
              Update Password
            </Button>
          </form>

          <div className="space-y-3 rounded-xl border border-danger/30 bg-danger/5 p-4">
            <p className="text-sm font-semibold text-danger">Delete Account</p>
            <p className="text-xs text-muted">
              Permanently deletes your profile, saved projects, and personal files. Type{" "}
              <code className="font-mono text-text">DELETE</code> to confirm.
            </p>
            <div className="flex gap-2">
              <Input
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder="Type DELETE"
              />
              <Button
                type="button"
                variant="danger"
                onClick={handleDeleteAccount}
                disabled={deleting}
              >
                {deleting ? "Deleting..." : "Delete"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
