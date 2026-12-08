"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import type { locationPages } from "@/db/schema";
import type { LocationContent } from "@/lib/locations/schema";
import { saveLocation } from "@/app/(admin)/admin/locations/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import Link from "next/link";
import { ArrowDown, ArrowUp, Copy, Eye, Plus, Save, Trash2 } from "lucide-react";
import type { ContentBlock } from "@/constants/blog";
import { BodyEditor, HeroUploader } from "@/components/admin/blog/BlogPostForm";
import { Badge } from "@/components/ui/badge";
import "./location-editor.css";
import { RichTextEditor } from "./RichTextEditor";
import { VisualLocationBuilder } from "./VisualLocationBuilder";
import { getLocationSections } from "@/lib/locations/sections";
import type { LocationSection } from "@/lib/locations/schema";
import { LocationStatus } from "./LocationStatus";

type FieldSpec = readonly [name: string, label: string, style?: "long" | "required" | "required-long"];
const repeaters: Array<[string, string, FieldSpec[], string?]> = [
  ["painPoints", "Local needs", [["title", "Heading"], ["body", "Description", "long"]], "body"],
  ["detailSections", "Detail sections", [["title", "Heading"], ["body", "Description", "long"], ["ctaLabel", "Link label"], ["ctaHref", "Link URL"]]],
  ["industries", "Industries", [["title", "Industry"], ["desc", "Description", "long"], ["href", "Link URL"]], "title"],
  ["serviceCards", "Service cards", [["title", "Service"], ["desc", "Description", "long"], ["href", "Link URL"]]],
  ["portfolioItems", "Featured projects", [["slug", "Project slug"], ["relevanceNote", "Why this project is relevant", "long"]]],
  ["faqs", "FAQs", [["question", "Question"], ["answer", "Answer", "long"], ["link.text", "Linked text in answer"], ["link.href", "Link URL"]]],
  ["crossMarketLinks", "Related locations", [["label", "Link label"], ["href", "Link URL"]]],
];

const emptyPage: Partial<LocationContent> = {
  eyebrow: "", painPoints: [], deliveryNotes: [], industries: [], serviceFocus: [], faqs: [],
};

function TextField({ id, spec, value, onChange }: {
  id: string;
  spec: FieldSpec;
  value: string;
  onChange: (value: string) => void;
}) {
  const [, label, style] = spec;
  const props = { id, value, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(event.target.value), className: "md:text-base" };
  return <Field>
    <FieldLabel htmlFor={id}>{label}{style?.startsWith("required") ? " (needed to publish)" : ""}</FieldLabel>
    {style?.endsWith("long") ? <Textarea {...props} rows={3} /> : <Input {...props} />}
  </Field>;
}

type Item = string | Record<string, string | { text?: string; href?: string } | undefined>;
function itemValue(item: Item, key: string, textKey?: string) {
  if (typeof item === "string") return key === textKey ? item : "";
  const value = item[key];
  if (typeof value === "string") return value;
  if (key === "link.text" || key === "link.href") {
    const link = item.link;
    if (typeof link === "object") return key === "link.text" ? link.text ?? "" : link.href ?? "";
  }
  return "";
}

function updateItem(item: Item, key: string, value: string, textKey?: string): Item {
  if (typeof item === "string" && key === textKey) return value;
  const fields = typeof item === "string" ? { [textKey!]: item } : { ...item };
  if (key === "link.text" || key === "link.href") {
    const link = typeof fields.link === "object" ? fields.link : {};
    const next = { ...link, [key.split(".")[1]]: value || undefined };
    fields.link = next.text || next.href ? next : undefined;
  } else {
    fields[key] = value || undefined;
  }
  if (textKey && Object.entries(fields).every(([name, entry]) => name === textKey || entry === undefined)) {
    return String(fields[textKey] ?? "");
  }
  return fields;
}


