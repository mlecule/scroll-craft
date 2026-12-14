# Performance results: eq-before-1.0.0

- Engine: `../../AppData/Local/Temp/claude/s/522802317957/scratchpad/eng100/wordpress/scroll-craft-wp/assets/engine` (js sha256 `362f8297cdf1`, css `47b38ad26a73`), plugin 0.4.0, git e3d9cc7 on development
- Engine bytes: JS 92655 raw / 28616 gzip, CSS 15097 raw / 4151 gzip; plugin css+frontend.js 7133 gzip
- Machine: Intel(R) Core(TM) i9-14900KF (32 threads, 48 GB), Windows_NT 10.0.26300 (win32 x64), Microsoft Edge 159.0.4402.55, Node v24.22.1
- Run: 2026-12-14T11:58:19.630Z; 7 runs per case (median reported), idle window 3000 ms, scroll 8 viewport heights at 32 px/frame

## Profile: desktop

_1440x900, DPR 1, no CPU or network throttling_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 40 | 76 | 0.000 | 7 | 0 | 0 | 232 | 1 |
| media | 44 | 44 | 0.000 | 1 | 0 | 0 | 137 | 0 |
| large | 56 | 76 | 0.000 | 5 | 0 | 0 | 141 | 1 |
| n5 | 56 | 76 | 0.000 | 5 | 0 | 0 | 137 | 1 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 0.10 | 0.44 | 0.000 | 2.4 | 0 | 17.6 | 18.2 | 18.6 | 0.4 | 0.000 | 0.8 |
| media | 0.16 | 0.60 | 0.004 | 3.4 | 0 | 17.6 | 18.1 | 18.5 | 0.4 | 0.000 | 0.9 |
| large | 0.18 | 1.18 | 0.004 | 6.6 | 0 | 17.6 | 18.2 | 18.5 | 0.0 | 0.000 | 1.0 |
| n5 | 0.18 | 0.82 | 0.009 | 4.6 | 0 | 17.6 | 18.2 | 18.6 | 0.0 | 0.000 | 1.0 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| hero | 0.0 | 0.0 | 0.79 | 0.0 | 0.0 | 0.04 |
| media | 0.0 | 0.0 | 0.21 | 0.0 | 0.0 | 0.06 |
| large | 0.0 | 0.0 | 0.14 | 0.0 | 0.0 | 0.03 |
| n5 | 0.0 | 0.0 | 0.15 | 0.0 | 0.0 | 0.04 |

### Listeners

| case | sections | instances at load | after scroll | window scroll | window resize | pointermove | scroll/instance | window+document total | CDP JSEventListeners | IO created |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 1 | 1 | 1 | 1 | 1 | 0 | 1.00 | 12 | 24 | 3 |
| media | 1 | 0 | 1 | 0 | 0 | 0 | 0.00 | 1 | 2 | 1 |
| large | 4 | 1 | 2 | 1 | 1 | 0 | 0.25 | 8 | 18 | 3 |
| n5 | 5 | 1 | 4 | 1 | 1 | 0 | 0.20 | 8 | 18 | 3 |

### Leak

| case | heap KB/cycle | heap KB total | listeners delta | window listeners delta | nodes delta | instances delta |
|---|---:|---:|---:|---:|---:|---:|
| n5 | 2.0 | 40 | 0 | 0 | 0 | 0 |

### Media

| case | video at load | poster at load | video after scroll | video requests | poster before video | first request, vh below fold | video KB |
|---|---:|---:|---:|---:|---:|---:|---:|
| hero | 1 | 1 | 1 | 1 | 1 | n/a | 95 |
| media | 0 | 1 | 1 | 1 | 1 | 1.98 | 95 |
| large | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n5 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |

### Run-to-run noise ((max - min) / median over the runs, %)

