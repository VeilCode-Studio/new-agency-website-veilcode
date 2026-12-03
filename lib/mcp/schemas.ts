import { z } from "zod";
import sanitizeHtml from "sanitize-html";
import { blogPostInputSchema } from "../blog/validation.ts";
import { projectInputSchema } from "../projects/validation.ts";
import { testimonialInputSchema } from "../testimonials/validation.ts";

const text = z.string().trim().min(1).max(20000);
const strings = z.array(text).max(100);
const classes = (...keys: string[]) => z.object(Object.fromEntries(keys.map(key => [key, text])));
const webLink = z.string().max(2000).refine(value => value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") || /^https?:\/\//i.test(value), "Use a site-relative path or an HTTP(S) URL");
const faq = z.object({ question: text, answer: text });

export const serviceSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/).max(100), number: text, icon: text, title: text,
  slug: z.string().regex(/^[a-z0-9-]+$/).nullable().default(null),
  seoTitle: z.string().nullable().default(null), metaDescription: z.string().nullable().default(null), h1: z.string().nullable().default(null),
  heroSrc: webLink.nullable().default(null), heroAlt: z.string().nullable().default(null), heroTitle: z.string().nullable().default(null),
  tagline: text, desc: text, intro: text, challenge: text, approach: text,
  bullets: strings, deliverables: z.array(z.object({ title: text, desc: text })), stack: strings, tags: strings,
  metric: text, metricLabel: text, metricSub: text, supportingCapabilities: strings.default([]), faqs: z.array(faq).default([]),
  seoEnabled: z.boolean().default(false), cardClasses: classes("icon", "tag", "glow", "hoverBorder", "hoverShadow", "link"),
  overviewClasses: classes("accent", "dimBg", "border", "hoverBorder", "hoverShadow"),
  deepDiveClasses: classes("accent", "dimBg", "border", "glow", "stackBg", "stackBorder", "metricText", "divider"),
  sortOrder: z.number().int().default(0), published: z.boolean().default(false),
});

export const seoSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/).max(200), pageType: z.enum(["location", "service-location", "industry", "custom"]),
  countryCode: z.string().nullable().default(null), countryName: z.string().nullable().default(null), serviceId: z.string().nullable().default(null),
  title: text, metaDescription: text, h1: text, heroCopy: text,
  body: blogPostInputSchema.shape.body, faqs: z.array(faq).default([]), cta: z.object({ label: text, href: webLink }),
  relatedServiceIds: strings.default([]), relatedProjectSlugs: strings.default([]), relatedBlogSlugs: strings.default([]),
  published: z.boolean().default(false), indexable: z.boolean().default(true),
});
export const careerSchema = z.object({
  title: text, department: text, location: text, type: text, experience: text, description: text,
  responsibilities: strings, published: z.boolean().default(false),
});
const emailBlock = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), text, level: z.union([z.literal(1), z.literal(2), z.literal(3)]) }),
  z.object({ type: z.literal("text"), html: text }),
  z.object({ type: z.literal("button"), label: text, url: webLink, align: z.enum(["left", "center", "right"]) }),
  z.object({ type: z.literal("divider") }),
  z.object({ type: z.literal("quote"), text, attribution: z.string().optional() }),
  z.object({ type: z.literal("list"), items: strings, ordered: z.boolean().optional() }),
  z.object({ type: z.literal("image"), src: webLink, alt: z.string(), caption: z.string().optional(), link: webLink.optional() }),
  z.object({ type: z.literal("spacer"), size: z.enum(["sm", "md", "lg"]) }),
]);
export const campaignSchema = z.object({ subject: text, previewText: z.string().default(""), type: z.enum(["announcement", "product-update", "tips-tricks", "blog-digest", "custom"]), body: z.array(emailBlock).max(100) });
export const inquirySchema = z.object({
  name: text, email: z.email(), company: z.string().nullable().default(null), service: text,
  budget: z.enum(["Under $1,500", "$1,500 – $5,000", "$5,000 – $15,000", "$15,000 – $30,000", "$30,000 - $60,000", "$60,000", "Let's Discuss"]).nullable().default(null),
  timeline: z.enum(["ASAP — urgent project", "Within 1 month", "1–3 months", "3–6 months", "Just exploring for now"]).nullable().default(null),
  message: text, goals: z.array(z.enum(["Increase revenue", "Reduce manual work", "Launch a new product", "Improve user experience", "Scale existing systems", "Enter a new market", "Build internal tools", "Data-driven decisions"])).default([]),
});

// Preserve rich text while removing executable markup, handlers and unsafe URLs.
export function cleanRichText<T>(value: T): T {
  if (Array.isArray(value)) return value.map(cleanRichText) as T;
  if (value instanceof Date) return value;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key,
    key === "html" && typeof item === "string" ? sanitizeHtml(item) :
    // Article list items also render as rich HTML in the existing renderer.
    key === "items" && Array.isArray(item) ? item.map(entry => typeof entry === "string" ? sanitizeHtml(entry) : cleanRichText(entry)) : cleanRichText(item),
  ])) as T;
  return value;
}

export const contentSchemas = {
  blogs: blogPostInputSchema.extend({
    slug: z.string().regex(/^[a-z0-9-]+$/).max(200), published: z.boolean().default(false),
    heroSrc: webLink.nullable(),
    author: blogPostInputSchema.shape.author.extend({ linkedin: z.union([z.literal(""), z.literal("#"), webLink]), twitter: z.union([z.literal(""), z.literal("#"), webLink]) }),
  }),
  projects: projectInputSchema.extend({ slug: z.string().regex(/^[a-z0-9-]+$/).max(200), screenshots: z.array(projectInputSchema.shape.screenshots.unwrap().element.extend({ src: webLink.nullable() })).default([]) }),
  services: serviceSchema,
  seo_pages: seoSchema,
  testimonials: testimonialInputSchema.extend({ avatar: webLink.nullable().optional() }),
  careers: careerSchema,
  inquiries: inquirySchema,
  subscribers: z.object({ email: z.email(), subscribed: z.boolean().default(false) }),
  campaigns: campaignSchema,
};
