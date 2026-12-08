"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteLocationPage } from "@/app/(admin)/admin/locations/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

type Props = { path: string; name: string; revision: number; published: boolean; hasChildren?: boolean; original?: boolean };

function DeleteSequence({ path, name, revision, published, original }: Props) {
  const [stage, setStage] = useState<"review" | "confirm">("review");
  const [confirmation, setConfirmation] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [state, action, pending] = useActionState(deleteLocationPage.bind(null, path, revision), { error: "" });
  const id = useId();
  const safeAction = useRef<HTMLButtonElement>(null);
  const error = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (state.error) error.current?.focus(); }, [state]);
  const exact = `/locations/${path}`;
  const ready = stage === "confirm" && confirmation === exact && acknowledged;
  return <AlertDialogContent className="data-[size=default]:sm:max-w-lg" onEscapeKeyDown={(event) => { if (pending) event.preventDefault(); }} onOpenAutoFocus={(event) => { event.preventDefault(); safeAction.current?.focus(); }}>
    <form action={action} className="grid gap-5" onSubmit={(event) => { if (!ready || pending) event.preventDefault(); }}>
      <AlertDialogHeader>
        <AlertDialogTitle>{stage === "review" ? `Delete ${name}?` : "Confirm permanent deletion"}</AlertDialogTitle>
        <AlertDialogDescription>{stage === "review" ? "Step 1 of 2. Review the page and consequences before continuing." : "Step 2 of 2. Type the complete path and acknowledge the deletion."}</AlertDialogDescription>
      </AlertDialogHeader>
      <div className="rounded-lg border bg-muted/40 p-3 text-sm"><p className="font-medium">{name}</p><p className="mt-1 break-all text-muted-foreground">{exact}</p></div>
      <p className="text-sm text-muted-foreground">{published ? "This page is published. Deletion removes its live page and draft immediately, and removes it from the locations directory and sitemap. Its URL will return a not-found page." : "Deletion permanently removes this private draft."} This cannot be undone.</p>
      {original && <p className="text-sm text-destructive">This is an original country page. Its regional search references will also be removed.</p>}
      {stage === "confirm" && <>
        <input type="hidden" name="stage" value="confirmed" />
        <Field><FieldLabel htmlFor={id + "-path"}>Type {exact} to confirm</FieldLabel><Input id={id + "-path"} name="confirmation" value={confirmation} disabled={pending} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} /></Field>
        <div className="flex items-start gap-3"><Checkbox id={id + "-ack"} name="acknowledge" value="yes" checked={acknowledged} disabled={pending} onCheckedChange={(checked) => setAcknowledged(checked === true)} /><label htmlFor={id + "-ack"} className="text-sm leading-snug">I understand this permanently deletes the page and its draft.</label></div>
      </>}
      <p ref={error} role="alert" tabIndex={-1} className="text-sm text-destructive">{state.error}</p>
      <AlertDialogFooter>
        <AlertDialogCancel ref={safeAction} type="button" disabled={pending}>Cancel</AlertDialogCancel>
        {stage === "review" ? <Button type="button" variant="outline" onClick={() => { setStage("confirm"); safeAction.current?.focus(); }}>Continue to confirmation</Button> : <>
          <Button type="button" variant="outline" disabled={pending} onClick={() => { setStage("review"); setConfirmation(""); setAcknowledged(false); }}>Back</Button>
          <Button type="submit" variant="destructive" disabled={!ready || pending}><Trash2 aria-hidden="true" />{pending ? "Deleting…" : "Permanently delete"}</Button>
        </>}
      </AlertDialogFooter>
    </form>
  </AlertDialogContent>;
}

export function DeleteLocationButton(props: Props) {
  const [open, setOpen] = useState(false);
  const descriptionId = useId();
  return <div>
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild><Button type="button" variant="destructive" size="sm" disabled={props.hasChildren} aria-describedby={props.hasChildren ? descriptionId : undefined}><Trash2 aria-hidden="true" />Delete</Button></AlertDialogTrigger>
      {open && <DeleteSequence {...props} />}
    </AlertDialog>
    {props.hasChildren && <p id={descriptionId} className="mt-1 text-xs text-muted-foreground">Delete child cities first.</p>}
  </div>;
}
