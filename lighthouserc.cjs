// Lighthouse CI configuration for Scroll Craft. Run through `node tools/perf-lhci.mjs` (it serves the
// generated fixture pages from a temp dir and sets LHCI_PROFILE and CHROME_PATH); see docs/PERFORMANCE.md.
//
//   LHCI_PROFILE=mobile   (default) mid-range mobile: Moto G Power-class emulation, 4x CPU slowdown, 'slow 4G'
//   LHCI_PROFILE=desktop  Lighthouse's desktop preset (1350x940, 40 ms RTT, 10 Mbps, no CPU slowdown)
//
// Thresholds are floors the product must keep, not numbers tuned to a result:
//  - performance: Lighthouse calls >= 0.9 'good'. Mobile gets 0.85 because simulated throttling varies a few
//    points run to run even with the median of 3, and a 0.9 gate on a throttled profile would flake.
//  - accessibility >= 0.95: the roadmap target is zero axe violations; 0.95 leaves room only for audits the
//    fixture cannot control. best-practices and seo >= 0.9.
//  - CLS <= 0.01 (the product promise is 0; 0.01 absorbs Lighthouse's rounding), TBT <= 150 ms desktop / 200 ms
//    mobile, LCP <= 2.5 s desktop / 4 s mobile, FCP <= 1.8 s / 3 s (Google 'good' thresholds).
const mobile = process.env.LHCI_PROFILE !== "desktop";
const num = (max) => ["error", { maxNumericValue: max, aggregationMethod: "median" }];
module.exports = {
  ci: {
    collect: {
      numberOfRuns: Number(process.env.LHCI_RUNS || 3),
      settings: mobile
        ? { formFactor: "mobile", screenEmulation: { mobile: true, width: 390, height: 844, deviceScaleFactor: 2, disabled: false },
            throttlingMethod: "simulate",
            throttling: { rttMs: 150, throughputKbps: 1638.4, requestLatencyMs: 562.5, downloadThroughputKbps: 1474.56, uploadThroughputKbps: 675, cpuSlowdownMultiplier: 4 },
            onlyCategories: ["performance", "accessibility", "best-practices", "seo"] }
        : { preset: "desktop", onlyCategories: ["performance", "accessibility", "best-practices", "seo"] },
    },
    assert: {
      assertions: {
        "categories:performance": ["error", { minScore: mobile ? 0.85 : 0.9, aggregationMethod: "median-run" }],
        "categories:accessibility": ["error", { minScore: 0.95, aggregationMethod: "median-run" }],
        "categories:best-practices": ["error", { minScore: 0.9, aggregationMethod: "median-run" }],
        "categories:seo": ["error", { minScore: 0.9, aggregationMethod: "median-run" }],
        "cumulative-layout-shift": num(0.01),
        "total-blocking-time": num(mobile ? 200 : 150),
        "largest-contentful-paint": num(mobile ? 4000 : 2500),
        "first-contentful-paint": num(mobile ? 3000 : 1800),
      },
    },
    upload: { target: "filesystem", outputDir: process.env.LHCI_OUTPUT_DIR || ".lighthouseci" },
  },
};
