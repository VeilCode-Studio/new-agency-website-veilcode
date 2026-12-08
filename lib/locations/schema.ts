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

const locationFields = z.object({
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
export const existingSectionSources = ["story", "cities", "painPoints", "services", "delivery", "details", "work", "industries", "pricing", "faqs", "closing", "seo", "markets"] as const;
const sectionBase = {
  id: z.string().regex(/^[a-zA-Z][a-zA-Z0-9-]{0,79}$/),
  label: z.string().max(120).optional(),
  hidden: z.boolean().optional(),
  tone: z.enum(["default", "tinted", "blue", "mint", "dark"]).optional(),
  spacing: z.enum(["default", "compact", "airy"]).optional(),
  align: z.enum(["start", "center"]).optional(),
  width: z.enum(["standard", "narrow", "wide"]).optional(),
};
const sectionCopy = { eyebrow: text.optional(), title: text, html: z.string().max(60000).optional() };
const sectionLink = { ctaLabel: text.optional(), ctaHref: link.optional() };
export const locationSection = z.discriminatedUnion("type", [
  z.object({ ...sectionBase, type: z.literal("existing"), source: z.enum(existingSectionSources), content: locationFields.partial().optional() }),
  z.object({ ...sectionBase, ...sectionCopy, type: z.literal("rich-text") }),
  z.object({ ...sectionBase, ...sectionCopy, ...sectionLink, type: z.literal("split"), image: image.optional(), imageAlt: text.optional(), imageSide: z.enum(["left", "right"]).optional() }),
  z.object({ ...sectionBase, ...sectionCopy, type: z.literal("cards"), layout: z.enum(["grid", "list", "steps"]).optional(), columns: z.enum(["two", "three"]).optional(), items: list(z.object({ title: text, body: text, href: link.optional() })) }),
  z.object({ ...sectionBase, ...sectionCopy, type: z.literal("stats"), items: list(z.object({ value: text, label: text, detail: text.optional() })) }),
  z.object({ ...sectionBase, type: z.literal("quote"), quote: text, attribution: text, role: text.optional() }),
  z.object({ ...sectionBase, ...sectionCopy, type: z.literal("faq"), items: list(z.object({ question: text, answer: text })) }),
  z.object({ ...sectionBase, ...sectionCopy, ...sectionLink, type: z.literal("cta") }),
]);
export type LocationSection = z.infer<typeof locationSection>;
export const locationContent = locationFields.extend({
  pricingContext: text.default(""),
  ctaLabel: text.default(""),
  ctaCopy: text.default(""),
  heroLayout: z.enum(["studio", "editorial", "centered"]).optional(),
  sections: z.array(locationSection).max(40).refine((sections) => new Set(sections.map(({ id }) => id)).size === sections.length, "Section IDs must be unique.").optional(),
});
export type LocationContent = z.infer<typeof locationContent>;

/** Publishing validates visible authored sections; empty blocks can still be saved privately. */
export function validateLocationSections(content: LocationContent) {
  const visibleOriginals = content.sections?.filter((section) => section.type === "existing" && !section.hidden);
  const validateOriginal = (source: string, fields: LocationContent) => {
    if (source === "delivery" && !fields.pricingContext.trim()) throw new Error("Add a pricing and delivery introduction before publishing.");
    if (source === "closing" && (!fields.ctaCopy.trim() || !fields.ctaLabel.trim())) throw new Error("Complete the closing heading and button label before publishing.");
  };
  if (!content.sections) { validateOriginal("delivery", content); validateOriginal("closing", content); }
  for (const section of visibleOriginals ?? []) if (section.type === "existing") validateOriginal(section.source, { ...content, ...section.content });
  for (const section of content.sections ?? []) {
    if (section.hidden || section.type === "existing") continue;
    const name = section.label || section.type;
    if ("title" in section && !section.title.trim()) throw new Error(`Add a heading to the ${name} section before publishing.`);
    if ("items" in section && (!section.items.length || section.items.some((item) => Object.entries(item).some(([key, value]) => key !== "detail" && !value.trim())))) throw new Error(`Complete the items in the ${name} section before publishing.`);
    if (section.type === "split" && section.image && !section.imageAlt?.trim()) throw new Error(`Add image alternative text to the ${name} section.`);
    if (section.type === "quote" && (!section.quote.trim() || !section.attribution.trim())) throw new Error("Add the quotation and its real attribution before publishing.");
    if ("ctaLabel" in section && Boolean(section.ctaLabel?.trim()) !== Boolean(section.ctaHref)) throw new Error(`Add both a button label and destination to the ${name} section.`);
  }
}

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
