import { describe, expect, it } from "vitest";
import {
  isLocalAuthEnabled,
  isLocalClientAuthEnabled,
} from "@shared/authMode";

describe("local development authentication", () => {
  it("requires development environment and explicit opt-in on the server", () => {
    expect(isLocalAuthEnabled("development", "true")).toBe(true);
    expect(isLocalAuthEnabled("production", "true")).toBe(false);
    expect(isLocalAuthEnabled("development", "false")).toBe(false);
    expect(isLocalAuthEnabled(undefined, "true")).toBe(false);
  });

  it("allows the client bypass only in a Vite development build", () => {
    expect(isLocalClientAuthEnabled(true, "true")).toBe(true);
    expect(isLocalClientAuthEnabled(false, "true")).toBe(false);
    expect(isLocalClientAuthEnabled(true, "false")).toBe(false);
    expect(isLocalClientAuthEnabled(false, "false")).toBe(false);
  });
});
