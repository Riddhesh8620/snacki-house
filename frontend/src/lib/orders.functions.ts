import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "../integrations/auth-middleware";

const SHOP_NAME = "Snacki House";
const SHOP_PHONE = "+91 7506437508";

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error || !data) throw new Error("Forbidden: admin only");
}

const orderItemSchema = z.object({
  menu_item_id: z.string().uuid().nullable().optional(),
  name: z.string().min(1).max(80),
  qty: z.number().int().min(1).max(5),
  unit_price_paise: z.number().int().min(0).max(65),
});

export const listOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const createOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        customer_name: z.string().trim().min(1).max(80),
        customer_phone: z.string().trim().min(5).max(20),
        address: z.string().trim().max(400).optional().nullable(),
        notes: z.string().trim().max(400).optional().nullable(),
        items: z.array(orderItemSchema).min(1).max(50),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const subtotal = data.items.reduce(
      (s, i) => s + i.qty * i.unit_price_paise,
      0,
    );
    const { data: row, error } = await context.supabase
      .from("orders")
      .insert({
        customer_name: data.customer_name,
        customer_phone: data.customer_phone,
        address: data.address ?? null,
        notes: data.notes ?? null,
        items: data.items,
        subtotal_paise: subtotal,
        speed_post_paise: 0,
        total_paise: subtotal,
        status: "pending_charges",
        created_by: context.userId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const setSpeedPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        speed_post_paise: z.number().int().min(0).max(1_000_000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: existing, error: e1 } = await context.supabase
      .from("orders")
      .select("subtotal_paise")
      .eq("id", data.id)
      .single();
    if (e1 || !existing) throw new Error("Order not found");
    const total = existing.subtotal_paise + data.speed_post_paise;
    const { data: row, error } = await context.supabase
      .from("orders")
      .update({
        speed_post_paise: data.speed_post_paise,
        total_paise: total,
        status: "awaiting_payment",
      })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const generateReceipt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: order, error } = await context.supabase
      .from("orders")
      .select("*")
      .eq("id", data.id)
      .single();
    if (error || !order) throw new Error("Order not found");

    const upi_vpa = process.env.SNACKI_UPI_VPA ?? "snackihouse@upi";

    const { renderReceiptPdf } = await import("./receipt.server");
    const pdfBytes = await renderReceiptPdf({
      orderNo: order.order_no,
      customerName: order.customer_name,
      customerPhone: order.customer_phone,
      address: order.address,
      items: order.items as any,
      subtotal_paise: order.subtotal_paise,
      speed_post_paise: order.speed_post_paise,
      total_paise: order.total_paise,
      upi_vpa,
      shop_name: SHOP_NAME,
      shop_phone: SHOP_PHONE,
    });

    const { supabaseAdmin } =
      await import("../integrations/client.server");
    const filename = `order-${order.order_no}-${Date.now()}.pdf`;
    const up = await supabaseAdmin.storage
      .from("receipts")
      .upload(filename, pdfBytes, {
        contentType: "application/pdf",
        upsert: true,
      });
    if (up.error) throw new Error(up.error.message);

    await context.supabase
      .from("orders")
      .update({ receipt_path: filename })
      .eq("id", order.id);

    const signed = await supabaseAdmin.storage
      .from("receipts")
      .createSignedUrl(filename, 60 * 60 * 24 * 30); // 30 days
    if (signed.error) throw new Error(signed.error.message);
    return { url: signed.data.signedUrl, filename };
  });

export const signReceipt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ path: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } =
      await import("../integrations/client.server");
    const signed = await supabaseAdmin.storage
      .from("receipts")
      .createSignedUrl(data.path, 60 * 60 * 24 * 30);
    if (signed.error) throw new Error(signed.error.message);
    return { url: signed.data.signedUrl };
  });

export const markPaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        upi_ref: z.string().trim().max(80).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("orders")
      .update({ status: "paid", upi_ref: data.upi_ref ?? null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
