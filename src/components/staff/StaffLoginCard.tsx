"use client";

import React, { useState } from "react";
import { KeyRound, Shield } from "lucide-react";
import { Button, Card, Input, Label } from "@/components/ui";

interface StaffLoginCardProps {
  title: string;
  subtitle: string;
  isMockMode: boolean;
  onSuccess: () => void;
}

export function StaffLoginCard({
  title,
  subtitle,
  isMockMode,
  onSuccess,
}: StaffLoginCardProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
      } else {
        onSuccess();
      }
    } catch {
      setError("Network error signing in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-carnival-grid px-4 py-12">
      <div className="mx-auto max-w-md">
        <Card className="overflow-hidden border-[#3b1d7a]/15 bg-[#fffdf9]">
          <div className="h-2 w-full border-b border-[#3b1d7a]/15 bg-[#ffc72c]" />
          <div className="p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#3b1d7a] text-[#ffc72c]">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-[family-name:var(--font-display)] text-xl font-extrabold tracking-tight text-[#251052]">
                  {title}
                </h1>
                <p className="text-xs text-[#554472]">{subtitle}</p>
              </div>
            </div>

            {error && (
              <div className="mt-4 rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] px-3.5 py-2.5 text-xs font-medium text-[#a3221e]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              <div>
                <Label htmlFor="staffEmail">Staff Email</Label>
                <Input
                  id="staffEmail"
                  type="email"
                  required
                  placeholder="admin@hillgreen.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="staffPassword">Password</Label>
                <Input
                  id="staffPassword"
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                <KeyRound className="h-4 w-4" />
                {loading ? "Signing in..." : "Sign In"}
              </Button>
            </form>

            {isMockMode && (
              <div className="mt-5 rounded-2xl border border-[#3b1d7a]/15 bg-[#f6efe5] p-3.5 text-xs text-[#251052]">
                <div className="font-bold text-[#3b1d7a]">
                  Local Dev Fallback Accounts:
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEmail("admin@hillgreen.edu");
                      setPassword("admin1234");
                    }}
                    className="rounded-full border border-[#3b1d7a]/20 bg-[#fff4d1] px-3 py-1 font-semibold text-[#251052] transition-colors hover:bg-[#ffc72c] cursor-pointer"
                  >
                    Super Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail("verifier@hillgreen.edu");
                      setPassword("verify1234");
                    }}
                    className="rounded-full border border-[#3b1d7a]/20 bg-[#fff4d1] px-3 py-1 font-semibold text-[#251052] transition-colors hover:bg-[#ffc72c] cursor-pointer"
                  >
                    Verifier
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail("dj@hillgreen.edu");
                      setPassword("dj1234");
                    }}
                    className="rounded-full border border-[#3b1d7a]/20 bg-[#fff4d1] px-3 py-1 font-semibold text-[#251052] transition-colors hover:bg-[#ffc72c] cursor-pointer"
                  >
                    DJ Operator
                  </button>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
