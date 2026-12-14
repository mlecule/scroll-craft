# Performance results: baseline-0.3.0

- Engine: `wordpress/scroll-craft-wp/assets/engine` (js sha256 `ffcc44b85608`, css `47b38ad26a73`), plugin 0.3.0, git 86e5135 on development (working tree has uncommitted engine/plugin changes)
- Engine bytes: JS 70950 raw / 22104 gzip, CSS 15097 raw / 4151 gzip; plugin css+frontend.js 3827 gzip
- Machine: Intel(R) Core(TM) i9-14900KF (32 threads, 48 GB), Windows_NT 10.0.26300 (win32 x64), Microsoft Edge 159.0.4402.55, Node v24.22.1
- Run: 2026-12-14T01:25:05.322Z; 5 runs per case (median reported), idle window 3000 ms, scroll 8 viewport heights at 32 px/frame

## Profile: desktop

_1440x900, DPR 1, no CPU or network throttling_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 36 | 36 | 0.000 | 0 | 0 | 0 | 1 | n/a |
| n1 | 44 | 44 | 0.000 | 3 | 0 | 0 | 100 | 1 |
| n5 | 36 | 56 | 0.000 | 5 | 0 | 0 | 104 | 5 |
| n20 | 44 | 60 | 0.000 | 8 | 0 | 0 | 116 | 20 |
| n50 | 44 | 68 | 0.000 | 15 | 0 | 0 | 141 | 50 |
| large | 48 | 52 | 0.000 | 5 | 0 | 0 | 108 | 4 |
| hero | 40 | 56 | 0.000 | 5 | 0 | 0 | 198 | 1 |
| media | 44 | 44 | 0.000 | 3 | 0 | 0 | 103 | 1 |
| media-rm | 44 | 44 | 0.000 | 3 | 0 | 0 | 103 | 1 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 0.06 | 0.20 | 0.000 | 1.2 | 0 | 16.7 | 17.5 | 18.0 | 0.0 | 0.000 | 0.0 |
| n1 | 0.09 | 0.32 | 0.000 | 1.9 | 0 | 16.7 | 17.4 | 17.8 | 0.0 | 0.000 | 2.1 |
| n5 | 0.14 | 0.54 | 0.001 | 3.2 | 0 | 16.7 | 17.7 | 18.7 | 0.0 | 0.000 | 10.4 |
| n20 | 0.19 | 0.70 | 0.002 | 4.2 | 0 | 16.6 | 17.7 | 18.2 | 0.0 | 0.000 | 41.5 |
| n50 | 0.29 | 0.91 | 0.002 | 5.5 | 0 | 16.7 | 17.5 | 18.2 | 0.0 | 0.000 | 103.8 |
| large | 0.14 | 0.67 | 0.001 | 4.0 | 0 | 16.7 | 17.5 | 17.9 | 0.0 | 0.000 | 8.3 |
| hero | 0.11 | 0.46 | 0.000 | 2.7 | 0 | 16.7 | 17.7 | 18.2 | 0.0 | 0.000 | 2.1 |
| media | 0.12 | 0.50 | 0.001 | 3.0 | 0 | 16.7 | 17.5 | 18.0 | 0.0 | 0.000 | 2.1 |
| media-rm | 0.11 | 0.42 | 0.001 | 2.5 | 0 | 16.7 | 17.8 | 18.4 | 0.0 | 0.000 | 2.1 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| control | 0.0 | 0.0 | 0.11 | 0.0 | 0.0 | 0.03 |
| n1 | 60.1 | 1.3 | 0.75 | 59.9 | 0.8 | 0.50 |
| n5 | 299.9 | 1.2 | 0.83 | 299.3 | 1.1 | 0.70 |
| n20 | 1201.4 | 1.9 | 0.92 | 1198.4 | 1.6 | 0.79 |
| n50 | 2996.9 | 2.7 | 1.01 | 2996.0 | 3.1 | 1.08 |
| large | 239.6 | 1.0 | 0.70 | 240.3 | 1.0 | 0.69 |
| hero | 59.9 | 1.4 | 1.32 | 60.0 | 0.9 | 0.62 |
| media | 59.9 | 1.0 | 0.68 | 60.0 | 1.1 | 0.62 |
| media-rm | 59.9 | 1.2 | 0.79 | 60.0 | 0.9 | 0.62 |

### Listeners

