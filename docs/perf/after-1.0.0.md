# Performance results: after-1.0.0

- Engine: `wordpress/scroll-craft-wp/assets/engine` (js sha256 `362f8297cdf1`, css `47b38ad26a73`), plugin 0.4.0, git 341c260 on development
- Engine bytes: JS 92655 raw / 28616 gzip, CSS 15097 raw / 4151 gzip; plugin css+frontend.js 7133 gzip
- Machine: Intel(R) Core(TM) i9-14900KF (32 threads, 48 GB), Windows_NT 10.0.26300 (win32 x64), Microsoft Edge 159.0.4402.55, Node v24.22.1
- Run: 2026-12-14T02:52:04.683Z; 5 runs per case (median reported), idle window 3000 ms, scroll 8 viewport heights at 32 px/frame

## Profile: desktop

_1440x900, DPR 1, no CPU or network throttling_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 36 | 36 | 0.000 | 0 | 0 | 0 | 1 | n/a |
| n1 | 40 | 72 | 0.000 | 4 | 0 | 0 | 134 | 1 |
| n5 | 40 | 76 | 0.000 | 3 | 0 | 0 | 137 | 1 |
| n20 | 44 | 76 | 0.000 | 4 | 0 | 0 | 150 | 1 |
| n50 | 44 | 80 | 0.000 | 4 | 0 | 0 | 175 | 1 |
| large | 40 | 72 | 0.000 | 4 | 0 | 0 | 141 | 1 |
| hero | 44 | 80 | 0.000 | 5 | 0 | 0 | 232 | 1 |
| media | 44 | 44 | 0.000 | 1 | 0 | 0 | 137 | 0 |
| media-rm | 36 | 36 | 0.000 | 1 | 0 | 0 | 137 | 0 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 0.06 | 0.22 | 0.000 | 1.3 | 0 | 16.7 | 17.5 | 18.2 | 0.0 | 0.000 | 0.0 |
| n1 | 0.11 | 0.46 | 0.000 | 2.8 | 0 | 16.7 | 17.6 | 18.2 | 0.0 | 0.000 | 0.8 |
| n5 | 0.15 | 0.69 | 0.007 | 3.9 | 0 | 17.6 | 18.1 | 18.4 | 0.0 | 0.000 | 1.0 |
| n20 | 0.17 | 0.79 | 0.009 | 4.5 | 0 | 17.7 | 18.2 | 18.7 | 0.0 | 0.000 | 1.0 |
| n50 | 0.18 | 0.89 | 0.011 | 5.1 | 0 | 17.7 | 18.2 | 18.5 | 0.0 | 0.000 | 1.0 |
| large | 0.17 | 1.11 | 0.004 | 6.2 | 0 | 17.7 | 18.2 | 18.7 | 0.4 | 0.000 | 1.0 |
| hero | 0.09 | 0.39 | 0.000 | 2.2 | 0 | 17.7 | 18.1 | 18.6 | 0.9 | 0.000 | 0.8 |
| media | 0.13 | 0.52 | 0.003 | 2.9 | 0 | 17.7 | 18.1 | 18.4 | 0.0 | 0.000 | 0.9 |
| media-rm | 0.15 | 0.61 | 0.002 | 3.5 | 0 | 17.7 | 18.2 | 18.5 | 0.0 | 0.000 | 0.9 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| control | 0.0 | 0.0 | 0.15 | 0.0 | 0.0 | 0.03 |
| n1 | 0.0 | 0.0 | 0.13 | 0.0 | 0.0 | 0.05 |
| n5 | 0.0 | 0.0 | 0.14 | 0.0 | 0.0 | 0.04 |
| n20 | 0.0 | 0.0 | 0.17 | 0.0 | 0.0 | 0.04 |
| n50 | 0.0 | 0.0 | 0.17 | 0.0 | 0.0 | 0.05 |
| large | 0.0 | 0.0 | 0.20 | 0.0 | 0.0 | 0.04 |
| hero | 0.0 | 0.0 | 0.74 | 0.0 | 0.0 | 0.05 |
| media | 0.0 | 0.0 | 0.22 | 0.0 | 0.0 | 0.06 |
| media-rm | 0.0 | 0.0 | 0.23 | 0.0 | 0.0 | 0.05 |

### Listeners

