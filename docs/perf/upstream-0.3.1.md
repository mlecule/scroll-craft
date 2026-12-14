# Performance results: upstream-0.3.1

- Engine: `tests/fixtures/engine-0.3.1` (js sha256 `4a419b3ede51`, css `e19eb3aa73b0`), plugin 0.3.0, git 86e5135 on development (working tree has uncommitted engine/plugin changes)
- Engine bytes: JS 62176 raw / 19287 gzip, CSS 19769 raw / 6645 gzip; plugin css+frontend.js 3827 gzip
- Machine: Intel(R) Core(TM) i9-14900KF (32 threads, 48 GB), Windows_NT 10.0.26300 (win32 x64), Microsoft Edge 159.0.4402.55, Node v24.22.1
- Run: 2026-12-14T01:48:52.915Z; 5 runs per case (median reported), idle window 3000 ms, scroll 8 viewport heights at 32 px/frame

## Profile: desktop

_1440x900, DPR 1, no CPU or network throttling_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 36 | 36 | 0.000 | 0 | 0 | 0 | 1 | n/a |
| n1 | 40 | 40 | 0.000 | 3 | 0 | 0 | 96 | 1 |
| n5 | 44 | 44 | 0.000 | 4 | 0 | 0 | 100 | 5 |
| n20 | 48 | 48 | 0.000 | 8 | 0 | 0 | 112 | 20 |
| n50 | 48 | 48 | 0.000 | 10 | 0 | 0 | 137 | 50 |
| large | 48 | 48 | 0.000 | 4 | 0 | 0 | 104 | 4 |
| hero | 48 | 48 | 0.000 | 4 | 0 | 0 | 194 | 1 |
| media | 48 | 48 | 0.000 | 3 | 0 | 0 | 99 | 1 |
| media-rm | 44 | 44 | 0.000 | 3 | 0 | 0 | 99 | 1 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 0.06 | 0.20 | 0.000 | 1.2 | 0 | 16.7 | 17.4 | 17.9 | 0.0 | 0.000 | 0.0 |
| n1 | 0.09 | 0.32 | 0.000 | 1.9 | 0 | 16.7 | 17.7 | 18.2 | 0.0 | 0.000 | 2.1 |
| n5 | 0.14 | 0.53 | 0.002 | 3.2 | 0 | 16.7 | 17.9 | 18.4 | 0.0 | 0.000 | 10.4 |
| n20 | 0.19 | 0.60 | 0.002 | 3.6 | 0 | 16.7 | 17.8 | 18.4 | 0.0 | 0.000 | 41.5 |
| n50 | 0.29 | 0.79 | 0.002 | 4.7 | 0 | 16.7 | 17.7 | 18.2 | 0.0 | 0.000 | 103.8 |
| large | 0.15 | 0.71 | 0.001 | 4.2 | 0 | 16.7 | 17.8 | 18.3 | 0.0 | 0.000 | 8.3 |
| hero | 0.11 | 0.40 | 0.000 | 2.4 | 0 | 16.6 | 17.6 | 18.0 | 0.0 | 0.000 | 2.1 |
| media | 0.14 | 0.56 | 0.002 | 3.3 | 0 | 16.7 | 17.9 | 18.4 | 0.0 | 0.000 | 2.1 |
| media-rm | 0.10 | 0.35 | 0.001 | 2.1 | 0 | 16.7 | 17.8 | 18.1 | 0.0 | 0.000 | 2.1 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| control | 0.0 | 0.0 | 0.12 | 0.0 | 0.0 | 0.02 |
| n1 | 60.2 | 1.0 | 0.66 | 59.9 | 0.8 | 0.54 |
| n5 | 299.3 | 1.3 | 0.85 | 300.4 | 1.2 | 0.72 |
| n20 | 1201.1 | 1.9 | 0.91 | 1198.8 | 1.6 | 0.84 |
| n50 | 2995.2 | 2.4 | 1.05 | 3002.9 | 2.7 | 0.99 |
| large | 240.1 | 1.3 | 0.82 | 240.1 | 1.1 | 0.71 |
| hero | 59.8 | 1.2 | 1.14 | 59.9 | 0.9 | 0.61 |
| media | 59.9 | 1.2 | 0.87 | 60.0 | 1.3 | 0.78 |
| media-rm | 60.0 | 1.1 | 0.70 | 60.0 | 0.8 | 0.57 |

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
| n5 | 2.3 | 47 | 0 | 0 | 0 | 0 |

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

- scaling.n50MinusN1ScriptMsPerFrame: 0.1979
- scaling.n20MinusN1ScriptMsPerFrame: 0.0999
- scaling.n1MinusControlScriptMsPerFrame: 0.0329
- scaling.n50MinusN1IdleRafPerSec: 2935.0863

### Run-to-run noise ((max - min) / median over the runs, %)

| case | load.lcpMs | scroll.scriptMsPerFrame | scroll.busyPct | scroll.frameP95Ms | idle.busyPct | idle.rafPerSec |
|---|---:|---:|---:|---:|---:|---:|
| control | 289 | 21 | 23 | 5 | 79 | 0 |
| n1 | 40 | 12 | 18 | 1 | 37 | 1 |
| n5 | 18 | 19 | 22 | 1 | 36 | 1 |
| n20 | 75 | 12 | 12 | 5 | 16 | 1 |
| n50 | 42 | 15 | 11 | 5 | 13 | 1 |
| large | 50 | 18 | 16 | 2 | 10 | 0 |
| hero | 67 | 40 | 37 | 3 | 64 | 0 |
| media | 58 | 21 | 13 | 6 | 34 | 1 |
| media-rm | 18 | 7 | 14 | 1 | 21 | 0 |