const panels = [
  { key: "story", label: "Page content", description: "Build your introduction and rich content with the same blocks used in blog posts." },
  { key: "hero", label: "Hero & images", description: "Choose your lead image, introduction and calls to action." },
  { key: "painPoints", label: "Local needs", description: "Explain what matters to businesses in this location." },
  { key: "delivery", label: "Delivery", description: "Set expectations for pricing and how you work together." },
  { key: "detailSections", label: "Detail sections", description: "Add supporting sections and links." },
  { key: "serviceCards", label: "Services", description: "Select the services you offer in this location." },
  { key: "portfolioItems", label: "Featured work", description: "Connect relevant projects to this market." },
  { key: "industries", label: "Industries", description: "Show the industries you serve." },
  { key: "faqs", label: "FAQs", description: "Answer your visitors' questions." },
  { key: "closing", label: "Closing & links", description: "Set the closing message and related locations." },
  { key: "search", label: "Search & location", description: "Manage the page identity, search listing and public URL." },
] as const;
const panelFields: Record<string, FieldSpec[]> = {
  story: [["h1", "Page heading", "required"], ["heroCopy", "Introduction", "required-long"]],
  hero: [["h1", "Page heading", "required"], ["heroCopy", "Introduction", "required-long"], ["eyebrow", "Intro label"], ["locationBadge", "Location caption"], ["primaryCtaLabel", "Primary button label"], ["primaryCtaHref", "Primary button link"], ["secondaryCtaLabel", "Secondary button label"], ["secondaryCtaHref", "Secondary button link"], ["statLine", "Trust statement"]],
  painPoints: [["whyTitle", "Section heading"]],
  delivery: [["deliveryTitle", "Section heading"], ["pricingContext", "Pricing and delivery introduction", "required-long"]],
  detailSections: [["detailTitle", "Section heading"]],
  serviceCards: [["servicesTitle", "Section heading"]],
  portfolioItems: [["portfolioTitle", "Section heading"], ["portfolioCta", "Portfolio text", "long"]],
  industries: [["industriesTitle", "Section heading"]],
  faqs: [["faqTitle", "Section heading"]],
  closing: [["ctaCopy", "Closing heading", "required"], ["ctaBody", "Closing paragraph", "long"], ["ctaLabel", "Closing button label", "required"], ["crossMarketLabel", "Related locations heading"]],
  search: [["countryName", "Location name", "required"], ["shortName", "Short display name", "required"], ["countryCode", "Two-letter country code", "required"], ["metaTitle", "Search title", "required"], ["metaDescription", "Search description", "required-long"]],
};