| case | sections | instances at load | after scroll | window scroll | window resize | pointermove | scroll/instance | window+document total | CDP JSEventListeners | IO created |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 0 | n/a | n/a | 0 | 0 | 0 | 0.00 | 0 | 0 | 0 |
| n1 | 1 | 1 | 1 | 1 | 1 | 0 | 1.00 | 8 | 18 | 3 |
| n5 | 5 | 1 | 4 | 1 | 1 | 0 | 0.20 | 8 | 18 | 3 |
| n20 | 20 | 1 | 4 | 1 | 1 | 0 | 0.05 | 8 | 18 | 3 |
| n50 | 50 | 1 | 4 | 1 | 1 | 0 | 0.02 | 8 | 18 | 3 |
| large | 4 | 1 | 2 | 1 | 1 | 0 | 0.25 | 8 | 18 | 3 |
| hero | 1 | 1 | 1 | 1 | 1 | 0 | 1.00 | 12 | 24 | 3 |
| media | 1 | 0 | 1 | 0 | 0 | 0 | 0.00 | 1 | 2 | 1 |
| media-rm | 1 | 0 | 1 | 0 | 0 | 0 | 0.00 | 1 | 2 | 1 |

### Leak

| case | heap KB/cycle | heap KB total | listeners delta | window listeners delta | nodes delta | instances delta |
|---|---:|---:|---:|---:|---:|---:|
| n5 | 2.0 | 40 | 0 | 0 | 0 | 0 |

### Media

| case | video at load | poster at load | video after scroll | video requests | poster before video | first request, vh below fold | video KB |
|---|---:|---:|---:|---:|---:|---:|---:|
| control | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n1 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n5 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n20 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n50 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| large | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| hero | 1 | 1 | 1 | 1 | 1 | n/a | 95 |
| media | 0 | 1 | 1 | 1 | 1 | 1.98 | 95 |
| media-rm | 0 | 1 | 0 | 0 | n/a | n/a | 0 |

### Scaling (derived)

- scaling.n50MinusN1ScriptMsPerFrame: 0.0673
- scaling.n20MinusN1ScriptMsPerFrame: 0.0577
- scaling.n1MinusControlScriptMsPerFrame: 0.0496
- scaling.n50MinusN1IdleRafPerSec: 0

### Run-to-run noise ((max - min) / median over the runs, %)

| case | load.lcpMs | scroll.scriptMsPerFrame | scroll.busyPct | scroll.frameP95Ms | idle.busyPct | idle.rafPerSec |
|---|---:|---:|---:|---:|---:|---:|
| control | 122 | 22 | 20 | 9 | 108 | 0 |
| n1 | 28 | 25 | 35 | 5 | 76 | 0 |
| n5 | 16 | 11 | 25 | 1 | 78 | 0 |
| n20 | 26 | 12 | 12 | 1 | 74 | 0 |
| n50 | 15 | 13 | 17 | 1 | 41 | 0 |
| large | 17 | 30 | 30 | 0 | 50 | 0 |
| hero | 130 | 11 | 8 | 1 | 108 | 0 |
| media | 18 | 19 | 5 | 1 | 39 | 0 |
| media-rm | 56 | 21 | 23 | 1 | 19 | 0 |

## Profile: mobile

_390x844 mobile emulation with touch, CPU 4x slowdown (CDP Emulation.setCPUThrottlingRate), 150 ms RTT, 1.6 Mbps down / 750 kbps up (Lighthouse 'slow 4G')_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 236 | 236 | 0.000 | 1 | 0 | 0 | 1 | n/a |
| n1 | 732 | 732 | 0.000 | 16 | 0 | 0 | 134 | 1 |
| n5 | 724 | 724 | 0.000 | 17 | 0 | 0 | 137 | 1 |
| n20 | 716 | 716 | 0.000 | 16 | 0 | 0 | 150 | 1 |
| n50 | 644 | 644 | 0.000 | 18 | 0 | 0 | 175 | 1 |
| large | 720 | 1088 | 0.000 | 17 | 0 | 0 | 141 | 1 |
| hero | 736 | 736 | 0.000 | 21 | 0 | 0 | 137 | 1 |
| media | 748 | 748 | 0.000 | 4 | 0 | 0 | 137 | 0 |
| media-rm | 748 | 748 | 0.000 | 4 | 0 | 0 | 137 | 0 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 0.13 | 0.49 | 0.000 | 2.8 | 0 | 17.9 | 18.1 | 18.2 | 0.0 | 0.000 | 0.0 |
| n1 | 0.25 | 0.87 | 0.000 | 4.9 | 0 | 17.9 | 18.1 | 18.6 | 0.0 | 0.000 | 0.8 |
| n5 | 0.38 | 1.53 | 0.020 | 8.5 | 0 | 17.9 | 18.1 | 18.5 | 0.0 | 0.000 | 1.0 |
| n20 | 0.35 | 1.60 | 0.021 | 9.0 | 0 | 17.9 | 18.1 | 18.4 | 0.5 | 0.000 | 1.0 |
| n50 | 0.37 | 1.73 | 0.025 | 9.7 | 0 | 17.9 | 18.1 | 18.4 | 0.0 | 0.000 | 1.0 |
| large | 0.36 | 2.00 | 0.007 | 11.2 | 0 | 17.9 | 18.1 | 18.4 | 0.5 | 0.000 | 1.0 |
| hero | 0.28 | 1.21 | 0.000 | 6.8 | 0 | 17.9 | 18.1 | 18.2 | 0.0 | 0.000 | 0.8 |
| media | 0.42 | 1.77 | 0.010 | 9.7 | 0 | 17.9 | 18.1 | 18.7 | 1.9 | 0.000 | 0.9 |
| media-rm | 0.35 | 1.29 | 0.009 | 7.3 | 0 | 17.9 | 18.1 | 18.3 | 0.0 | 0.000 | 0.9 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| control | 0.0 | 0.0 | 0.24 | 0.0 | 0.0 | 0.10 |
| n1 | 0.0 | 0.0 | 0.20 | 0.0 | 0.0 | 0.07 |
| n5 | 0.0 | 0.0 | 0.20 | 0.0 | 0.0 | 0.11 |
| n20 | 0.0 | 0.0 | 0.19 | 0.0 | 0.0 | 0.08 |
| n50 | 0.0 | 0.0 | 0.20 | 0.0 | 0.0 | 0.13 |
| large | 0.0 | 0.0 | 0.19 | 0.0 | 0.0 | 0.08 |
| hero | 0.7 | 0.6 | 1.44 | 0.0 | 0.0 | 0.09 |
| media | 0.0 | 0.0 | 0.18 | 0.0 | 0.0 | 0.11 |
| media-rm | 0.0 | 0.0 | 0.16 | 0.0 | 0.0 | 0.10 |

