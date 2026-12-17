import type { Env } from "./db";

export interface DemoNotice {
  name: string;
  email: string;
  phone: string;
  storeName: string;
  city: string;
  message: string;
}

export type EmailStatus = "enviado" | "nao_configurado" | "falhou";

function noticeText(demo: DemoNotice): { subject: string; text: string } {
  return {
    subject: `Pedido de demonstração — ${demo.storeName}`,
    text: [
      "Chegou um pedido de demonstração do MelhorCarro.",
      "",
      `Nome: ${demo.name}`,
      `E-mail: ${demo.email}`,
      `Telefone: ${demo.phone || "—"}`,
      `Loja: ${demo.storeName}`,
      `Cidade: ${demo.city || "—"}`,
      "",
      demo.message || "Sem mensagem.",
      "",
      "Os pedidos também ficam em /app/pedidos para o e-mail administrador.",
    ].join("\n"),
  };
}

async function sendWithResend(env: Env, to: string, subject: string, text: string) {
  const from = env.RESEND_FROM || "MelhorCarro <onboarding@resend.dev>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  if (!response.ok) {
    throw new Error(`Resend respondeu ${response.status}.`);
  }
}

export async function notifyDemoRequest(env: Env, demo: DemoNotice): Promise<EmailStatus> {
  const to = (env.NOTIFY_EMAIL || env.ADMIN_EMAIL || "").trim();
  if (!to) return "nao_configurado";
  const { subject, text } = noticeText(demo);
  const cloudflareReady = Boolean(env.EMAIL && env.EMAIL_FROM);
  const resendReady = Boolean(env.RESEND_API_KEY);
  if (!cloudflareReady && !resendReady) return "nao_configurado";

  try {
    if (cloudflareReady && env.EMAIL && env.EMAIL_FROM) {
      await env.EMAIL.send({ to, from: env.EMAIL_FROM, subject, text });
      return "enviado";
    }
  } catch (error) {
    console.error("Falha no Email Routing da Cloudflare.", error instanceof Error ? error.message : "");
    if (!resendReady) return "falhou";
  }

  try {
    await sendWithResend(env, to, subject, text);
    return "enviado";
  } catch (error) {
    console.error("Falha no envio pela Resend.", error instanceof Error ? error.message : "");
    return "falhou";
  }
}
