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
    <div className="mx-auto max-w-md py-10 px-4">
      <Card className="p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-xl font-bold text-slate-900">
              {title}
            </h1>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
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
          <div className="mt-5 rounded-xl border border-indigo-100 bg-indigo-50/70 p-3.5 text-xs text-indigo-950">
            <div className="font-bold">Local Dev Fallback Accounts:</div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmail("admin@hillgreen.edu");
                  setPassword("admin1234");
                }}
                className="rounded-lg bg-white px-2.5 py-1 font-semibold text-indigo-700 shadow-sm hover:bg-indigo-100"
              >
                Super Admin
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail("verifier@hillgreen.edu");
                  setPassword("verify1234");
                }}
                className="rounded-lg bg-white px-2.5 py-1 font-semibold text-indigo-700 shadow-sm hover:bg-indigo-100"
              >
                Verifier
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail("dj@hillgreen.edu");
                  setPassword("dj1234");
                }}
                className="rounded-lg bg-white px-2.5 py-1 font-semibold text-indigo-700 shadow-sm hover:bg-indigo-100"
              >
                DJ Operator
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
