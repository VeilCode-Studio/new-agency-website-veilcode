import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import sanitizeHtml from "sanitize-html";
import { db } from "@/db/drizzle";
import { admins, newsletterCampaigns, newsletterSubscriptionTable } from "@/db/schema";
import { isBootstrapAdminEmail } from "@/lib/auth/admin";
import { cloudinary, CLOUDINARY_UPLOAD_FOLDER } from "@/lib/cloudinary";
import { resend } from "@/lib/resend";
import { buildCampaignHtml, generateUnsubscribeToken } from "@/lib/email/campaignTemplate";
import { setChatbotEnabled } from "@/lib/chatbot/settings.server";
import { authorizeAgent, type AgentIdentity } from "./control";
import { runMutation } from "./operations";

export async function manageAccess(identity: AgentIdentity, input: { action: "list" | "add" | "remove"; email?: string; name?: string; requestKey?: string }) {
  const actor = await authorizeAgent(identity, input.action === "remove" ? ["access", "delete"] : ["access"]);
  if (input.action === "list") return { records: await db.select({ id: admins.id, email: admins.email, name: admins.name }).from(admins).limit(100) };
  if (!input.email || !input.requestKey) throw new Error("email and requestKey are required.");
  const email = input.email.toLowerCase();
  if (input.action === "remove" && (email === actor.email || isBootstrapAdminEmail(email))) throw new Error("Agents cannot remove their own account or the website owner's access.");
  return runMutation(actor.connectionId, "manage_team_access", input.requestKey, input, async () => {
    await authorizeAgent(identity, input.action === "remove" ? ["access", "delete"] : ["access"]);
    if (input.action === "add") {
      const [row] = await db.insert(admins).values({ email, name: input.name || null, addedBy: actor.email }).onConflictDoNothing().returning({ id: admins.id });
      return { email, added: Boolean(row) };
    }
    const removed = await db.delete(admins).where(eq(admins.email, email)).returning({ id: admins.id });
    revalidatePath("/admin/access");
    return { email, removed: removed.length > 0 };
  });
}

export async function changeChatbot(identity: AgentIdentity, enabled: boolean, requestKey: string) {
  const actor = await authorizeAgent(identity, ["settings"]);
  return runMutation(actor.connectionId, "set_chatbot_enabled", requestKey, { enabled }, async () => {
    await authorizeAgent(identity, ["settings"]);
    await setChatbotEnabled(enabled);
    revalidatePath("/admin/settings");
    return { enabled };
  });
}

export async function uploadImage(identity: AgentIdentity, input: { base64: string; folder: string; requestKey: string }) {
  const actor = await authorizeAgent(identity, ["media"]);
  const bytes = Buffer.from(input.base64, "base64");
  if (!bytes.length || bytes.length > 2 * 1024 * 1024 || bytes.toString("base64") !== input.base64) throw new Error("Provide canonical base64 for an image of at most 2 MiB.");
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp = bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!png && !jpeg && !webp) throw new Error("Only PNG, JPEG and WebP image bytes are accepted.");
  const mime = png ? "image/png" : jpeg ? "image/jpeg" : "image/webp";
  return runMutation(actor.connectionId, "upload_image", input.requestKey, input, async () => {
    await authorizeAgent(identity, ["media"]);
    const uploaded = await cloudinary.uploader.upload(`data:${mime};base64,${input.base64}`, {
      folder: `${CLOUDINARY_UPLOAD_FOLDER}/${input.folder}`, resource_type: "image", allowed_formats: ["png", "jpg", "webp"],
    });
    return { url: uploaded.secure_url, publicId: uploaded.public_id, width: uploaded.width, height: uploaded.height };
  });
}
export async function deleteImage(identity: AgentIdentity, publicId: string, requestKey: string) {
  const actor = await authorizeAgent(identity, ["media", "delete", "publish"]);
  if (!publicId.startsWith(`${CLOUDINARY_UPLOAD_FOLDER}/`) || publicId.includes("..")) throw new Error("Only images in the website's Cloudinary folder can be deleted.");
  return runMutation(actor.connectionId, "delete_image", requestKey, { publicId }, async () => {
    await authorizeAgent(identity, ["media", "delete", "publish"]);
    const result = await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
    return { publicId, result: result.result };
  });
}

