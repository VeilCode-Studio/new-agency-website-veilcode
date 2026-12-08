import { createHash } from "node:crypto";
import { resend } from "./resend";
import { SITE_URL } from "./seo/site";

export async function sendAdminInvitation(email: string, requestKey: string) {
  const destination = `${SITE_URL}/sign-in`;
  const subject = "You're invited to the VeilCode workspace";
  const text = [
    "You have been granted admin access to the VeilCode Studio website.",
    "",
    "Sign in or create an account using the email address that received this invitation.",
    destination,
    "",
    "Your workspace lets you manage website content and team settings.",
    "If you were not expecting this invitation, you can ignore this email.",
    "",
    "VeilCode Studio",
  ].join("\n");
  const { data, error } = await resend.emails.send({
    from: "VeilCode <frank@veilcode.studio>",
    to: [email],
    subject,
    text,
    html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#29211d;max-width:560px;margin:auto;padding:32px">
      <p style="font-weight:bold">VeilCode Studio</p>
      <h1 style="font-size:26px">You're invited to the workspace</h1>
      <p>You have been granted admin access to the VeilCode Studio website.</p>
      <p>Sign in or create an account using the email address that received this invitation.</p>
      <p style="margin:28px 0"><a href="${destination}" style="background:#0e6555;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Open your workspace</a></p>
      <p>Your workspace lets you manage website content and team settings.</p>
      <p style="font-size:13px;color:#655345">If you were not expecting this invitation, you can ignore this email.</p>
    </div>`,
  }, {
    idempotencyKey: `admin-invitation-${createHash("sha256").update(email + ":" + requestKey).digest("hex")}`,
  });
  if (error || !data?.id) {
    console.error("[admin/invitations] email failed", { name: error?.name });
    return { ok: false as const, error: "The invitation email could not be sent. Try Send invitation again." };
  }
  console.info("[admin/invitations] accepted", { emailId: data.id });
  return { ok: true as const, emailId: data.id };
}
