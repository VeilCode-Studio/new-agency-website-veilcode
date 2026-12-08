import { z } from "zod";
import { blogPostInputSchema } from "@/lib/blog/validation";

const slug = z.string().max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const locationKey = z.string().max(121).refine((path) => {
  const segments = path.split("/");
  return segments.length <= 2 && segments.every((segment) => slug.safeParse(segment).success);
});
const text = z.string().trim().max(8000);
const required = text.min(1);
const link = text.refine((value) => /^\/(?![\\/])[^\\\s]*$/.test(value) || /^https:\/\/[^\\\s]+$/.test(value), "Enter a site path or HTTPS URL.");
const list = <T extends z.ZodType>(item: T) => z.array(item).max(40);
const image = link.refine((value) => value.startsWith("/") || value.startsWith("https://res.cloudinary.com/"), "Use a site image or Cloudinary URL.");

export const locationContent = z.object({
  body: blogPostInputSchema.shape.body.optional(),
  countryName: required,
  shortName: required,
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  metaTitle: required,
  metaDescription: required,
  ogImage: image.optional(),
  heroImage: image.optional(),
  heroImageAlt: text.optional(),
  eyebrow: text,
  locationBadge: text.optional(),
  h1: required,
  heroCopy: required,
  primaryCtaLabel: text.optional(),
  primaryCtaHref: link.optional(),
  secondaryCtaLabel: text.optional(),
  secondaryCtaHref: link.optional(),
  statLine: text.optional(),
  stats: list(text).optional(),
  whyTitle: text.optional(),
  painPoints: list(z.union([text, z.object({ title: required, body: required })])),
  deliveryTitle: text.optional(),
  deliveryNotes: list(text),
  pricingContext: required,
  detailTitle: text.optional(),
  detailSections: list(z.object({ title: required, body: required, ctaLabel: text.optional(), ctaHref: link.optional() })).optional(),
  industriesTitle: text.optional(),
  industries: list(z.union([text, z.object({ title: required, desc: required, href: link.optional() })])),
  servicesTitle: text.optional(),
  serviceCards: list(z.object({ title: required, desc: required, href: link, accentClass: z.enum(["text-svc-web", "text-svc-mobile", "text-svc-ai"]).optional() })).optional(),
  serviceFocus: list(text),
  portfolioTitle: text.optional(),
  portfolioItems: list(z.object({ slug: required, relevanceNote: required })).optional(),
  portfolioCta: text.optional(),
  faqTitle: text.optional(),
  faqs: list(z.object({ question: required, answer: required, link: z.object({ text: required, href: link }).optional() })),
  ctaLabel: required,
  ctaCopy: required,
  ctaBody: text.optional(),
  crossMarketLabel: text.optional(),
  crossMarketLinks: list(z.object({ label: required, href: link })).optional(),
});
export type LocationContent = z.infer<typeof locationContent>;

export const locationDraft = locationContent.extend({
  countryName: required,
  shortName: text.default(""),
  countryCode: z.union([locationContent.shape.countryCode, z.literal("")]).default(""),
  metaTitle: text.default(""),
  metaDescription: text.default(""),
  h1: text.default(""),
  heroCopy: text.default(""),
  pricingContext: text.default(""),
  ctaCopy: text.default(""),
  ctaLabel: text.default(""),
});
