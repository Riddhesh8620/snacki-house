import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "../integrations/client";
import { normalizePhone } from "@/lib/auth";
import { SHOP_NAME } from "@/lib/whatsapp";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: `Sign in — ${SHOP_NAME}` },
      { name: "description", content: "Sign in with your mobile number." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);

  async function sendOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const normalized = normalizePhone(phone);
    const { error } = await supabase.auth.signInWithOtp({ phone: normalized });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPhone(normalized);
    setStep("otp");
    toast.success("OTP sent");
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({
      phone,
      token: otp,
      type: "sms",
    });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Signed in");
    navigate({ to: "/" });
  }

  return (
    <div className="min-h-screen grid place-items-center bg-background px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-lg">
        <h1 className="text-2xl font-bold text-secondary">{SHOP_NAME}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Sign in with your mobile number
        </p>

        {step === "phone" ? (
          <form onSubmit={sendOtp} className="mt-6 space-y-3">
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Mobile number
              </span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile"
                required
                inputMode="numeric"
                className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-base outline-none focus:ring-2 focus:ring-ring"
              />
              <span className="mt-1 block text-[11px] text-muted-foreground">
                We'll send a one-time code over SMS. India numbers get +91 added automatically.
              </span>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {busy ? "Sending…" : "Send OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyOtp} className="mt-6 space-y-3">
            <p className="text-xs text-muted-foreground">Code sent to {phone}</p>
            <input
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              required
              inputMode="numeric"
              placeholder="6-digit code"
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-center text-2xl tracking-[0.4em] outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={busy || otp.length !== 6}
              className="w-full rounded-full bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {busy ? "Verifying…" : "Verify & sign in"}
            </button>
            <button
              type="button"
              onClick={() => setStep("phone")}
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
            >
              Change number
            </button>
          </form>
        )}
      </div>
    </div>
  );
}