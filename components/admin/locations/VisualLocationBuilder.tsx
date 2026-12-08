"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, LayoutTemplate, Monitor, Plus, RotateCcw, Search, Smartphone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Field, FieldLabel } from "@/components/ui/field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import type { LocationContent, LocationSection } from "@/lib/locations/schema";
import { createLocationSection, existingLabels, sectionLabel, sectionLibrary } from "@/lib/locations/sections";
import { renderLocationPreview } from "@/app/(admin)/admin/locations/visual-preview";
import { RichTextEditor } from "./RichTextEditor";
import { HeroUploader } from "@/components/admin/blog/BlogPostForm";
import "@/app/(client)/locations/locations.css";

type Props = {
  initialPreview?: ReactNode;
  content: Partial<LocationContent>; path: string; sections: LocationSection[];
  selected: string; onSelect: (id: string) => void;
  onChange: (sections: LocationSection[]) => void; inspector: ReactNode;
};

function SelectField({ label, value, options, onChange }: { label: string; value: string; options: readonly string[]; onChange: (value: string) => void }) {
  const id = "section-" + label.toLowerCase().replaceAll(" ", "-");
  return <Field><FieldLabel htmlFor={id}>{label}</FieldLabel><NativeSelect id={id} value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <NativeSelectOption key={option} value={option}>{option.charAt(0).toUpperCase() + option.slice(1)}</NativeSelectOption>)}</NativeSelect></Field>;
}

function CustomInspector({ section, change }: { section: Exclude<LocationSection, { type: "existing" }>; change: (patch: Record<string, unknown>) => void }) {
  const field = (key: string, label: string, multiline = false) => {
    const value = String((section as unknown as Record<string, unknown>)[key] ?? "");
    return <Field key={key}><FieldLabel htmlFor={"custom-" + key}>{label}</FieldLabel>{multiline ? <Textarea id={"custom-" + key} value={value} rows={3} onChange={(e) => change({ [key]: e.target.value })} /> : <Input id={"custom-" + key} value={value} onChange={(e) => change({ [key]: e.target.value || (key === "title" ? "" : undefined) })} />}</Field>;
  };
  return <div className="grid gap-5">
    {section.type === "quote" ? <>{field("quote", "Quotation", true)}{field("attribution", "Customer name")}{field("role", "Role or company")}</> : <>
      {field("eyebrow", "Intro label")}{field("title", "Section heading")}
      <Field><FieldLabel>Rich text</FieldLabel><RichTextEditor label="Section rich text" value={section.html ?? ""} onChange={(html) => change({ html })} /></Field>
    </>}
    {section.type === "split" && <>
      <HeroUploader src={section.image ?? null} alt={section.imageAlt ?? ""} onSrcChange={(image) => change({ image: image || undefined })} onAltChange={(imageAlt) => change({ imageAlt })} />
      {field("image", "Image URL")}
      <SelectField label="Image position" value={section.imageSide ?? "right"} options={["left", "right"]} onChange={(imageSide) => change({ imageSide })} />
    </>}
    {(section.type === "split" || section.type === "cta") && <>{field("ctaLabel", "Button label")}{field("ctaHref", "Button destination")}</>}
    {section.type === "cards" && <div className="grid grid-cols-2 gap-3">
      <SelectField label="Card layout" value={section.layout ?? "grid"} options={["grid", "list", "steps"]} onChange={(layout) => change({ layout })} />
      <SelectField label="Columns" value={section.columns ?? "three"} options={["two", "three"]} onChange={(columns) => change({ columns })} />
    </div>}
    {"items" in section && <div className="grid gap-3">
      {section.items.map((item, index) => <fieldset key={index} className="visual-item-fields"><legend>Item {index + 1}</legend>
        {Object.keys(section.type === "cards" ? { title: "", body: "", href: "" } : section.type === "stats" ? { value: "", label: "", detail: "" } : { question: "", answer: "" }).map((key) => <Field key={key}>
          <FieldLabel htmlFor={`item-${index}-${key}`}>{({ href: "Link URL", body: "Description" } as Record<string, string>)[key] ?? key.charAt(0).toUpperCase() + key.slice(1)}</FieldLabel>
          <Textarea id={`item-${index}-${key}`} rows={key === "body" || key === "answer" ? 3 : 1} value={String((item as Record<string, string>)[key] ?? "")} onChange={(e) => change({ items: section.items.map((entry, at) => at === index ? { ...entry, [key]: e.target.value || (key === "href" || key === "detail" ? undefined : "") } : entry) })} />
        </Field>)}
        <div className="flex gap-1">
          <Button type="button" variant="ghost" size="sm" disabled={index === 0} onClick={() => { const items = [...section.items]; [items[index - 1], items[index]] = [items[index], items[index - 1]]; change({ items }); }}>Move up</Button>
          <Button type="button" variant="ghost" size="sm" disabled={index === section.items.length - 1} onClick={() => { const items = [...section.items]; [items[index + 1], items[index]] = [items[index], items[index + 1]]; change({ items }); }}>Move down</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => change({ items: section.items.filter((_, at) => at !== index) })}>Remove</Button>
        </div>
      </fieldset>)}
      <Button type="button" variant="outline" disabled={section.items.length >= 40} onClick={() => change({ items: [...section.items, section.type === "cards" ? { title: "", body: "" } : section.type === "stats" ? { value: "", label: "" } : { question: "", answer: "" }] })}><Plus /> Add item</Button>
    </div>}
  </div>;
}

