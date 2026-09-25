import type { RequestHandler } from "express";

const ALLOWED_IMAGE_HOSTS = new Set(["img.olx.com.br"]);

export const handleImageProxy: RequestHandler = async (req, res) => {
  const rawUrl = typeof req.query.url === "string" ? req.query.url : "";

  let imageUrl: URL;
  try {
    imageUrl = new URL(rawUrl);
  } catch {
    res.status(400).json({ error: "URL de imagem inválida" });
    return;
  }

  if (imageUrl.protocol !== "https:" || !ALLOWED_IMAGE_HOSTS.has(imageUrl.hostname)) {
    res.status(403).json({ error: "Domínio de imagem não permitido" });
    return;
  }

  try {
    const upstream = await fetch(imageUrl, {
      headers: { Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8" },
      redirect: "error",
    });

    if (!upstream.ok) {
      res.status(upstream.status).end();
      return;
    }

    const contentType = upstream.headers.get("content-type") || "";
    if (!contentType.toLowerCase().startsWith("image/")) {
      res.status(415).end();
      return;
    }

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
    res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    res.status(502).json({ error: "Não foi possível carregar a imagem" });
  }
};
