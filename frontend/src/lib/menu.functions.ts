import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "../integrations/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error || !data) throw new Error("Forbidden: admin only");
}

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  price_paise: z.number().int().min(0).max(1_000_000),
  weight: z.string().trim().max(40).optional().nullable(),
  tag: z.string().trim().max(40).optional().nullable(),
  image_base64: z.string().min(20),
  image_content_type: z.string().regex(/^image\/(png|jpe?g|webp)$/),
});

export const createMenuItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("../integrations/client.server");

    const base64 = data.image_base64.includes(",")
      ? data.image_base64.split(",")[1]
      : data.image_base64;
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    if (bytes.byteLength > 3 * 1024 * 1024) {
      throw new Error("Image too large (max 3 MB)");
    }
    const ext = data.image_content_type === "image/png" ? "png"
      : data.image_content_type === "image/webp" ? "webp" : "jpg";
    const filename = `${crypto.randomUUID()}.${ext}`;

    const up = await supabaseAdmin.storage
      .from("menu-images")
      .upload(filename, bytes, { contentType: data.image_content_type, upsert: false });
    if (up.error) throw new Error(up.error.message);

    const { data: row, error } = await context.supabase
      .from("menu_items")
      .insert({
        name: data.name,
        price_paise: data.price_paise,
        weight: data.weight ?? null,
        tag: data.tag ?? null,
        image_path: filename,
        created_by: context.userId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteMenuItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: row } = await context.supabase
      .from("menu_items")
      .select("image_path")
      .eq("id", data.id)
      .maybeSingle();
    const { error } = await context.supabase.from("menu_items").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    if (row?.image_path) {
      const { supabaseAdmin } = await import("../integrations/client.server");
      await supabaseAdmin.storage.from("menu-images").remove([row.image_path]);
    }
    return { ok: true };
  });