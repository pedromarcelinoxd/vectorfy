import { describe, expect, it } from "vitest";
import { pageHeaders } from "./security-headers";

describe("page CSP", () => {
  const csp = pageHeaders["Content-Security-Policy"] ?? "";

  it("never allows eval or inline script", () => {
    expect(csp).not.toMatch(/'unsafe-eval'|'unsafe-inline'/);
  });

  it("denies framing, plugins and form posts", () => {
    for (const directive of [
      "frame-ancestors 'none'",
      "object-src 'none'",
      "form-action 'none'",
      "base-uri 'none'",
    ]) {
      expect(csp).toContain(directive);
    }
  });
});