export async function sendCampaign(identity: AgentIdentity, id: number, expectedUpdatedAt: string, requestKey: string) {
  const actor = await authorizeAgent(identity, ["campaigns", "send"]);
  const frontendUrl = process.env.FRONTEND_URL;
  if (!frontendUrl || !/^https?:\/\//.test(frontendUrl)) throw new Error("FRONTEND_URL must be configured before sending.");
  return runMutation(actor.connectionId, "send_campaign", requestKey, { id, expectedUpdatedAt }, async () => {
    await authorizeAgent(identity, ["campaigns", "send"]);
    // Claim the exact draft atomically; competing requests cannot send it twice.
    const [campaign] = await db.update(newsletterCampaigns).set({ status: "sending", updatedAt: new Date() }).where(and(
      eq(newsletterCampaigns.id, id), eq(newsletterCampaigns.status, "draft"),
      sql`date_trunc('milliseconds', ${newsletterCampaigns.updatedAt}) = ${new Date(expectedUpdatedAt)}`,
    )).returning();
    if (!campaign) throw new Error("Campaign changed or is not a draft. Read it again before sending.");
    let sent = 0;
    let failed = 0;
    let cursor = 0;
    try {
      while (true) {
        // Turning Send off halts the next batch, even for an active request.
        await authorizeAgent(identity, ["campaigns", "send"]);
        const batch = await db.select({ id: newsletterSubscriptionTable.id, email: newsletterSubscriptionTable.email }).from(newsletterSubscriptionTable)
          .where(and(eq(newsletterSubscriptionTable.subscribed, true), sql`${newsletterSubscriptionTable.id} > ${cursor}`)).orderBy(newsletterSubscriptionTable.id).limit(50);
        if (!batch.length) break;
        const emails = batch.map(subscriber => ({
          from: "VeilCode <frank@veilcode.studio>", to: subscriber.email, subject: campaign.subject,
          html: sanitizeHtml(buildCampaignHtml({ subject: campaign.subject, previewText: campaign.previewText, body: campaign.body, toEmail: subscriber.email,
            unsubscribeUrl: `${frontendUrl}/api/newsletter/unsubscribe?email=${encodeURIComponent(subscriber.email)}&token=${generateUnsubscribeToken(subscriber.email)}`, frontendUrl }), {
            allowedTags: [...sanitizeHtml.defaults.allowedTags, "img"], allowedAttributes: { "*": ["style", "class"], a: ["href"], img: ["src", "alt", "width", "height"], table: ["width", "cellpadding", "cellspacing"], td: ["align"] },
          }),
        }));
        const { error } = await resend.batch.send(emails, { idempotencyKey: `mcp-${id}-${batch[0].id}` });
        if (error) { failed += batch.length; throw new Error("Email provider rejected a batch. Inspect campaign status before taking further action."); }
        sent += batch.length;
        cursor = batch[batch.length - 1].id;
        await db.update(newsletterCampaigns).set({ sentCount: sent, failedCount: failed }).where(eq(newsletterCampaigns.id, id));
      }
      await db.update(newsletterCampaigns).set({ status: "sent", sentAt: new Date(), sentCount: sent, failedCount: failed, updatedAt: new Date() }).where(eq(newsletterCampaigns.id, id));
      revalidatePath("/admin/newsletter");
      return { id, sent, failed };
    } catch (error) {
      await db.update(newsletterCampaigns).set({ status: "failed", sentCount: sent, failedCount: failed, updatedAt: new Date() }).where(eq(newsletterCampaigns.id, id));
      throw error;
    }
  });
}
