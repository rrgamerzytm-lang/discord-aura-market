import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/lib/auth";

const RETURN_KEY = "decors:return-to";
const safePath = (v: unknown): string | null => (typeof v === "string" && v.startsWith("/") && !v.startsWith("//") ? v : null);

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => {
    const r = safePath(s["redirect"]);
    return r ? { redirect: r } : {};
  },
  head: () => ({
    meta: [
      { title: "Sign in — Decors" },
      { name: "description", content: "Sign in to Decors to track orders and manage your account." },
      { property: "og:title", content: "Sign in — Decors" },
      { property: "og:description", content: "Sign in to Decors to track orders and manage your account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function GoogleLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" style={{ width: 18, height: 18 }}>
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

// Both provider buttons share one size; the colours follow Google's dark theme.
const providerButton =
  "h-11 w-full gap-2.5 rounded-xl border border-[#8E918F] bg-[#131314] px-3 text-sm font-medium text-[#E3E3E3] hover:bg-[#1f1f21] hover:text-[#E3E3E3]";

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [busy, setBusy] = useState<"google" | "lovable" | null>(null);

  useEffect(() => {
    if (loading || !user) return;
    const target = search.redirect ?? safePath(window.sessionStorage.getItem(RETURN_KEY)) ?? "/";
    window.sessionStorage.removeItem(RETURN_KEY);
    void navigate({ href: target, replace: true });
  }, [user, loading, search.redirect, navigate]);

  async function signIn(provider: "google" | "lovable") {
    setBusy(provider);
    if (search.redirect) window.sessionStorage.setItem(RETURN_KEY, search.redirect);
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: `${window.location.origin}/auth` });
    if ("error" in result && result.error) {
      toast.error("Sign-in didn't complete. Please try again.");
      setBusy(null);
    }
  }

  return (
    <div className="page-enter mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-12">
      <div className="glass w-full rounded-3xl p-8 text-center">
        <Logo className="justify-center" />
        <h1 className="mt-5 text-2xl font-bold">Sign in to Decors</h1>
        <p className="mt-2 text-sm text-muted-foreground">Track your orders, leave reviews and manage your account.</p>
        <div className="mt-7 space-y-3">
          <Button type="button" variant="outline" className={providerButton} disabled={busy !== null} onClick={() => void signIn("google")}>
            <GoogleLogo />
            Continue with Google
          </Button>
          <Button type="button" variant="outline" className={providerButton} disabled={busy !== null} onClick={() => void signIn("lovable")}>
            <LovableMark className="size-[18px]" />
            Continue with Lovable
          </Button>
        </div>
        <p className="mt-6 text-xs text-muted-foreground">
          Just browsing?{" "}
          <Link to="/shop" className="font-medium text-primary-glow underline-offset-4 hover:underline">
            Back to the shop
          </Link>
        </p>
      </div>
    </div>
  );
}
