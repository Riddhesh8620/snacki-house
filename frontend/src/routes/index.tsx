import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState, type FormEvent } from "react";
import { supabase } from "../integrations/client";
import { useAuth } from "@/lib/auth";
import { createMenuItem, deleteMenuItem } from "@/lib/menu.functions";
import { imageUrl, rupees } from "@/lib/format";
import {
  buildOrderMessage,
  buildWhatsAppUrl,
  ORDER_WHATSAPP_NUMBER,
  SHOP_NAME,
  type CartItem,
} from "@/lib/whatsapp";
import { toast } from "sonner";

interface MenuItem {
  id: string;
  name: string;
  price_paise: number;
  weight: string | null;
  tag: string | null;
  image_path: string | null;
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${SHOP_NAME} — Instant Mixes, Homemade Taste` },
      {
        name: "description",
        content:
          "Order Snacki House instant mixes on WhatsApp — locho, khaman, vada, idli and more. 200g packs, ₹65 each.",
      },
      { property: "og:title", content: `${SHOP_NAME} — Instant Mixes` },
      {
        property: "og:description",
        content: "Homemade taste, ready in 10–15 minutes. Order on WhatsApp.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const qc = useQueryClient();
  const auth = useAuth();
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["menu"],
    queryFn: async (): Promise<MenuItem[]> => {
      const { data, error } = await supabase
        .from("menu_items")
        .select("id,name,price_paise,weight,tag,image_path")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as MenuItem[];
    },
  });
  const [cart, setCart] = useState<Record<string, number>>({});
  const [showAdd, setShowAdd] = useState(false);

  const cartLines = useMemo(
    () =>
      items
        .map((item) => ({
          item: {
            id: item.id,
            name: item.name,
            price: item.price_paise / 100,
            weight: item.weight,
          } satisfies CartItem,
          qty: cart[item.id] ?? 0,
        }))
        .filter((l) => l.qty > 0),
    [items, cart],
  );
  const cartCount = cartLines.reduce((s, l) => s + l.qty, 0);
  const cartTotal = cartLines.reduce((s, l) => s + l.qty * l.item.price, 0);

  function inc(id: string, by = 1) {
    setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + by) }));
  }

  function placeOrder() {
    if (cartLines.length === 0) return;
    const msg = buildOrderMessage(cartLines);
    window.open(buildWhatsAppUrl(msg), "_blank", "noopener");
  }

  const removeFn = useServerFn(deleteMenuItem);
  const removeItem = useMutation({
    mutationFn: (id: string) => removeFn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["menu"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="min-h-screen pb-32">
      <Header auth={auth} />

      <main className="mx-auto max-w-6xl px-4 py-8">
        <FeatureStrip />

        <div className="mt-8 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-3xl font-bold text-secondary">Our Menu</h2>
            <p className="text-sm text-muted-foreground">
              200g pack · Uniform price ₹65 · Recipe inside every packet
            </p>
          </div>
          {auth.isAdmin && (
            <div className="flex gap-2">
              <a
                href="/admin/orders"
                className="rounded-full border border-secondary px-4 py-2 text-sm font-semibold text-secondary"
              >
                Orders
              </a>
              <button
                onClick={() => setShowAdd(true)}
                className="rounded-full bg-secondary px-4 py-2 text-sm font-semibold text-secondary-foreground shadow-md transition hover:opacity-90"
              >
                + Add Item
              </button>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="mt-10 grid place-items-center text-muted-foreground">
            Loading menu…
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                qty={cart[item.id] ?? 0}
                onInc={() => inc(item.id, +1)}
                onDec={() => inc(item.id, -1)}
                onRemove={auth.isAdmin ? () => removeItem.mutate(item.id) : undefined}
              />
            ))}
          </div>
        )}
      </main>

      {cartCount > 0 && (
        <CartBar count={cartCount} total={cartTotal} onOrder={placeOrder} />
      )}

      {showAdd && <AddItemModal onClose={() => setShowAdd(false)} />}
    </div>
  );
}

/* ---------- Header ---------- */

function Header({ auth }: { auth: ReturnType<typeof useAuth> }) {
  async function signOut() {
    await supabase.auth.signOut();
    window.location.reload();
  }
  return (
    <header className="ribbon">
      <div className="relative mx-auto max-w-6xl px-4 py-6 text-center">
        <div className="inline-flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary-foreground/15 text-2xl">
            🏠
          </div>
          <div className="text-left">
            <h1 className="text-3xl font-bold leading-none">{SHOP_NAME}</h1>
          </div>
        </div>
        <div className="absolute right-4 top-4 text-xs">
          {auth.loading ? null : auth.user ? (
            <div className="flex items-center gap-2">
              {auth.isAdmin && (
                <span className="rounded-full bg-primary-foreground/20 px-2 py-0.5 text-[10px] font-bold uppercase">
                  Admin
                </span>
              )}
              <span className="opacity-90">{auth.user.phone}</span>
              <button
                onClick={signOut}
                className="rounded-full bg-primary-foreground/15 px-2.5 py-1 text-[11px] hover:bg-primary-foreground/25"
              >
                Sign out
              </button>
            </div>
          ) : (
            <a
              href="/auth"
              className="rounded-full bg-primary-foreground/20 px-3 py-1 font-semibold hover:bg-primary-foreground/30"
            >
              Sign in
            </a>
          )}
        </div>
        <p className="mt-3 text-xs uppercase tracking-[0.25em] opacity-90">
          Instant Mixes · Homemade Taste · Ready in Minutes
        </p>
      </div>
    </header>
  );
}

/* ---------- Feature strip ---------- */

function FeatureStrip() {
  const features = [
    { icon: "🤲", label: "No tension for nasta now!" },
    { icon: "⏱️", label: "Just 10–15 mins prep" },
    { icon: "🌿", label: "No preservatives · 100% veg" },
    { icon: "📖", label: "Recipe in every packet" },
  ];
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {features.map((f) => (
          <div key={f.label} className="flex flex-col items-center text-center">
            <div className="text-2xl">{f.icon}</div>
            <div className="mt-1 text-xs font-semibold text-primary">
              {f.label}
            </div>
          </div>
        ))}
      </div>
      <div className="ribbon mt-4 rounded-full px-4 py-2 text-center text-sm font-semibold">
        200g Packet · Uniform Price: ₹65 only!
      </div>
    </div>
  );
}

/* ---------- Item card ---------- */

function ItemCard({
  item,
  qty,
  onInc,
  onDec,
  onRemove,
}: {
  item: MenuItem;
  qty: number;
  onInc: () => void;
  onDec: () => void;
  onRemove?: () => void;
}) {
  const src = imageUrl(item.image_path ? `menu-images/${item.image_path}` : null);
  return (
    <article className="group relative flex overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition hover:shadow-md">
      <div className="relative h-28 w-28 flex-shrink-0 bg-muted">
        {src ? (
          <img
            src={src}
            alt={item.name}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-[10px] uppercase tracking-wide text-muted-foreground">
            No image
          </div>
        )}
        {item.tag && (
          <span className="badge-bestseller absolute left-1 top-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
            {item.tag === "bestseller" ? "Bestseller" : "Most loved"}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-bold leading-tight text-secondary">
            {item.name}
          </h3>
          <div className="text-right">
            <div className="text-lg font-bold text-primary">{rupees(item.price_paise)}</div>
            <div className="text-[10px] text-muted-foreground">/{item.weight}</div>
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between pt-3">
          {qty === 0 ? (
            <button
              onClick={onInc}
              className="rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
            >
              + Add
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-full border border-primary bg-primary/5 px-1">
              <button
                onClick={onDec}
                className="grid h-7 w-7 place-items-center rounded-full text-primary hover:bg-primary/10"
                aria-label="Decrease"
              >
                −
              </button>
              <span className="min-w-[1.5rem] text-center text-sm font-bold text-primary">
                {qty}
              </span>
              <button
                onClick={onInc}
                className="grid h-7 w-7 place-items-center rounded-full text-primary hover:bg-primary/10"
                aria-label="Increase"
              >
                +
              </button>
            </div>
          )}

          {onRemove && (
            <button
              onClick={onRemove}
              className="text-[11px] text-muted-foreground hover:text-destructive"
            >
              Remove
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

/* ---------- Cart bar ---------- */

function CartBar({
  count,
  total,
  onOrder,
}: {
  count: number;
  total: number;
  onOrder: () => void;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div>
          <div className="text-xs text-muted-foreground">
            {count} item{count > 1 ? "s" : ""} in cart
          </div>
          <div className="text-lg font-bold text-primary">₹{total}</div>
        </div>
        <button
          onClick={onOrder}
          className="inline-flex items-center gap-2 rounded-full bg-[#25D366] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[#25D366]/30 transition hover:brightness-110"
        >
          <span>💬</span>
          Order on WhatsApp
        </button>
      </div>
    </div>
  );
}

/* ---------- Add item modal ---------- */

function AddItemModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const createFn = useServerFn(createMenuItem);
  const [name, setName] = useState("");
  const [price, setPrice] = useState<number>(65);
  const [weight, setWeight] = useState("200g");
  const [thumb, setThumb] = useState<string>("");
  const [contentType, setContentType] = useState<string>("");
  const [err, setErr] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      createFn({
        data: {
          name,
          price_paise: Math.round(price * 100),
          weight,
          tag: null,
          image_base64: thumb,
          image_content_type: contentType,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["menu"] });
      onClose();
    },
    onError: (e: Error) => setErr(e.message),
  });

  async function onFile(file: File | undefined) {
    if (!file) return;
    setErr(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      setThumb(dataUrl);
      setContentType(file.type || "image/jpeg");
    } catch {
      setErr("Could not read image");
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!thumb) {
      setErr("Please upload a thumbnail");
      return;
    }
    create.mutate();
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-foreground/40 p-4"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-xl font-bold text-secondary">Add new item</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4">
          <Field label="Name">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Khichu Flour"
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Price (₹)">
              <input
                type="number"
                min={1}
                required
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </Field>
            <Field label="Weight">
              <input
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="200g"
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </Field>
          </div>

          <Field label="Thumbnail">
            <div className="flex items-center gap-3">
              <label className="flex-1 cursor-pointer rounded-md border border-dashed border-border bg-background px-3 py-2 text-center text-xs text-muted-foreground hover:border-primary">
                {thumb ? "Change image…" : "Choose image…"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => onFile(e.target.files?.[0])}
                />
              </label>
              {thumb && (
                <img
                  src={thumb}
                  alt="Preview"
                  className="h-14 w-14 rounded-md object-cover ring-1 ring-border"
                />
              )}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Sent to the mock API as a base64 data URL inside JSON.
            </p>
          </Field>

          {err && (
            <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {err}
            </div>
          )}

          <button
            type="submit"
            disabled={create.isPending}
            className="w-full rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
          >
            {create.isPending ? "Uploading…" : "Add to menu"}
          </button>

          <p className="text-center text-[11px] text-muted-foreground">
            Orders go to WhatsApp {ORDER_WHATSAPP_NUMBER}
          </p>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}