/** The iframe is only a viewport. React renders the authenticated server preview into its DOM. */
function PreviewCanvas({ view, selected, mobile, onSelect }: { view: ReactNode; selected: string; mobile: boolean; onSelect: (id: string) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(1000);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const scrolledTo = useRef("");
  useEffect(() => {
    if (!viewport.current) return;
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);
  const initialize = () => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    doc.documentElement.lang = "en";
    doc.documentElement.className = "visual-preview-document";
    doc.head.replaceChildren();
    for (const style of document.querySelectorAll('link[rel="stylesheet"], style')) doc.head.appendChild(style.cloneNode(true));
    const rootStyle = getComputedStyle(document.documentElement);
    for (const name of ["--font-sans-base", "--font-sans", "--font-geist-sans", "--font-geist-mono"]) doc.documentElement.style.setProperty(name, rootStyle.getPropertyValue(name));
    setBody(doc.body);
  };
  useEffect(() => {
    if (!body) return;
    for (const node of body.querySelectorAll<HTMLElement>("[data-location-section]")) {
      const matches = node.dataset.locationSection === selected;
      node.toggleAttribute("data-editor-selected", matches);
      if (matches && scrolledTo.current !== selected) { node.scrollIntoView({ block: "start" }); scrolledTo.current = selected; }
    }
  }, [body, selected, view]);
  const width = mobile ? 390 : 1200;
  const scale = Math.min(1, available / width);
  return <div ref={viewport} className={"visual-preview-viewport " + (mobile ? "is-mobile" : "")} style={{ "--canvas-width": width + "px", "--canvas-scale": scale } as CSSProperties}>
    <iframe ref={frame} title={mobile ? "Mobile page preview" : "Desktop page preview"} srcDoc={'<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Location preview</title></head><body></body></html>'} onLoad={initialize} />
    {body && createPortal(<div className="locations-design visual-preview-page" onClickCapture={(event) => {
      const target = event.target as HTMLElement;
      const node = target.closest<HTMLElement>("[data-location-section]");
      if (target.closest("a,button")) { event.preventDefault(); event.stopPropagation(); }
      if (node?.dataset.locationSection) onSelect(node.dataset.locationSection);
    }}>{view}</div>, body)}
  </div>;
}

export function VisualLocationBuilder({ content, path, sections, selected, onSelect, onChange, inspector, initialPreview }: Props) {
  const [mobile, setMobile] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [undo, setUndo] = useState<{ section: LocationSection; index: number } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [view, setView] = useState<ReactNode>(initialPreview ?? null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(!initialPreview);
  const request = useRef(0);
  const serialized = JSON.stringify(content);
  const lastPreview = useRef(initialPreview ? path + "\n" + serialized : "");
  useEffect(() => {
    const previewKey = path + "\n" + serialized;
    if (lastPreview.current === previewKey) return;
    const ticket = ++request.current;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setRefreshing(true);
      try {
        const result = await renderLocationPreview(path, serialized);
        if (cancelled || ticket !== request.current) return;
        if (result.view) { setView(result.view); setError(""); lastPreview.current = previewKey; }
        else setError(result.error ?? "Preview unavailable.");
      } catch { if (!cancelled && ticket === request.current) setError("Preview could not load. Your draft has not been changed."); }
      finally { if (!cancelled && ticket === request.current) setRefreshing(false); }
    }, 650);
    return () => { clearTimeout(timer); cancelled = true; };
  }, [path, serialized]);
  const index = sections.findIndex((section) => section.id === selected);
  const section = sections[index];
  const change = (patch: Record<string, unknown>) => onChange(sections.map((entry) => entry.id === selected ? { ...entry, ...patch } as LocationSection : entry));
  const move = (direction: number) => {
    const next = [...sections];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    onChange(next);
    setAnnouncement(`${sectionLabel(section)} moved to position ${index + direction + 1} of ${sections.length}.`);
  };
  const add = (next: LocationSection) => {
    const at = index < 0 ? sections.length : index + 1;
    onChange([...sections.slice(0, at), next, ...sections.slice(at)]);
    onSelect(next.id); setLibraryOpen(false); setAnnouncement("Section added. Edit its content in the section settings.");
  };
  return <>
    <div className="visual-builder-bar">
      <div><span className="visual-builder-kicker">Visual editor</span><p>Select a section on the page to edit it.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="visual-device-switch" aria-label="Preview size"><Button type="button" size="sm" variant={!mobile ? "secondary" : "ghost"} aria-pressed={!mobile} onClick={() => setMobile(false)}><Monitor /> Desktop</Button><Button type="button" size="sm" variant={mobile ? "secondary" : "ghost"} aria-pressed={mobile} onClick={() => setMobile(true)}><Smartphone /> Mobile</Button></div>
        <Button type="button" variant="outline" size="sm" disabled={!undo || sections.length >= 40} onClick={() => { if (!undo) return; const at = Math.min(undo.index, sections.length); onChange([...sections.slice(0, at), undo.section, ...sections.slice(at)]); onSelect(undo.section.id); setUndo(null); setAnnouncement("Removed section restored."); }}><RotateCcw /> Undo removal</Button>
      </div>
    </div>
    <p role="status" className="sr-only">{announcement}</p>
    <div className="visual-builder">
      <aside className="visual-outline" aria-label="Page outline">
        <Button type="button" variant={selected === "search" ? "secondary" : "ghost"} onClick={() => onSelect("search")}><Search /> Search & location</Button>
        <p className="visual-builder-kicker mt-5">Page structure</p>
        <Button type="button" variant={selected === "hero" ? "secondary" : "ghost"} onClick={() => onSelect("hero")}><LayoutTemplate /> Hero</Button>
        <ol>{sections.map((entry, position) => <li key={entry.id}><Button type="button" variant={selected === entry.id ? "secondary" : "ghost"} aria-pressed={selected === entry.id} onClick={() => onSelect(entry.id)}><span className="visual-outline-number">{String(position + 1).padStart(2, "0")}</span><span className="visual-outline-label">{sectionLabel(entry)}</span>{entry.hidden && <EyeOff className="size-3" aria-label="Hidden" />}</Button></li>)}</ol>
        <Dialog open={libraryOpen} onOpenChange={setLibraryOpen}><DialogTrigger asChild><Button type="button" className="mt-3" disabled={sections.length >= 40}><Plus /> Add section</Button></DialogTrigger>
          <DialogContent className="visual-library-dialog"><DialogHeader><DialogTitle>Add a section</DialogTitle><DialogDescription>Build a page that tells this location’s story. New sections are added after your selection.</DialogDescription></DialogHeader>
            <div className="visual-section-library">{sectionLibrary.map((item) => <Button type="button" key={item.type} variant="outline" onClick={() => add(createLocationSection(item.type))}><span className={"visual-library-sketch sketch-" + item.type} aria-hidden="true"><i /><i /><i /></span><strong>{item.label}</strong><span>{item.description}</span></Button>)}</div>
            <details><summary className="cursor-pointer text-sm font-medium">Add a section from the original page</summary><div className="mt-3 flex flex-wrap gap-2">{Object.entries(existingLabels).map(([source, label]) => <Button type="button" key={source} variant="outline" size="sm" onClick={() => add({ id: "section-" + crypto.randomUUID(), type: "existing", source: source as keyof typeof existingLabels, label })}>{label}</Button>)}</div></details>
          </DialogContent>
        </Dialog>
      </aside>
      <div className="visual-canvas-area">
        <div className="visual-canvas-status"><span>{mobile ? "Mobile · 390 px" : "Desktop · responsive"}</span><span role="status">{refreshing ? "Refreshing preview…" : "Unsaved preview"}</span></div>
        {error && <p role="alert" className="visual-preview-error">{error}</p>}
        {!view && <div className="visual-preview-loading">{error || "Loading your page…"}</div>}
        <PreviewCanvas view={view} selected={selected} mobile={mobile} onSelect={onSelect} />
      </div>
      <aside className="visual-inspector" aria-label="Section settings">
        <div className="visual-inspector-heading"><span className="visual-builder-kicker">{selected === "search" ? "Page settings" : "Section settings"}</span><h2>{section ? sectionLabel(section) : selected === "hero" ? "Hero" : "Search & location"}</h2></div>
        {section && <>
          <div className="visual-section-actions">
            <Button type="button" variant="outline" size="icon" aria-label="Move section up" disabled={index <= 0} onClick={() => move(-1)}><ArrowUp /></Button>
            <Button type="button" variant="outline" size="icon" aria-label="Move section down" disabled={index >= sections.length - 1} onClick={() => move(1)}><ArrowDown /></Button>
            <Button type="button" variant="outline" size="icon" aria-label="Duplicate section" disabled={sections.length >= 40} onClick={() => add({ ...structuredClone(section), id: "section-" + crypto.randomUUID(), ...(section.type === "existing" ? { content: structuredClone({ ...content, sections: undefined, ...section.content }) } : {}) } as LocationSection)}><Copy /></Button>
            <Button type="button" variant="outline" size="icon" aria-label={section.hidden ? "Show section" : "Hide section"} aria-pressed={Boolean(section.hidden)} onClick={() => change({ hidden: !section.hidden })}>{section.hidden ? <EyeOff /> : <Eye />}</Button>
            <Button type="button" variant="outline" size="icon" aria-label="Remove section" onClick={() => setRemoving(true)}><Trash2 /></Button>
          </div>
          {section.hidden && <p className="text-sm text-muted-foreground">Hidden sections are saved in the draft and excluded from the published page.</p>}
          <Field><FieldLabel htmlFor="section-name">Outline label</FieldLabel><Input id="section-name" value={section.label ?? ""} onChange={(e) => change({ label: e.target.value })} maxLength={120} /></Field>
          <details className="visual-design-settings" open><summary>Layout & appearance</summary><div className="grid grid-cols-2 gap-3 pt-4">
            <SelectField label="Background" value={section.tone ?? "default"} options={["default", "tinted", "blue", "mint", "dark"]} onChange={(tone) => change({ tone })} />
            <SelectField label="Spacing" value={section.spacing ?? "default"} options={["default", "compact", "airy"]} onChange={(spacing) => change({ spacing })} />
            <SelectField label="Alignment" value={section.align ?? "start"} options={["start", "center"]} onChange={(align) => change({ align })} />
            <SelectField label="Content width" value={section.width ?? "standard"} options={["standard", "narrow", "wide"]} onChange={(width) => change({ width })} />
          </div></details>
        </>}
        {section && section.type !== "existing" ? <CustomInspector key={section.id} section={section} change={change} /> : inspector}
      </aside>
    </div>
    <AlertDialog open={removing} onOpenChange={setRemoving}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove this section?</AlertDialogTitle><AlertDialogDescription>It will be removed from this draft. The live page changes only when you publish. You can undo this removal before leaving the editor.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep section</AlertDialogCancel><AlertDialogAction onClick={() => { setUndo({ section: structuredClone(section), index }); onChange(sections.filter((entry) => entry.id !== selected)); onSelect(sections[index - 1]?.id ?? "hero"); setAnnouncement("Section removed from the draft."); }}>Remove section</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>;
}
