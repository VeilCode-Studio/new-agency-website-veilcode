import { ThemedSignUp } from "@/components/auth/ThemedSignUp";

export default function SignUpPage() {
  return (
    <>
      <p className="workspace-auth-note">Use the email address your team admin added to VeilCode.</p>
      <ThemedSignUp />
    </>
  );
}
