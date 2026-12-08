import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("team invitations require admin access, preserve grants on email failure, and retry without adding admins", async () => {
  const target = resolve("node_modules/.cache/admin-invite-test.mjs");
  await mkdir(resolve("node_modules/.cache"), { recursive: true });
  const state = { authorized: true, rows: new Map(), sends: [], failed: false, raced: false };
  globalThis.__inviteTest = state;
  const stubs = {
    "next/cache": "export const revalidatePath = () => {};",
    "drizzle-orm": "export const eq = (_, value) => value;",
    "@/db/schema": "export const admins = {email:'email',id:'id'};",
    "@/lib/auth/admin": "export async function requireAdmin() { if(!globalThis.__inviteTest.authorized) throw Error('Unauthorized'); return {email:'owner@example.com'}; }",
    "@/lib/admin-invitations": "export async function sendAdminInvitation(email,key) { const s=globalThis.__inviteTest; s.sends.push({email,key}); return s.failed ? {ok:false,error:'Provider unavailable'} : {ok:true,emailId:'test-id'}; }",
    "@/db/drizzle": `
      const s=globalThis.__inviteTest;
      export const db={
        select:()=>({from:()=>({where:email=>({limit:async()=>s.rows.has(email)?[s.rows.get(email)]:[]})})}),
        insert:()=>({values:data=>({onConflictDoNothing:()=>({returning:async()=>{
          if(s.raced || s.rows.has(data.email))return [];
          s.rows.set(data.email,{...data,id:1});return [{id:1}];
        }})})}),
      };
    `,
  };
  const output = await build({
    entryPoints: ["app/(admin)/admin/access/actions.ts"],
    bundle: true, packages: "external", platform: "node", format: "esm", write: false,
    plugins: [{name:"invitation-fixture",setup(builder){
      builder.onResolve({filter:/.*/}, args => Object.hasOwn(stubs,args.path)?{path:args.path,namespace:"stub"}:undefined);
      builder.onLoad({filter:/.*/,namespace:"stub"},args=>({contents:stubs[args.path]}));
    }}],
  });
  await writeFile(target,output.outputFiles[0].contents);
  try {
    const {addAdminAction,sendInvitationAction}=await import(pathToFileURL(target).href);
    const key="48df4b8a-e46e-4403-80b2-013c94e40ca2";
    const form=new FormData();
    form.set("email"," Teammate@example.com ");
    form.set("requestKey",key);
    state.authorized=false;
    await assert.rejects(addAdminAction({ok:false},form),/Unauthorized/);
    assert.equal(state.rows.size,0);
    assert.equal(state.sends.length,0);
    state.authorized=true;
    state.failed=true;
    const result=await addAdminAction({ok:false},form);
    assert.equal(result.ok,true);
    assert.match(result.error,/access was granted/i);
    assert.equal(state.rows.size,1);
    assert.equal(state.sends[0].email,"teammate@example.com");
    assert.equal((await addAdminAction({ok:false},form)).ok,false);
    state.failed=false;
    assert.equal((await sendInvitationAction("teammate@example.com",key,{ok:false},new FormData())).ok,true);
    assert.equal(state.rows.size,1);
    assert.deepEqual(state.sends[0],state.sends[1]);
    state.rows.clear();
    assert.equal((await sendInvitationAction("teammate@example.com",key,{ok:false},new FormData())).ok,false);
    assert.equal(state.sends.length,2);
    state.raced=true;
    assert.equal((await addAdminAction({ok:false},form)).ok,false);
    assert.equal(state.sends.length,2);
  } finally { delete globalThis.__inviteTest; await unlink(target); }
});
