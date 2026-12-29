import { expect, test } from "@playwright/test";

test("opens the editor and updates furniture budget with undo and redo", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Furniture", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("$2,330").first()).toBeVisible();
  await page.getByTitle("Add Olso Sofa to the room").click();
  await expect(page.getByText("$3,620").first()).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("$2,330").first()).toBeVisible();
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.getByText("$3,620").first()).toBeVisible();
});

test("adds and removes a wall opening", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Room" }).click();
  await page.getByRole("button", { name: "Add window" }).click();
  await expect(page.getByRole("heading", { name: "Window opening" })).toBeVisible();
  await page.getByRole("button", { name: "Remove opening" }).click();
  await expect(page.getByRole("heading", { name: "Room settings" })).toBeVisible();
});
