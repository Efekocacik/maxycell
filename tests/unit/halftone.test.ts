import { describe, expect, it } from "vitest";
import { hwfFitSize, hwfHex, hwfRadius, hwfStep, hwfWarmth } from "@/components/ui/halftone-wordmark";

describe("halftone helpers", () => {
  it("parses hex colours and rejects anything else", () => {
    expect(hwfHex("#071231")).toEqual([7, 18, 49]);
    expect(hwfHex("#fff")).toEqual([255, 255, 255]);
    expect(hwfHex("e6eeff")).toEqual([230, 238, 255]);
    expect(hwfHex("rgb(1,2,3)")).toBeNull();
    expect(hwfHex("")).toBeNull();
  });

  it("sizes dots by area and clamps coverage", () => {
    expect(hwfRadius(0, 6)).toBe(0);
    expect(hwfRadius(1, 6)).toBeCloseTo(6 * 0.56);
    expect(hwfRadius(4, 6)).toBe(hwfRadius(1, 6));
    expect(hwfRadius(-1, 6)).toBe(0);
    // area-true: a quarter of the coverage is half the radius
    expect(hwfRadius(0.25, 8)).toBeCloseTo(hwfRadius(1, 8) / 2);
  });

  it("pushes a dot away from the pointer and lets it settle home", () => {
    let [x, y, vx, vy] = [100, 100, 0, 0];
    [x, y, vx, vy] = hwfStep(x, y, vx, vy, 100, 100, 90, 100, 60); // pointer 10px to the left
    expect(x).toBeGreaterThan(100); // moved right, away from it
    for (let i = 0; i < 400; i++) [x, y, vx, vy] = hwfStep(x, y, vx, vy, 100, 100, -1e5, -1e5, 60);
    expect(Math.abs(x - 100)).toBeLessThan(0.01);
    expect(Math.abs(y - 100)).toBeLessThan(0.01);
    expect(Math.abs(vx) + Math.abs(vy)).toBeLessThan(0.01);
  });

  it("ignores a pointer outside the radius", () => {
    const [x, y] = hwfStep(50, 50, 0, 0, 50, 50, 500, 500, 80);
    expect(x).toBe(50);
    expect(y).toBe(50);
  });

  it("warms a dot with its distance from home", () => {
    expect(hwfWarmth(10, 10, 10, 10, 28)).toBe(0);
    expect(hwfWarmth(24, 10, 10, 10, 28)).toBeCloseTo(0.5);
    expect(hwfWarmth(100, 10, 10, 10, 28)).toBe(1);
    expect(hwfWarmth(5, 5, 0, 0, 0)).toBe(0);
  });

  it("fits a word to the width", () => {
    expect(hwfFitSize(400, 1280)).toBeCloseTo(320);
    expect(hwfFitSize(0, 1280)).toBe(0);
  });
});
