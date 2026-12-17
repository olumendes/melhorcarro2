import { expect, test } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as XLSX from "xlsx";

const shots = "/opt/cursor/artifacts/followup";

test("formulário de demonstração confirma sem erro", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Peça uma demonstração" }).first().click();
  await page.getByLabel("Nome", { exact: true }).fill("João Teste");
  await page.getByLabel("E-mail").fill(`joao.${info.project.name}@revenda.test`);
  await page.getByLabel("Nome da loja").fill("Revenda Browser");
  await page.getByLabel("Cidade").fill("Belo Horizonte");
  await page.getByTestId("demo-submit").click();
  await expect(page.getByTestId("demo-success")).toBeVisible();
  expect(errors).toEqual([]);
  if (info.project.name === "webkit") {
    await page.screenshot({ path: path.join(shots, "demo-webkit.png"), fullPage: true });
  }
});

test("preços mostra o plano Revenda", async ({ page }) => {
  await page.goto("/precos");
  await expect(page.getByRole("heading", { name: "Revenda", exact: true })).toBeVisible();
  await expect(page.getByText("R$ 149").first()).toBeVisible();
});

test("login, busca, comparação, FIPE e ranking", async ({ page }, info) => {
  await page.goto("/entrar");
  await page.getByTestId("login-email").fill("demo@melhorcarro.local");
  await page.getByTestId("login-password").fill("Demonstracao149");
  await page.getByTestId("login-submit").click();
  await expect(page.getByRole("heading", { name: "Estoque" })).toBeVisible();
  await page.getByTestId("vehicle-search").fill("Civic");
  await expect(page.getByText("Honda Civic EXL 2.0 2020")).toBeVisible();
  await expect(page.getByText("abaixo da FIPE").first()).toBeVisible();
  await page.getByTestId("vehicle-search").fill("");
  await page.getByRole("button", { name: "Comparar" }).nth(0).click();
  await page.getByRole("button", { name: "Comparar" }).nth(1).click();
  await page.getByTestId("open-compare").click();
  await expect(page.getByRole("heading", { name: "Comparação" })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByTestId("new-vehicle").click();
  await page.getByRole("button", { name: "Carregar marcas" }).click();
  const marca = page.getByTestId("fipe-marca");
  await expect(marca.locator("option")).not.toHaveCount(1, { timeout: 20_000 });
  await expect(marca.locator("option", { hasText: "Honda" })).toHaveCount(1);
  if (info.project.name === "chromium") {
    await page.screenshot({ path: path.join(shots, "fipe-marcas.png") });
  }
  await page.getByRole("button", { name: "Cancelar" }).click();

  await page.getByRole("button", { name: "Curtir" }).first().click();
  await page.getByRole("link", { name: "Ranking" }).click();
  await expect(page.getByRole("heading", { name: "Ranking dos curtidos" })).toBeVisible();
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("heading", { name: /estoque da sua revenda/i })).toBeVisible();
});

test("conta nova importa planilha, carrega exemplo e exporta", async ({ page }, info) => {
  const email = `loja.${info.project.name}.${Date.now()}@exemplo.test`;
  await page.goto("/criar-conta");
  await page.getByLabel("Seu nome").fill("Marina");
  await page.getByLabel("Nome da loja").fill(`Loja ${info.project.name}`);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("senha-segura");
  await page.getByTestId("register-submit").click();
  await expect(page.getByRole("heading", { name: "Estoque" })).toBeVisible();
  await page.getByTestId("load-sample").click();
  await expect(page.getByText("Honda Civic EXL 2.0 2020")).toBeVisible();
  await page.getByTestId("import-file").setInputFiles(path.resolve("public/exemplo-estoque.csv"));
  await expect(page.getByText("Fiat Mobi Like 2021")).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-excel").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/estoque_melhorcarro_.+\.xlsx/);
});

