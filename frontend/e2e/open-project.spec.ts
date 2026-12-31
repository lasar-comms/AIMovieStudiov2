import { expect, test, type Page } from "@playwright/test";

const project = (id: string, name: string) => ({
  id, name, description: "", created_at: "2026-12-01T10:00:00", asset_count: 0, shot_count: 0,
});

/** Shows two projects without a backend. The page of a project does not arrive until `release` is called. */
async function openProjects(page: Page) {
  let release = () => {};
  const released = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/**", (route) => route.fulfill({ status: 503, json: { detail: "No backend in this test" } }));
  await page.route(/\/api\/projects\/?$/, (route) =>
    route.fulfill({ json: [project("fox", "Fox"), project("owl", "Owl")] }));
  await page.route(/\/project\/\w+\?.*_rsc=/, async (route) => {
    await released;
    await route.continue();
  });
  await page.goto("/projects");
  await expect(page.getByRole("link", { name: /Fox/ })).toBeVisible();
  return release;
}

test("a clicked project shows that it is opening until its page arrives", async ({ page }) => {
  const release = await openProjects(page);
  const fox = page.getByRole("link", { name: /Fox/ });
  const owl = page.getByRole("link", { name: /Owl/ });

  await fox.click();
  await expect(fox.getByRole("status")).toHaveText("Opening…");
  await expect(owl.getByRole("status")).toHaveCount(0);
  await expect(page).toHaveURL(/\/projects$/);

  release();
  await expect(page).toHaveURL(/\/project\/fox$/, { timeout: 60_000 });
});

test("a project opened in a new tab does not look like it is opening here", async ({ page }) => {
  await openProjects(page);
  const fox = page.getByRole("link", { name: /Fox/ });

  await fox.click({ modifiers: ["ControlOrMeta"] });
  await expect(fox.getByRole("status")).toHaveCount(0);
});