export function LocationEditor({ row, countries, canUnpublish = true, initialPreview }: {
  initialPreview?: ReactNode;
  row?: typeof locationPages.$inferSelect;
  countries: Array<{ path: string; name: string }>;
  canUnpublish?: boolean;
}) {
  const [page, setPage] = useState<Record<string, unknown>>({ ...emptyPage, ...row?.draft, sections: getLocationSections(row?.draft ?? emptyPage) });
  const [selected, setSelected] = useState(row ? "hero" : "search");
  const sections = page.sections as LocationSection[];
  const chosen = sections.find((section) => section.id === selected);
  const values: Record<string, unknown> = chosen?.type === "existing" ? { ...page, ...chosen.content } : page;
  const [active, setActive] = useState<string>(row ? "hero" : "search");
  const [dirty, setDirty] = useState(false);
  const [parent, setParent] = useState("");
  const [slug, setSlug] = useState("");
  const [state, action, pending] = useActionState(saveLocation.bind(null, row?.path ?? null, row?.revision ?? 0), { error: "" });
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (state.error) errorRef.current?.focus(); }, [state]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const change = (field: string, value: unknown) => {
    setDirty(true);
    setPage((current) => chosen?.type === "existing" ? { ...current, sections: (current.sections as LocationSection[]).map((section) => section.id === chosen.id && section.type === "existing" ? { ...section, content: { ...section.content, [field]: value } } : section) } : { ...current, [field]: value });
  };
  const field = (spec: FieldSpec) => {
    const key = spec[0];
    return <TextField key={key} id={key} spec={spec} value={String(values[key] ?? "")}
      onChange={(value) => change(key, key === "countryCode" ? value.toUpperCase() : value || (key === "eyebrow" ? "" : undefined))} />;
  };
  const listField = (key: string, label: string) => <Field>
    <FieldLabel htmlFor={key}>{label}</FieldLabel>
    <Textarea id={key} value={((values[key] as string[] | undefined) ?? []).join("\n")} rows={4} aria-describedby={key + "-help"}
      onChange={(event) => {
        const value = event.target.value;
        const lines = value.split("\n").map((line) => line.trim()).filter(Boolean);
        change(key, key === "stats" && !lines.length ? undefined : lines);
      }} />
    <p id={key + "-help"} className="text-xs text-muted-foreground">One item per line.</p>
  </Field>;

  function itemEditor(key: string) {
    const definition = repeaters.find(([name]) => name === key);
    if (!definition) return null;
    const [, title, fields, textKey] = definition;
    const items = (values[key] as Item[] | undefined) ?? [];
    const move = (from: number, to: number) => {
      const next = [...items];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      change(key, next);
    };
    return <div className="location-editor-items">
      {items.length === 0 && <div className="location-editor-empty">No {title.toLowerCase()} yet. Add an item to start this section.</div>}
      {items.map((item, index) => <Card key={index} className="location-editor-item"><CardContent>
        <FieldSet>
          <FieldLegend className="mb-0">{itemValue(item, fields[0][0], textKey) || title + " item " + (index + 1)}</FieldLegend>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <Button type="button" variant="ghost" size="icon" disabled={index === 0} aria-label={"Move " + title + " item " + (index + 1) + " up"} onClick={() => move(index, index - 1)}><ArrowUp aria-hidden="true" /></Button>
              <Button type="button" variant="ghost" size="icon" disabled={index === items.length - 1} aria-label={"Move " + title + " item " + (index + 1) + " down"} onClick={() => move(index, index + 1)}><ArrowDown aria-hidden="true" /></Button>
              <Button type="button" variant="ghost" size="icon" disabled={items.length >= 40} aria-label={"Duplicate " + title + " item " + (index + 1)} onClick={() => change(key, [...items.slice(0, index + 1), structuredClone(item), ...items.slice(index + 1)])}><Copy aria-hidden="true" /></Button>
              <Button type="button" variant="ghost" size="icon" aria-label={"Remove " + title + " item " + (index + 1)} onClick={() => change(key, items.filter((_, position) => position !== index))}><Trash2 aria-hidden="true" /></Button>
            </div>
          </div>
          <div className="location-editor-field-grid">
            {fields.map((spec) => <TextField key={spec[0]} id={key + "-" + index + "-" + spec[0]} spec={spec}
              value={itemValue(item, spec[0], textKey)}
              onChange={(value) => change(key, items.map((entry, position) => position === index ? updateItem(entry, spec[0], value, textKey) : entry))} />)}
          </div>
        </FieldSet>
      </CardContent></Card>)}
      <Button type="button" variant="outline" className="justify-self-start" disabled={items.length >= 40}
        onClick={() => change(key, [...items, textKey ? "" : {}])}><Plus aria-hidden="true" /> Add {title.toLowerCase()} item</Button>
    </div>;
  }

  const selectSection = (id: string) => {
    setSelected(id);
    const entry = sections.find((section) => section.id === id);
    const panelMap: Record<string, string> = { services: "serviceCards", details: "detailSections", work: "portfolioItems", markets: "closing", pricing: "automatic", cities: "automatic", seo: "automatic" };
    setActive(entry?.type === "existing" ? panelMap[entry.source] ?? entry.source : id);
  };
  const path = row?.path ?? [parent, slug].filter(Boolean).join("/");
  const body = (values.body as ContentBlock[] | undefined) ?? [];
  return <form action={action} className="location-editor" aria-label="Location editor">
    <input type="hidden" name="content" value={JSON.stringify(page)} />
    {!row && <><input type="hidden" name="parent" value={parent} /><input type="hidden" name="slug" value={slug} /></>}
    <div className="location-editor-toolbar">
      <div className="flex flex-wrap items-center gap-2">
        <LocationStatus published={Boolean(row?.live)} />
        <span className="text-sm text-muted-foreground" role="status">{pending ? "Saving…" : dirty || !row ? "Unsaved changes" : "Draft is saved"}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {row && <Button asChild variant="outline"><Link href={"/admin/locations/preview/" + row.path} target="_blank" rel="noopener noreferrer"><Eye aria-hidden="true" /> Preview saved draft</Link></Button>}
        <Button type="submit" name="intent" value="draft" variant="outline" disabled={pending}><Save aria-hidden="true" /> Save draft</Button>
        <Button type="submit" name="intent" value="publish" disabled={pending}>Publish changes</Button>
      </div>
    </div>
    <p ref={errorRef} tabIndex={-1} role="alert" className="text-sm text-destructive">{state.error}</p>
    <VisualLocationBuilder initialPreview={initialPreview} content={page as Partial<LocationContent>} path={path} sections={sections} selected={selected} onSelect={selectSection}
      onChange={(next) => { setDirty(true); setPage((current) => ({ ...current, sections: next })); }}
      inspector={<div className="visual-legacy-fields">
        {active === "automatic" && <p className="text-sm text-muted-foreground">{chosen?.type === "existing" && chosen.source === "pricing" ? "This section uses the site's shared pricing. Use cards or rich text for a custom local offer." : "This section uses published pages from the website. Its links update automatically as you publish locations and services."} You can move, hide, or remove it here.</p>}
        {panels.map((panel) => <section key={panel.key} hidden={active !== panel.key} aria-label={panel.label}>
          <div className="grid gap-6">
            {!row && panel.key === "search" && <Card><CardContent><FieldSet>
              <FieldLegend>Public URL</FieldLegend>
              <Field><FieldLabel htmlFor="location-parent">Parent country</FieldLabel>
                <NativeSelect id="location-parent" value={parent} onChange={(event) => { setParent(event.target.value); setDirty(true); }}>
                  <NativeSelectOption value="">None (country page)</NativeSelectOption>
                  {countries.map(({ path, name }) => <NativeSelectOption key={path} value={path}>{name}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Field><FieldLabel htmlFor="location-slug">URL slug</FieldLabel>
                <Input id="location-slug" maxLength={60} autoCapitalize="none" spellCheck={false}
                  value={slug} onChange={(event) => { setSlug(event.target.value); setDirty(true); }} />
                <p className="text-xs text-muted-foreground">Use lowercase letters, numbers and hyphens. The URL is fixed after the first save.</p>
              </Field>
            </FieldSet></CardContent></Card>}
            <div className={panel.key === "story" ? "location-editor-story-fields" : "location-editor-field-grid"}>
              {(panel.key === "story" ? [] : panelFields[panel.key] ?? []).map(field)}
            </div>
            {panel.key === "story" && <div className="location-editor-blocks">
              <div className="mb-4 flex items-center justify-between gap-2"><h3 className="font-semibold">Rich page content</h3><Badge variant="outline">{body.length} blocks</Badge></div>
              {body.length === 0 && <p className="location-editor-empty">Add headings, paragraphs, lists, callouts or data blocks. This content appears below the hero.</p>}
              <BodyEditor body={body} RichInput={RichTextEditor} onChange={(next) => change("body", next)} />
            </div>}
            {panel.key === "hero" && <>
              <Field><FieldLabel htmlFor="hero-layout">Hero layout</FieldLabel><NativeSelect id="hero-layout" value={String(page.heroLayout ?? "studio")} onChange={(e) => change("heroLayout", e.target.value)}><NativeSelectOption value="studio">Studio — image alongside copy</NativeSelectOption><NativeSelectOption value="editorial">Editorial — large heading and wide image</NativeSelectOption><NativeSelectOption value="centered">Centered — focused introduction</NativeSelectOption></NativeSelect></Field>
              <FieldSet><FieldLegend>Hero image</FieldLegend>
                <HeroUploader src={String(values.heroImage ?? "") || null} alt={String(values.heroImageAlt ?? "")}
                  onSrcChange={(src) => change("heroImage", src || undefined)} onAltChange={(alt) => change("heroImageAlt", alt)} />
                {field(["heroImage", "Image URL"])}
              </FieldSet>
              {listField("stats", "Trust points")}
            </>}
            {panel.key === "delivery" && listField("deliveryNotes", "Delivery steps")}
            {panel.key === "serviceCards" && listField("serviceFocus", "Featured service IDs")}
            {itemEditor(panel.key)}
            {panel.key === "closing" && itemEditor("crossMarketLinks")}
            {panel.key === "search" && <FieldSet><FieldLegend>Social sharing image</FieldLegend>
              <HeroUploader src={String(values.ogImage ?? "") || null} alt="Social sharing image"
                onSrcChange={(src) => change("ogImage", src || undefined)} onAltChange={() => {}} />
              {field(["ogImage", "Image URL"])}
            </FieldSet>}
          </div>
        </section>)}
        {row?.live && canUnpublish && selected === "search" && <Button type="submit" name="intent" value="unpublish" variant="destructive" disabled={pending}>Unpublish page</Button>}
      </div>}
    />
  </form>;
}
