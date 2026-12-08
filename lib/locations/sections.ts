import type { LocationContent, LocationSection } from "./schema";

export const existingLabels = {
  story: "Rich page content", cities: "Cities we serve", painPoints: "Local needs", services: "Services",
  delivery: "Delivery & process", details: "Supporting details", work: "Featured work", industries: "Industries",
  pricing: "Website pricing", faqs: "Questions & answers", closing: "Closing call to action", seo: "Related services", markets: "Related locations",
} as const;

/** An absent composition means the original page. Never change live data just by opening the editor. */
export function getLocationSections(content: Partial<LocationContent>): LocationSection[] {
  return content.sections ?? (Object.keys(existingLabels) as Array<keyof typeof existingLabels>).map((source) => ({
    id: "original-" + source, type: "existing", source, label: existingLabels[source],
  }));
}

export const sectionLibrary = [
  { type: "rich-text", label: "Rich text", description: "A focused story with formatted text and links." },
  { type: "split", label: "Image & story", description: "An image beside your copy, with a link or button." },
  { type: "cards", label: "Cards & process", description: "Service cards, local insights, or numbered steps." },
  { type: "stats", label: "Statistics", description: "Highlight real results and important figures." },
  { type: "quote", label: "Testimonial", description: "A customer quotation with clear attribution." },
  { type: "faq", label: "Questions & answers", description: "Useful answers in accessible expandable panels." },
  { type: "cta", label: "Call to action", description: "A clear next step with supporting copy." },
] as const;

export function createLocationSection(type: typeof sectionLibrary[number]["type"]): LocationSection {
  const id = "section-" + crypto.randomUUID();
  const shared = { id, label: sectionLibrary.find((item) => item.type === type)!.label, tone: "default" as const };
  switch (type) {
    case "quote": return { ...shared, type, quote: "", attribution: "" };
    case "cards": return { ...shared, type, title: "", items: [{ title: "", body: "" }], layout: "grid", columns: "three" };
    case "stats": return { ...shared, type, title: "", items: [{ value: "", label: "" }] };
    case "faq": return { ...shared, type, title: "", items: [{ question: "", answer: "" }] };
    case "split": return { ...shared, type, title: "", html: "", imageSide: "right" };
    default: return { ...shared, type, title: "", html: "" };
  }
}

export function sectionLabel(section: LocationSection) {
  return section.label || (section.type === "existing" ? existingLabels[section.source] : "title" in section ? section.title || section.type : "Testimonial");
}
