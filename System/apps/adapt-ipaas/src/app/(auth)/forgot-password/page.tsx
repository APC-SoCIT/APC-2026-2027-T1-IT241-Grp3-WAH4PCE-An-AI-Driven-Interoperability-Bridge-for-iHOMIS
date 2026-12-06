import Link from "next/link";

/**
 * Static help page. Accounts are created and managed by a facility administrator
 * (there is no self-service reset or email flow), so this tells staff who to contact.
 */
export default function ForgotPasswordPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-ink">Reset your password</h1>
      <p className="mt-1 mb-6 text-[16px] text-ink-2">
        Password resets are handled by your facility administrator. Ask them to reset your password, then sign in
        with the new one.
      </p>

      <Link href="/login" className="ipaas-btn ipaas-btn-primary w-full">
        Back to sign in
      </Link>
    </div>
  );
}
