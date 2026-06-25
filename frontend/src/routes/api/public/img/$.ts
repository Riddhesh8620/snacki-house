import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/img/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const splat = params._splat;
        if (!splat) return new Response("Missing path", { status: 400 });
        const [bucket, ...rest] = splat.split("/");
        const path = rest.join("/");
        if (bucket !== "menu-images" || !path) {
          return new Response("Not found", { status: 404 });
        }
        const { supabaseAdmin } = await import("../../../../integrations/client.server");
        const { data, error } = await supabaseAdmin.storage.from(bucket).download(path);
        if (error || !data) return new Response("Not found", { status: 404 });
        const buf = await data.arrayBuffer();
        return new Response(buf, {
          headers: {
            "content-type": data.type || "image/jpeg",
            "cache-control": "public, max-age=86400",
          },
        });
      },
    },
  },
});