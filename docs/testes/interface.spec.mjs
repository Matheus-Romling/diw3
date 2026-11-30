import { test, expect } from "@playwright/test";

async function entrar(page, perfil) {
  await page.goto("/");
  await page.getByRole("button", { name: perfil, exact: true }).click();
  await page.getByRole("button", { name: "Entrar no portal" }).click();
  await expect(page.getByRole("heading", { name: /Olá,/ })).toBeVisible();
}

test("aluno confirma, recarrega, cancela e acompanha a notificação", async ({
  page,
}) => {
  const erros = [];
  page.on("pageerror", (erro) => erros.push(erro.message));
  await entrar(page, "Aluno");
  await page.getByRole("link", { name: "Disciplinas disponíveis" }).click();
  for (let i = 1; i <= 4; i++)
    await page.locator(`#escolha-oferta-${i}`).selectOption("obrigatoria");
  await page.locator("#escolha-oferta-5").selectOption("optativa");
  await page.getByRole("button", { name: "Confirmar matrículas" }).click();
  await expect(
    page.getByRole("heading", { name: "Minhas matrículas", exact: true }),
  ).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(5);
  await page.reload();
  await expect(page.locator("tbody tr")).toHaveCount(5);
  await page
    .getByRole("button", { name: "Cancelar", exact: true })
    .last()
    .click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(
    page.getByText("Matrícula cancelada.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator("tbody tr").last()).toContainText("Cancelada");
  await page.getByRole("link", { name: "Cobranças", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(
    page.getByText("Pendente de integração", { exact: true }),
  ).toHaveCount(2);
  expect(erros).toEqual([]);
});

test("professor consulta alunos das próprias turmas", async ({ page }) => {
  await entrar(page, "Professor");
  await page.getByRole("link", { name: "Minhas turmas", exact: true }).click();
  await expect(page.locator("main .surface")).toHaveCount(4);
  await expect(page.getByText("Lucas Ferreira", { exact: true })).toHaveCount(
    2,
  );
  await expect(
    page.getByRole("link", { name: "Gestão acadêmica" }),
  ).toHaveCount(0);
});

test("secretaria mantém cadastros e encerra o período", async ({ page }) => {
  await entrar(page, "Secretaria");
  await page
    .getByRole("link", { name: "Gestão acadêmica", exact: true })
    .click();
  await page.getByRole("button", { name: "Novo curso" }).click();
  await page
    .getByLabel("Nome do curso", { exact: true })
    .fill("Sistemas de Informação");
  await page.getByLabel("Total de créditos").fill("220");
  await page.getByRole("button", { name: "Salvar registro" }).click();
  await expect(
    page.getByRole("cell", { name: "Sistemas de Informação", exact: true }),
  ).toBeVisible();
  const linha = page
    .locator("tr")
    .filter({ hasText: "Sistemas de Informação" });
  await linha.getByRole("button", { name: "Editar", exact: true }).click();
  await page.getByLabel("Total de créditos").fill("224");
  await page.getByRole("button", { name: "Salvar registro" }).click();
  await expect(linha).toContainText("224");
  await linha.getByRole("button", { name: "Excluir", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(linha).toHaveCount(0);
  await page.getByRole("button", { name: "Disciplinas", exact: true }).click();
  await page.getByRole("button", { name: "Nova disciplina" }).click();
  await page.getByLabel("Código", { exact: true }).fill("LABTESTE");
  await page
    .getByLabel("Nome da disciplina", { exact: true })
    .fill("Disciplina de teste");
  await page.getByLabel("Curso", { exact: true }).selectOption("curso-1");
  await page.getByLabel("Créditos", { exact: true }).fill("4");
  await page
    .getByLabel("Descrição", { exact: true })
    .fill("Disciplina para verificar a geração do currículo.");
  await page.getByRole("button", { name: "Salvar registro" }).click();
  await expect(
    page.getByRole("cell").filter({ hasText: "Disciplina de teste" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Currículo", exact: true }).click();
  await page.getByRole("button", { name: "Nova oferta" }).click();
  await page
    .getByLabel("Disciplina", { exact: true })
    .selectOption({ label: "Disciplina de teste" });
  await page
    .getByLabel("Professor responsável", { exact: true })
    .selectOption("professor-1");
  await page
    .getByLabel("Horário", { exact: false })
    .fill("Sábado · 10h às 11h40");
  await page.getByRole("button", { name: "Salvar registro" }).click();
  const oferta = page.locator("tr").filter({ hasText: "Disciplina de teste" });
  await expect(oferta).toContainText("0 / 60");
  await oferta.getByRole("button", { name: "Editar", exact: true }).click();
  await page
    .getByLabel("Horário", { exact: false })
    .fill("Sábado · 14h às 15h40");
  await page.getByRole("button", { name: "Salvar registro" }).click();
  await oferta.getByRole("button", { name: "Excluir", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(oferta).toHaveCount(0);
  await page.getByRole("button", { name: "Períodos", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Encerrar", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  const inicio = new Date();
  inicio.setDate(inicio.getDate() - 3);
  const fim = new Date();
  fim.setDate(fim.getDate() - 1);
  const local = (d) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  await page.getByLabel("Início das matrículas").fill(local(inicio));
  await page.getByLabel("Fim das matrículas").fill(local(fim));
  await page.getByRole("button", { name: "Salvar registro" }).click();
  await page.getByRole("button", { name: "Encerrar", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "Encerrado", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Currículo", exact: true }).click();
  await expect(page.getByText("ativa", { exact: true })).toHaveCount(4);
  await expect(page.getByText("cancelada", { exact: true })).toHaveCount(4);
});

test("interface móvel não possui rolagem horizontal e permite busca", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrar(page, "Aluno");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "Disciplinas disponíveis" }).click();
  await page.getByRole("searchbox").fill("Interfaces");
  await expect(page.locator(".discipline-card")).toHaveCount(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