### Listeners

| case | sections | instances at load | after scroll | window scroll | window resize | pointermove | scroll/instance | window+document total | CDP JSEventListeners | IO created |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 0 | n/a | n/a | 0 | 0 | 0 | 0.00 | 0 | 0 | 0 |
| n1 | 1 | 1 | 1 | 1 | 1 | 0 | 1.00 | 8 | 18 | 3 |
| n5 | 5 | 1 | 4 | 1 | 1 | 0 | 0.20 | 8 | 18 | 3 |
| n20 | 20 | 1 | 4 | 1 | 1 | 0 | 0.05 | 8 | 18 | 3 |
| n50 | 50 | 1 | 4 | 1 | 1 | 0 | 0.02 | 8 | 18 | 3 |
| large | 4 | 1 | 2 | 1 | 1 | 0 | 0.25 | 8 | 18 | 3 |
| hero | 1 | 1 | 1 | 1 | 1 | 0 | 1.00 | 12 | 22 | 3 |
| media | 1 | 0 | 1 | 0 | 0 | 0 | 0.00 | 1 | 2 | 1 |
| media-rm | 1 | 0 | 1 | 0 | 0 | 0 | 0.00 | 1 | 2 | 1 |

### Leak

| case | heap KB/cycle | heap KB total | listeners delta | window listeners delta | nodes delta | instances delta |
|---|---:|---:|---:|---:|---:|---:|
| n5 | 2.0 | 40 | 0 | 0 | 0 | 0 |

### Media

| case | video at load | poster at load | video after scroll | video requests | poster before video | first request, vh below fold | video KB |
|---|---:|---:|---:|---:|---:|---:|---:|
| control | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n1 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n5 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n20 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n50 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| large | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| hero | 1 | 1 | 1 | 1 | 1 | n/a | 95 |
| media | 0 | 1 | 1 | 1 | 1 | 1.96 | 95 |
| media-rm | 0 | 1 | 0 | 0 | n/a | n/a | 0 |

### Scaling (derived)

- scaling.n50MinusN1ScriptMsPerFrame: 0.1217
- scaling.n20MinusN1ScriptMsPerFrame: 0.1007
- scaling.n1MinusControlScriptMsPerFrame: 0.1175
- scaling.n50MinusN1IdleRafPerSec: 0

### Run-to-run noise ((max - min) / median over the runs, %)

| case | load.lcpMs | scroll.scriptMsPerFrame | scroll.busyPct | scroll.frameP95Ms | idle.busyPct | idle.rafPerSec |
|---|---:|---:|---:|---:|---:|---:|
| control | 0 | 37 | 16 | 0 | 46 | 0 |
| n1 | 3 | 24 | 23 | 0 | 72 | 0 |
| n5 | 3 | 16 | 11 | 0 | 56 | 0 |
| n20 | 2 | 25 | 20 | 0 | 65 | 0 |
| n50 | 4 | 20 | 23 | 0 | 53 | 0 |
| large | 2 | 27 | 27 | 0 | 56 | 0 |
| hero | 6 | 20 | 6 | 0 | 14 | 0 |
| media | 4 | 12 | 7 | 1 | 104 | 0 |
| media-rm | 2 | 14 | 8 | 0 | 42 | 0 |