test("importa uma planilha Excel", async ({ page }, info) => {
  const file = path.join(os.tmpdir(), `estoque-${info.project.name}.xlsx`);
  const sheet = XLSX.utils.aoa_to_sheet([
    ["Nome do Carro", "Valor", "KM", "Ano", "Cidade"],
    ["Saveiro Excel 2019", "R$ 61.000", "40.000 km", "2019", "Belo Horizonte, MG"],
  ]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Carros");
  XLSX.writeFile(book, file);

  await page.goto("/entrar");
  await page.getByTestId("login-email").fill("demo@melhorcarro.local");
  await page.getByTestId("login-password").fill("Demonstracao149");
  await page.getByTestId("login-submit").click();
  await page.getByTestId("import-file").setInputFiles(file);
  await expect(page.getByRole("heading", { name: "Saveiro Excel 2019" }).first()).toBeVisible();
  fs.unlinkSync(file);
});

test("mostra foto por URL, arquivo enviado, placeholder e CSV", async ({ page }, info) => {
  const photoUrl =
    "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Fiat_Mobi_1.0_Like_2021.jpg/960px-Fiat_Mobi_1.0_Like_2021.jpg";
  await page.goto("/entrar");
  await page.getByTestId("login-email").fill("demo@melhorcarro.local");
  await page.getByTestId("login-password").fill("Demonstracao149");
  await page.getByTestId("login-submit").click();
  await expect(page.getByRole("heading", { name: "Estoque" })).toBeVisible();

  await page.getByTestId("new-vehicle").click();
  await page.getByLabel("Nome", { exact: true }).fill(`Foto URL ${info.project.name}`);
  await page.getByLabel("Preço pedido").fill("R$ 41.000");
  await page.getByTestId("photo-url").fill(photoUrl);
  await page.getByTestId("save-vehicle").click();
  const byUrl = page.getByTestId("vehicle-card").filter({ hasText: `Foto URL ${info.project.name}` });
  await expect(byUrl.getByTestId("car-photo").first()).toHaveAttribute("src", photoUrl);

  await page.getByTestId("new-vehicle").click();
  await page.getByLabel("Nome", { exact: true }).fill(`Sem foto ${info.project.name}`);
  await page.getByLabel("Preço pedido").fill("R$ 42.000");
  await page.getByTestId("photo-url").fill("http://127.0.0.1:8080/api/ping");
  await page.getByTestId("save-vehicle").click();
  const broken = page.getByTestId("vehicle-card").filter({ hasText: `Sem foto ${info.project.name}` });
  await expect(broken.getByTestId("photo-placeholder").first()).toBeVisible();

  const png = path.join(os.tmpdir(), `foto-${info.project.name}.png`);
  fs.writeFileSync(
    png,
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  );
  await page.getByTestId("new-vehicle").click();
  await page.getByLabel("Nome", { exact: true }).fill(`Foto arquivo ${info.project.name}`);
  await page.getByLabel("Preço pedido").fill("R$ 43.000");
  await page.getByTestId("photo-file").setInputFiles(png);
  await page.getByTestId("save-vehicle").click();
  const uploaded = page.getByTestId("vehicle-card").filter({ hasText: `Foto arquivo ${info.project.name}` });
  await expect(uploaded.getByTestId("car-photo").first()).toHaveAttribute("src", /\/api\/vehicles\/.+\/foto$/);
  fs.unlinkSync(png);

  await page.getByTestId("import-file").setInputFiles(path.resolve("public/exemplo-estoque.csv"));
  const imported = page.getByTestId("vehicle-card").filter({ hasText: "Fiat Mobi Like 2021" });
  await expect(imported.getByTestId("car-photo").first()).toHaveAttribute("src", /Fiat_Mobi_1\.0_Like_2021/);
});

test("quem não é admin vê só o aviso de acesso", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByTestId("login-email").fill("norte@melhorcarro.local");
  await page.getByTestId("login-password").fill("Demonstracao149");
  await page.getByTestId("login-submit").click();
  await expect(page.getByRole("heading", { name: "Estoque" })).toBeVisible();
  await page.goto("/app/pedidos");
  await expect(page.getByText("Acesso restrito.")).toBeVisible();
  await expect(page.getByText("Nenhum pedido ainda.")).toHaveCount(0);
});

test("loja cancelada vê a tela de assinatura", async ({ page }, info) => {
  await page.goto("/entrar");
  await page.getByTestId("login-email").fill("inativa@melhorcarro.local");
  await page.getByTestId("login-password").fill("Demonstracao149");
  await page.getByTestId("login-submit").click();
  await expect(page.getByTestId("paywall")).toBeVisible();
  await expect(page.getByText("Honda Civic")).toHaveCount(0);
  if (info.project.name === "webkit") {
    await page.screenshot({ path: path.join(shots, "paywall-webkit.png") });
  }
});
