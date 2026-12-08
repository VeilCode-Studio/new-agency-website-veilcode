"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { locationPages } from "@/db/schema";
import type { LocationContent } from "@/lib/locations/schema";
import { saveLocation } from "@/app/(admin)/admin/locations/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

type FieldSpec = readonly [name: string, label: string, style?: "long" | "required" | "required-long"];
const sections: Array<[string, FieldSpec[]]> = [
  ["Location and search", [
    ["countryName", "Location name", "required"], ["shortName", "Short display name", "required"],
    ["countryCode", "Two-letter country code", "required"], ["metaTitle", "Search title", "required"],
    ["metaDescription", "Search description", "required-long"], ["ogImage", "Social sharing image URL"],
  ]],
  ["Hero", [
    ["eyebrow", "Intro label"], ["h1", "Page heading", "required"], ["heroCopy", "Introduction", "required-long"],
    ["heroImage", "Hero image URL"], ["heroImageAlt", "Hero image alt text"], ["locationBadge", "Location caption"],
    ["primaryCtaLabel", "Primary button label"], ["primaryCtaHref", "Primary button link"],
    ["secondaryCtaLabel", "Secondary button label"], ["secondaryCtaHref", "Secondary button link"],
    ["statLine", "Trust statement"],
  ]],
  ["Page sections", [
    ["whyTitle", "Local needs heading"], ["deliveryTitle", "Delivery heading"],
    ["pricingContext", "Pricing and delivery introduction", "required-long"], ["detailTitle", "Details heading"],
    ["industriesTitle", "Industries heading"], ["servicesTitle", "Services heading"],
    ["portfolioTitle", "Portfolio heading"], ["portfolioCta", "Portfolio text", "long"],
    ["faqTitle", "FAQ heading"], ["crossMarketLabel", "Related locations heading"],
  ]],
  ["Closing section", [
    ["ctaCopy", "Closing heading", "required"], ["ctaBody", "Closing paragraph", "long"],
    ["ctaLabel", "Closing button label", "required"],
  ]],
];
const listFields = [
  ["stats", "Trust points"], ["deliveryNotes", "Delivery steps"], ["serviceFocus", "Featured service IDs"],
] as const;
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

export function LocationEditor({ row, countries, canUnpublish = true }: {
  row?: typeof locationPages.$inferSelect;
  countries: Array<{ path: string; name: string }>;
  canUnpublish?: boolean;
}) {
  const [values, setValues] = useState<Record<string, unknown>>({ ...emptyPage, ...row?.draft });
  const [parent, setParent] = useState("");
  const [slug, setSlug] = useState("");
  const [listText, setListText] = useState(() => Object.fromEntries(
    listFields.map(([key]) => [key, row?.draft[key]?.join("\n") ?? ""]),
  ));
  const [state, action, pending] = useActionState(saveLocation.bind(null, row?.path ?? null, row?.revision ?? 0), { error: "" });
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (state.error) errorRef.current?.focus(); }, [state]);
  const change = (field: string, value: unknown) => setValues((current) => ({ ...current, [field]: value }));

  return <form action={action} className="grid max-w-3xl gap-5">
    <input type="hidden" name="content" value={JSON.stringify(values)} />
    {!row && <Card><CardContent>
      <FieldSet>
        <FieldLegend>Public URL</FieldLegend>
        <Field>
          <FieldLabel htmlFor="location-parent">Parent country</FieldLabel>
          <NativeSelect id="location-parent" name="parent" value={parent} onChange={(event) => setParent(event.target.value)}>
            <NativeSelectOption value="">None (country page)</NativeSelectOption>
            {countries.map(({ path, name }) => <NativeSelectOption key={path} value={path}>{name}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="location-slug">URL slug (required)</FieldLabel>
          <Input id="location-slug" name="slug" required maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*"
            autoCapitalize="none" spellCheck={false} aria-describedby="location-slug-help"
            value={slug} onChange={(event) => setSlug(event.target.value)} />
          <p id="location-slug-help" className="text-sm text-muted-foreground">Use lowercase letters, numbers and hyphens. The URL is fixed after the first save.</p>
        </Field>
      </FieldSet>
    </CardContent></Card>}

    {sections.map(([name, fields]) => <Card key={name}><CardContent>
      <FieldSet>
        <FieldLegend>{name}</FieldLegend>
        {fields.map((spec) => {
          const key = spec[0];
          return <TextField key={key} id={key} spec={spec} value={String(values[key] ?? "")}
            onChange={(value) => change(key, key === "countryCode" ? value.toUpperCase() : value || (key === "eyebrow" ? "" : undefined))} />;
        })}
      </FieldSet>
    </CardContent></Card>)}
    <Card><CardContent><FieldSet>
      <FieldLegend>Lists</FieldLegend>
      <p className="text-sm text-muted-foreground">Enter one item per line.</p>
      {listFields.map(([key, label]) => <Field key={key}>
        <FieldLabel htmlFor={key}>{label}</FieldLabel>
        <Textarea id={key} className="md:text-base" value={listText[key]}
          onChange={(event) => {
            const value = event.target.value;
            setListText((current) => ({ ...current, [key]: value }));
            const lines = value.split("\n").map((line) => line.trim()).filter(Boolean);
            change(key, key === "stats" && !lines.length ? undefined : lines);
          }} />
      </Field>)}
    </FieldSet></CardContent></Card>
    {repeaters.map(([key, title, fields, textKey]) => {
      const items = (values[key] as Item[] | undefined) ?? [];
      return <Card key={key}><CardContent><FieldSet>
        <FieldLegend>{title}</FieldLegend>
        {items.map((item, index) => <FieldSet key={index} className="rounded-lg border p-4">
          <FieldLegend>{title} item {index + 1}</FieldLegend>
          {fields.map((spec) => <TextField key={spec[0]} id={`${key}-${index}-${spec[0]}`} spec={spec}
            value={itemValue(item, spec[0], textKey)}
            onChange={(value) => change(key, items.map((entry, position) => position === index ? updateItem(entry, spec[0], value, textKey) : entry))} />)}
          <Button type="button" variant="outline" className="self-start" aria-label={`Remove ${title} item ${index + 1}`}
            onClick={() => change(key, items.filter((_, position) => position !== index))}>Remove item</Button>
        </FieldSet>)}
        <Button type="button" variant="outline" className="self-start" disabled={items.length >= 40}
          onClick={() => change(key, [...items, textKey ? "" : {}])}>Add item</Button>
      </FieldSet></CardContent></Card>;
    })}
    <p ref={errorRef} tabIndex={-1} role="alert" className="text-sm text-destructive">{state.error}</p>
    <div className="flex flex-wrap gap-2">
      <Button type="submit" name="intent" value="draft" variant="outline" disabled={pending}>Save draft</Button>
      <Button type="submit" name="intent" value="publish" disabled={pending}>Publish page</Button>
      {row?.live && canUnpublish && <Button type="submit" name="intent" value="unpublish" variant="destructive" disabled={pending}>Unpublish page</Button>}
    </div>
    <p role="status" className="text-sm text-muted-foreground">{pending ? "Saving location…" : ""}</p>
  </form>;
}