| case | sections | instances at load | after scroll | window scroll | window resize | pointermove | scroll/instance | window+document total | CDP JSEventListeners | IO created |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 0 | n/a | n/a | 0 | 0 | 0 | 0.00 | 0 | 0 | 0 |
| n1 | 1 | 1 | 1 | 2 | 2 | 0 | 2.00 | 13 | 22 | 1 |
| n5 | 5 | 5 | 5 | 10 | 6 | 0 | 2.00 | 45 | 54 | 5 |
| n20 | 20 | 20 | 20 | 40 | 21 | 0 | 2.00 | 165 | 174 | 20 |
| n50 | 50 | 50 | 50 | 100 | 51 | 0 | 2.00 | 405 | 414 | 50 |
| large | 4 | 4 | 4 | 8 | 5 | 0 | 2.00 | 37 | 46 | 4 |
| hero | 1 | 1 | 1 | 2 | 2 | 0 | 2.00 | 13 | 24 | 1 |
| media | 1 | 1 | 1 | 2 | 2 | 0 | 2.00 | 13 | 22 | 1 |
| media-rm | 1 | 1 | 1 | 2 | 2 | 0 | 2.00 | 13 | 22 | 1 |

### Leak

| case | heap KB/cycle | heap KB total | listeners delta | window listeners delta | nodes delta | instances delta |
|---|---:|---:|---:|---:|---:|---:|
| n5 | 2.6 | 53 | 0 | 0 | 0 | 0 |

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

- scaling.n50MinusN1ScriptMsPerFrame: 0.196
- scaling.n20MinusN1ScriptMsPerFrame: 0.0986
- scaling.n1MinusControlScriptMsPerFrame: 0.0334
- scaling.n50MinusN1IdleRafPerSec: 2936.8636

### Run-to-run noise ((max - min) / median over the runs, %)

| case | load.lcpMs | scroll.scriptMsPerFrame | scroll.busyPct | scroll.frameP95Ms | idle.busyPct | idle.rafPerSec |
|---|---:|---:|---:|---:|---:|---:|
| control | 78 | 27 | 30 | 3 | 50 | 0 |
| n1 | 36 | 27 | 27 | 2 | 61 | 1 |
| n5 | 21 | 15 | 12 | 14 | 31 | 0 |
| n20 | 13 | 16 | 17 | 3 | 25 | 0 |
| n50 | 24 | 20 | 18 | 6 | 34 | 0 |
| large | 39 | 22 | 18 | 1 | 22 | 1 |
| hero | 43 | 14 | 17 | 2 | 71 | 1 |
| media | 155 | 17 | 13 | 1 | 6 | 1 |
| media-rm | 9 | 35 | 39 | 2 | 27 | 0 |

## Profile: mobile

_390x844 mobile emulation with touch, CPU 4x slowdown (CDP Emulation.setCPUThrottlingRate), 150 ms RTT, 1.6 Mbps down / 750 kbps up (Lighthouse 'slow 4G')_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 240 | 240 | 0.000 | 0 | 0 | 0 | 1 | n/a |
| n1 | 668 | 668 | 0.000 | 15 | 0 | 0 | 100 | 1 |
| n5 | 668 | 668 | 0.000 | 20 | 0 | 0 | 104 | 5 |
| n20 | 672 | 672 | 0.000 | 36 | 1 | 14 | 116 | 20 |
| n50 | 592 | 592 | 0.000 | 83 | 1 | 112 | 141 | 50 |
| large | 676 | 932 | 0.000 | 26 | 0 | 0 | 108 | 4 |
| hero | 680 | 680 | 0.000 | 20 | 0 | 0 | 103 | 1 |
| media | 692 | 692 | 0.000 | 15 | 0 | 0 | 103 | 1 |
| media-rm | 692 | 692 | 0.000 | 15 | 0 | 0 | 103 | 1 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 0.17 | 0.57 | 0.000 | 3.4 | 0 | 16.7 | 17.7 | 18.3 | 0.0 | 0.000 | 0.0 |
| n1 | 0.37 | 1.20 | 0.000 | 7.2 | 0 | 16.6 | 17.8 | 18.4 | 0.0 | 0.000 | 2.1 |
| n5 | 0.49 | 1.89 | 0.007 | 11.3 | 0 | 16.7 | 17.8 | 18.2 | 0.0 | 0.000 | 10.4 |
| n20 | 0.71 | 2.45 | 0.006 | 14.6 | 0 | 16.7 | 17.7 | 18.3 | 0.0 | 0.000 | 41.6 |
| n50 | 1.25 | 3.72 | 0.007 | 22.3 | 0 | 16.7 | 17.2 | 17.6 | 0.0 | 0.000 | 104.0 |
| large | 0.93 | 4.15 | 0.004 | 24.9 | 0 | 16.7 | 17.6 | 18.1 | 0.0 | 0.000 | 8.3 |
| hero | 0.58 | 2.05 | 0.000 | 12.3 | 0 | 16.7 | 17.4 | 17.7 | 0.0 | 0.000 | 2.1 |
| media | 0.53 | 1.99 | 0.006 | 11.9 | 0 | 16.7 | 17.3 | 17.8 | 0.0 | 0.000 | 2.1 |
| media-rm | 0.43 | 1.45 | 0.004 | 8.6 | 0 | 16.7 | 17.4 | 17.7 | 0.0 | 0.000 | 2.1 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| control | 0.0 | 0.0 | 0.21 | 0.0 | 0.0 | 0.07 |
| n1 | 60.1 | 2.3 | 2.19 | 60.0 | 2.0 | 2.13 |
| n5 | 300.1 | 3.6 | 2.56 | 299.8 | 2.3 | 2.48 |
| n20 | 1201.0 | 4.8 | 2.95 | 1197.3 | 4.4 | 2.91 |
| n50 | 2997.7 | 8.3 | 3.83 | 2999.0 | 8.5 | 3.76 |
| large | 239.4 | 2.9 | 2.56 | 239.7 | 2.9 | 2.89 |
| hero | 59.9 | 4.2 | 4.11 | 60.1 | 2.2 | 2.17 |
| media | 59.9 | 2.8 | 2.56 | 60.1 | 3.3 | 2.59 |
| media-rm | 59.9 | 3.1 | 2.54 | 60.0 | 2.6 | 2.62 |

