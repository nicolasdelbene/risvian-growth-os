import { describe, expect, it } from "vitest";
import { formatCurrency, formatDay, formatPercent, formatRatio } from "./format.ts";

describe("formato", () => {
  it("moneda en pesos argentinos sin decimales", () => {
    expect(formatCurrency(8142500, "ARS")).toBe("$ 8.142.500");
    expect(formatCurrency(0, "ARS")).toBe("$ 0");
  });
  it("porcentajes con signo y coma decimal", () => {
    expect(formatPercent(12.4)).toBe("+12,4 %");
    expect(formatPercent(-3.6)).toBe("−3,6 %");
    expect(formatPercent(0)).toBe("0 %");
  });
  it("eficiencia como múltiplo", () => {
    expect(formatRatio(3.41)).toBe("3,41x");
    expect(formatRatio(3)).toBe("3,0x");
  });
  it("día corto", () => {
    expect(formatDay("2026-12-08")).toBe("8 dic");
  });
});