## Profile: mobile

_390x844 mobile emulation with touch, CPU 4x slowdown (CDP Emulation.setCPUThrottlingRate), 150 ms RTT, 1.6 Mbps down / 750 kbps up (Lighthouse 'slow 4G')_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 236 | 236 | 0.000 | 1 | 0 | 0 | 1 | n/a |
| n1 | 720 | 720 | 0.000 | 14 | 0 | 0 | 96 | 1 |
| n5 | 720 | 720 | 0.000 | 25 | 0 | 0 | 100 | 5 |
| n20 | 708 | 708 | 0.000 | 35 | 0 | 0 | 112 | 20 |
| n50 | 604 | 604 | 0.000 | 53 | 1 | 28 | 137 | 50 |
| large | 716 | 716 | 0.000 | 18 | 0 | 0 | 104 | 4 |
| hero | 716 | 716 | 0.000 | 17 | 0 | 0 | 99 | 1 |
| media | 740 | 740 | 0.000 | 13 | 0 | 0 | 99 | 1 |
| media-rm | 716 | 716 | 0.000 | 13 | 0 | 0 | 99 | 1 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 0.20 | 0.63 | 0.000 | 3.8 | 0 | 16.6 | 17.8 | 18.3 | 0.0 | 0.000 | 0.0 |
| n1 | 0.52 | 1.49 | 0.000 | 8.9 | 0 | 16.7 | 17.6 | 18.1 | 0.0 | 0.000 | 2.1 |
| n5 | 0.52 | 1.82 | 0.006 | 10.9 | 0 | 16.7 | 17.6 | 18.1 | 0.0 | 0.000 | 10.4 |
| n20 | 0.64 | 2.01 | 0.007 | 12.0 | 0 | 16.7 | 17.7 | 18.1 | 0.0 | 0.000 | 41.6 |
| n50 | 0.99 | 2.67 | 0.009 | 15.9 | 0 | 16.7 | 16.8 | 17.5 | 0.0 | 0.000 | 104.0 |
| large | 0.54 | 2.47 | 0.003 | 14.8 | 0 | 16.7 | 17.2 | 17.4 | 0.0 | 0.000 | 8.3 |
| hero | 0.48 | 1.66 | 0.000 | 9.9 | 0 | 16.7 | 17.5 | 18.0 | 0.0 | 0.000 | 2.1 |
| media | 0.56 | 2.02 | 0.006 | 12.1 | 0 | 16.7 | 16.8 | 17.4 | 0.0 | 0.000 | 2.1 |
| media-rm | 0.32 | 1.10 | 0.004 | 6.6 | 0 | 16.7 | 17.7 | 17.9 | 0.0 | 0.000 | 2.1 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| control | 0.0 | 0.0 | 0.21 | 0.0 | 0.0 | 0.07 |
| n1 | 59.9 | 3.5 | 2.81 | 60.1 | 2.3 | 2.39 |
| n5 | 300.2 | 3.3 | 2.46 | 300.2 | 2.7 | 2.36 |
| n20 | 1200.5 | 4.7 | 2.90 | 1198.9 | 3.8 | 2.50 |
| n50 | 2992.6 | 6.4 | 3.09 | 2996.7 | 7.2 | 3.07 |
| large | 240.4 | 3.0 | 2.07 | 240.1 | 2.2 | 2.17 |
| hero | 60.1 | 4.2 | 3.95 | 60.0 | 3.6 | 2.85 |
| media | 60.0 | 2.2 | 2.12 | 60.0 | 3.5 | 2.51 |
| media-rm | 59.9 | 2.0 | 1.64 | 60.0 | 1.8 | 1.98 |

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

- scaling.n50MinusN1ScriptMsPerFrame: 0.4664
- scaling.n20MinusN1ScriptMsPerFrame: 0.1201
- scaling.n1MinusControlScriptMsPerFrame: 0.3191
- scaling.n50MinusN1IdleRafPerSec: 2932.7096

### Run-to-run noise ((max - min) / median over the runs, %)

| case | load.lcpMs | scroll.scriptMsPerFrame | scroll.busyPct | scroll.frameP95Ms | idle.busyPct | idle.rafPerSec |
|---|---:|---:|---:|---:|---:|---:|
| control | 5 | 36 | 20 | 1 | 32 | 0 |
| n1 | 7 | 46 | 51 | 4 | 50 | 1 |
| n5 | 6 | 117 | 108 | 6 | 91 | 1 |
| n20 | 7 | 32 | 24 | 6 | 14 | 1 |
| n50 | 5 | 36 | 28 | 5 | 25 | 1 |
| large | 4 | 11 | 7 | 1 | 17 | 1 |
| hero | 3 | 38 | 31 | 3 | 27 | 1 |
| media | 2 | 32 | 29 | 4 | 75 | 0 |
| media-rm | 5 | 55 | 44 | 5 | 34 | 1 |

