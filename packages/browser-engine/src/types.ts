import type { JourneyDefinition, JourneyStep } from "@flowcheck/shared";

export interface StepResult {
  index: number;
  action: JourneyStep["action"];
  status: "passed" | "failed";
  message: string;
  durationMs: number;
  screenshotPath?: string;
}

export interface JourneyRunResult {
  status: "passed" | "failed" | "error";
  stepResults: StepResult[];
  logs: string[];
  screenshots: { path: string; stepName: string }[];
  tracePath: string | null;
  errorMessage: string | null;
  durationMs: number;
}

export interface RunJourneyOptions {
  definition: JourneyDefinition;
  /** Base URL used to resolve relative `goto` steps. */
  baseUrl: string;
  artifactDir: string;
  executionId: string;
  timeoutMs?: number;
  allowPrivate?: boolean;
  chromiumExecutablePath?: string;
  /** When true, form submissions are permitted (test environments only). */
  allowFormSubmission?: boolean;
}
