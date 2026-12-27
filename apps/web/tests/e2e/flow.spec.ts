import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test("register, organize, monitor, test and inspect a website", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/register");
  await page.getByLabel("Name (optional)").fill("E2E Owner");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a-secure-e2e-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Create your first organization" })).toBeVisible();

  await page.getByRole("button", { name: "Create organization", exact: true }).click();
  await page.getByLabel("Organization name").fill("E2E Organization");
  await page.getByLabel("URL slug").fill(`e2e-org-${Date.now()}`);
  await page.getByRole("button", { name: "Create organization", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: /Good to see you/ })).toBeVisible();

  await page.getByRole("link", { name: "Add website", exact: true }).first().click();
  await page.getByRole("button", { name: "Add website", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("E2E Fixture");
  await page.getByLabel("URL", { exact: true }).fill("http://127.0.0.1:4010");
  await page.getByLabel("Environment").selectOption("test");
  await page.getByRole("button", { name: "Save website" }).click();
  await expect(page.getByText("E2E Fixture", { exact: true }).first()).toBeVisible();

  await page.getByRole("link", { name: "E2E Fixture", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "E2E Fixture" })).toBeVisible();
  await page.getByRole("button", { name: "HTTP", exact: true }).click();
  await page.goto("/app/executions");
  await expect(page.getByText("passed", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("link", { name: "View", exact: true }).first().click();
  await expect(page.getByText("Check results", { exact: true })).toBeVisible();
  await expect(page.getByText(/HTTP 200/).first()).toBeVisible();

  // Create a persisted browser journey through the developer editor.
  await page.goto("/app/journeys");
  await page.getByLabel("Journey name").fill("E2E browser journey");
  const definition = JSON.stringify(
    {
      version: 1,
      steps: [
        { action: "goto", url: "http://127.0.0.1:4010" },
        {
          action: "assertText",
          locator: { strategy: "role", role: "heading", name: "FlowCheck fixture" },
          contains: "FlowCheck",
        },
        { action: "screenshot", name: "e2e" },
      ],
    },
    null,
    2,
  );
  await page.getByLabel("Versioned definition").fill(definition);
  await page.getByRole("button", { name: "Save journey" }).click();
  await expect(page.getByText("Journey saved as a versioned definition.")).toBeVisible();

  // Execute the saved journey through the same authorized API used by the UI.
  const cookies = await page.context().cookies();
  const csrf = cookies.find((cookie) => cookie.name === "flowcheck_csrf")?.value;
  const orgResponse = await page.request.get("/api/organizations");
  expect(orgResponse.ok()).toBeTruthy();
  const org = (await orgResponse.json()).organizations[0];
  const websitesResponse = await page.request.get(`/api/organizations/${org.id}/websites`);
  expect(websitesResponse.ok()).toBeTruthy();
  const website = (await websitesResponse.json()).data[0];
  const journeysResponse = await page.request.get(
    `/api/organizations/${org.id}/websites/${website.id}/journeys`,
  );
  expect(journeysResponse.ok()).toBeTruthy();
  const journey = (await journeysResponse.json()).journeys[0];
  const runResponse = await page.request.post(
    `/api/organizations/${org.id}/websites/${website.id}/journeys/${journey.id}/run`,
    { headers: { "x-csrf-token": csrf ?? "" } },
  );
  expect(runResponse.ok()).toBeTruthy();
  const execution = (await runResponse.json()).execution;

  // Wait for the worker, then verify that its evidence was persisted before
  // asking the browser to render the detail route.
  await expect
    .poll(
      async () => {
        const response = await page.request.get(`/api/executions/${execution.id}`);
        if (!response.ok()) return "unavailable";
        return (await response.json()).execution.status;
      },
      { timeout: 30_000 },
    )
    .toBe("passed");
  const detailResponse = await page.request.get(`/api/executions/${execution.id}`);
  expect(detailResponse.ok()).toBeTruthy();
  const detail = await detailResponse.json();
  expect(detail.screenshots.length).toBeGreaterThan(0);
  expect(detail.traces.length).toBeGreaterThan(0);
  await page.goto(`/app/executions/${execution.id}`);
  await expect(page.getByText("passed", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Failure evidence", { exact: true })).toBeVisible();

  // A shared report is a real public UI route backed by the sanitized API.
  const shareResponse = await page.request.post(`/api/executions/${execution.id}/share`, {
    headers: { "x-csrf-token": csrf ?? "" },
    data: { expiresInDays: 1 },
  });
  expect(shareResponse.ok()).toBeTruthy();
  const shared = await shareResponse.json();
  await page.goto(shared.url);
  await expect(page.getByText("Shared report", { exact: true })).toBeVisible();
  await expect(page.getByText("Check results", { exact: true })).toBeVisible();

  // Configure a real persisted schedule and inspect its row.
  await page.goto("/app/schedules");
  await page.getByLabel("Name", { exact: true }).fill("E2E schedule");
  await page.getByLabel("Cron expression").fill("*/15 * * * *");
  await page.getByRole("button", { name: "Create schedule" }).click();
  await expect(page.getByText("E2E schedule", { exact: true })).toBeVisible();

  // A link scan uses the controlled broken-link fixture and persists failure.
  await page.goto(`/app/websites/${website.id}`);
  await page.getByRole("button", { name: "Link scan" }).click();
  await page.goto("/app/executions");
  await expect(page.getByText("failed", { exact: true }).first()).toBeVisible({ timeout: 30_000 });

  // Logout is a real session operation, not a redirected fake screen.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a-secure-e2e-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Good to see you/ })).toBeVisible();
});