### Listeners

| case | sections | instances at load | after scroll | window scroll | window resize | pointermove | scroll/instance | window+document total | CDP JSEventListeners | IO created |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 0 | n/a | n/a | 0 | 0 | 0 | 0.00 | 0 | 0 | 0 |
| n1 | 1 | 1 | 1 | 2 | 2 | 0 | 2.00 | 13 | 22 | 1 |
| n5 | 5 | 5 | 5 | 10 | 6 | 0 | 2.00 | 45 | 54 | 5 |
| n20 | 20 | 20 | 20 | 40 | 21 | 0 | 2.00 | 165 | 174 | 20 |
| n50 | 50 | 50 | 50 | 100 | 51 | 0 | 2.00 | 405 | 414 | 50 |
| large | 4 | 4 | 4 | 8 | 5 | 0 | 2.00 | 37 | 46 | 4 |
| hero | 1 | 1 | 1 | 2 | 2 | 0 | 2.00 | 13 | 22 | 1 |
| media | 1 | 1 | 1 | 2 | 2 | 0 | 2.00 | 13 | 22 | 1 |
| media-rm | 1 | 1 | 1 | 2 | 2 | 0 | 2.00 | 13 | 22 | 1 |

### Leak

| case | heap KB/cycle | heap KB total | listeners delta | window listeners delta | nodes delta | instances delta |
|---|---:|---:|---:|---:|---:|---:|
| n5 | 2.6 | 52 | 0 | 0 | 0 | 0 |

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

- scaling.n50MinusN1ScriptMsPerFrame: 0.8762
- scaling.n20MinusN1ScriptMsPerFrame: 0.3437
- scaling.n1MinusControlScriptMsPerFrame: 0.2014
- scaling.n50MinusN1IdleRafPerSec: 2937.6778

### Run-to-run noise ((max - min) / median over the runs, %)

| case | load.lcpMs | scroll.scriptMsPerFrame | scroll.busyPct | scroll.frameP95Ms | idle.busyPct | idle.rafPerSec |
|---|---:|---:|---:|---:|---:|---:|
| control | 8 | 29 | 21 | 2 | 15 | 0 |
| n1 | 3 | 12 | 13 | 1 | 12 | 1 |
| n5 | 5 | 56 | 50 | 2 | 40 | 0 |
| n20 | 6 | 24 | 13 | 7 | 16 | 1 |
| n50 | 12 | 51 | 45 | 5 | 49 | 1 |
| large | 7 | 56 | 44 | 5 | 89 | 1 |
| hero | 5 | 138 | 183 | 11 | 73 | 1 |
| media | 4 | 25 | 24 | 4 | 22 | 1 |
| media-rm | 3 | 34 | 32 | 3 | 18 | 0 |

