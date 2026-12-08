import Image from "next/image";
import Link from "next/link";
import type { LocationSection } from "@/lib/locations/schema";
import { locationRichHtml } from "@/lib/locations/rich-text";

export function sectionClass(section: LocationSection) {
  return `location-composed-section tone-${section.tone ?? "default"} space-${section.spacing ?? "default"} align-${section.align ?? "start"} width-${section.width ?? "standard"}`;
}

export function VisualSection({ section }: { section: Exclude<LocationSection, { type: "existing" }> }) {
  const headingId = "heading-" + section.id;
  const copy = "title" in section ? <>
    {section.eyebrow && <p className="location-eyebrow">{section.eyebrow}</p>}
    <h2 id={headingId}>{section.title || "Section heading"}</h2>
    {section.html && <div className="location-rich-content" dangerouslySetInnerHTML={{ __html: locationRichHtml(section.html) }} />}
  </> : null;
  const button = "ctaLabel" in section && section.ctaLabel && section.ctaHref ? <Link href={section.ctaHref} className="location-button location-button-primary">{section.ctaLabel}<span aria-hidden="true">↗</span></Link> : null;
  return <section className={sectionClass(section) + " location-authored-section"} aria-labelledby={section.type === "quote" ? undefined : headingId}>
    <div className="location-container">
      {section.type === "split" ? <div className={"location-authored-split image-" + (section.imageSide ?? "right")}>
        {section.imageSide === "left" && section.image && <Image src={section.image} alt={section.imageAlt ?? ""} width={1000} height={800} sizes="(max-width: 700px) 100vw, 50vw" />}
        <div>{copy}{button}</div>
        {section.imageSide !== "left" && section.image && <Image src={section.image} alt={section.imageAlt ?? ""} width={1000} height={800} sizes="(max-width: 700px) 100vw, 50vw" />}
      </div> : section.type === "quote" ? <figure className="location-authored-quote"><blockquote><p>{section.quote || "Your customer's words"}</p></blockquote><figcaption>{section.attribution || "Customer name"}{section.role && <span>{section.role}</span>}</figcaption></figure> : <>
        <div className="location-authored-heading">{copy}</div>
        {section.type === "cards" && <div className={`location-authored-cards layout-${section.layout ?? "grid"} columns-${section.columns ?? "three"}`}>
          {section.items.map((item, index) => <article key={index}>
            {section.layout === "steps" && <span className="location-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>}
            <h3>{item.href ? <Link href={item.href}>{item.title || "Card heading"} <span aria-hidden="true">↗</span></Link> : item.title || "Card heading"}</h3><p>{item.body}</p>
          </article>)}
        </div>}
        {section.type === "stats" && <dl className="location-authored-stats">{section.items.map((item, index) => <div key={index}><dt>{item.label || "Metric"}</dt><dd>{item.value || "—"}</dd>{item.detail && <dd className="location-stat-detail">{item.detail}</dd>}</div>)}</dl>}
        {section.type === "faq" && <div className="location-faqs">{section.items.map((item, index) => <details key={index}><summary>{item.question || "Question"}</summary><p>{item.answer}</p></details>)}</div>}
        {button}
      </>}
    </div>
  </section>;
}