| case | load.lcpMs | scroll.scriptMsPerFrame | scroll.busyPct | scroll.frameP95Ms | idle.busyPct | idle.rafPerSec |
|---|---:|---:|---:|---:|---:|---:|
| hero | 237 | 19 | 12 | 1 | 131 | 0 |
| media | 273 | 37 | 28 | 1 | 37 | 0 |
| large | 21 | 14 | 11 | 1 | 87 | 0 |
| n5 | 16 | 16 | 21 | 1 | 58 | 0 |

## Profile: mobile

_390x844 mobile emulation with touch, CPU 4x slowdown (CDP Emulation.setCPUThrottlingRate), 150 ms RTT, 1.6 Mbps down / 750 kbps up (Lighthouse 'slow 4G')_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 748 | 748 | 0.000 | 23 | 0 | 0 | 137 | 1 |
| media | 748 | 748 | 0.000 | 5 | 0 | 0 | 137 | 0 |
| large | 744 | 1084 | 0.000 | 19 | 0 | 0 | 141 | 1 |
| n5 | 748 | 748 | 0.000 | 22 | 0 | 0 | 137 | 1 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 0.35 | 1.45 | 0.000 | 8.2 | 0 | 17.6 | 18.1 | 18.5 | 0.5 | 0.000 | 0.8 |
| media | 0.49 | 2.13 | 0.013 | 11.8 | 0 | 17.6 | 18.1 | 18.6 | 1.4 | 0.000 | 0.9 |
| large | 0.46 | 2.62 | 0.011 | 14.8 | 0 | 17.6 | 18.1 | 18.5 | 0.0 | 0.000 | 1.0 |
| n5 | 0.47 | 1.91 | 0.021 | 10.8 | 0 | 17.6 | 18.1 | 18.5 | 0.0 | 0.000 | 1.0 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| hero | 0.7 | 0.6 | 1.69 | 0.0 | 0.0 | 0.13 |
| media | 0.0 | 0.0 | 0.19 | 0.0 | 0.0 | 0.13 |
| large | 0.0 | 0.0 | 0.17 | 0.0 | 0.0 | 0.09 |
| n5 | 0.0 | 0.0 | 0.21 | 0.0 | 0.0 | 0.07 |

### Listeners

| case | sections | instances at load | after scroll | window scroll | window resize | pointermove | scroll/instance | window+document total | CDP JSEventListeners | IO created |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 1 | 1 | 1 | 1 | 1 | 0 | 1.00 | 12 | 22 | 3 |
| media | 1 | 0 | 1 | 0 | 0 | 0 | 0.00 | 1 | 2 | 1 |
| large | 4 | 1 | 2 | 1 | 1 | 0 | 0.25 | 8 | 18 | 3 |
| n5 | 5 | 1 | 4 | 1 | 1 | 0 | 0.20 | 8 | 18 | 3 |

### Leak

| case | heap KB/cycle | heap KB total | listeners delta | window listeners delta | nodes delta | instances delta |
|---|---:|---:|---:|---:|---:|---:|
| n5 | 2.0 | 40 | 0 | 0 | 0 | 0 |

### Media

| case | video at load | poster at load | video after scroll | video requests | poster before video | first request, vh below fold | video KB |
|---|---:|---:|---:|---:|---:|---:|---:|
| hero | 1 | 1 | 1 | 1 | 1 | n/a | 95 |
| media | 0 | 1 | 1 | 1 | 1 | 1.96 | 95 |
| large | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n5 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |

### Run-to-run noise ((max - min) / median over the runs, %)

| case | load.lcpMs | scroll.scriptMsPerFrame | scroll.busyPct | scroll.frameP95Ms | idle.busyPct | idle.rafPerSec |
|---|---:|---:|---:|---:|---:|---:|
| hero | 9 | 62 | 75 | 1 | 27 | 50 |
| media | 5 | 24 | 11 | 1 | 43 | 0 |
| large | 5 | 14 | 11 | 1 | 83 | 0 |
| n5 | 3 | 14 | 10 | 1 | 71 | 0 |

