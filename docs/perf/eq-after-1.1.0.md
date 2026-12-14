# Performance results: eq-after-1.1.0

- Engine: `wordpress/scroll-craft-wp/assets/engine` (js sha256 `a518a02ffe16`, css `47b38ad26a73`), plugin 1.0.0-rc.1, git e3d9cc7 on development (working tree has uncommitted engine/plugin changes)
- Engine bytes: JS 94209 raw / 29174 gzip, CSS 15097 raw / 4151 gzip; plugin css+frontend.js 7133 gzip
- Machine: Intel(R) Core(TM) i9-14900KF (32 threads, 48 GB), Windows_NT 10.0.26300 (win32 x64), Microsoft Edge 159.0.4402.55, Node v24.22.1
- Run: 2026-12-14T12:09:11.680Z; 7 runs per case (median reported), idle window 3000 ms, scroll 8 viewport heights at 32 px/frame

## Profile: desktop

_1440x900, DPR 1, no CPU or network throttling_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 56 | 76 | 0.000 | 6 | 0 | 0 | 138 | 1 |
| media | 48 | 48 | 0.000 | 1 | 0 | 0 | 138 | 0 |
| large | 56 | 76 | 0.000 | 6 | 0 | 0 | 143 | 1 |
| n5 | 56 | 88 | 0.000 | 6 | 0 | 0 | 139 | 1 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 0.10 | 0.44 | 0.000 | 2.5 | 0 | 17.6 | 18.1 | 18.5 | 0.4 | 0.000 | 0.8 |
| media | 0.15 | 0.60 | 0.003 | 3.3 | 0 | 17.6 | 18.2 | 18.6 | 0.4 | 0.000 | 0.9 |
| large | 0.18 | 1.17 | 0.003 | 6.6 | 0 | 17.6 | 18.3 | 18.7 | 0.4 | 0.000 | 1.0 |
| n5 | 0.18 | 0.81 | 0.009 | 4.6 | 0 | 17.7 | 18.2 | 18.7 | 0.4 | 0.000 | 1.0 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| hero | 0.7 | 0.7 | 0.57 | 0.0 | 0.0 | 0.06 |
| media | 0.0 | 0.1 | 0.21 | 0.0 | 0.0 | 0.06 |
| large | 0.0 | 0.1 | 0.13 | 0.0 | 0.0 | 0.04 |
| n5 | 0.0 | 0.1 | 0.15 | 0.0 | 0.0 | 0.04 |

### Listeners

| case | sections | instances at load | after scroll | window scroll | window resize | pointermove | scroll/instance | window+document total | CDP JSEventListeners | IO created |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 1 | 1 | 1 | 2 | 1 | 0 | 2.00 | 14 | 24 | 3 |
| media | 1 | 0 | 1 | 1 | 0 | 0 | 1.00 | 3 | 4 | 1 |
| large | 4 | 1 | 2 | 2 | 1 | 0 | 0.50 | 10 | 20 | 3 |
| n5 | 5 | 1 | 4 | 2 | 1 | 0 | 0.40 | 10 | 20 | 3 |

### Leak

| case | heap KB/cycle | heap KB total | listeners delta | window listeners delta | nodes delta | instances delta |
|---|---:|---:|---:|---:|---:|---:|
| n5 | 2.0 | 40 | 0 | 0 | 0 | 0 |

### Media

| case | video at load | poster at load | video after scroll | video requests | poster before video | first request, vh below fold | video KB |
|---|---:|---:|---:|---:|---:|---:|---:|
| hero | 0 | 1 | 1 | 1 | 1 | -1.00 | 95 |
| media | 0 | 1 | 1 | 1 | 1 | 1.98 | 95 |
| large | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n5 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |

### Run-to-run noise ((max - min) / median over the runs, %)

| case | load.lcpMs | scroll.scriptMsPerFrame | scroll.busyPct | scroll.frameP95Ms | idle.busyPct | idle.rafPerSec |
|---|---:|---:|---:|---:|---:|---:|
| hero | 195 | 18 | 17 | 1 | 62 | 0 |
| media | 258 | 17 | 9 | 1 | 114 | 0 |
| large | 5 | 19 | 18 | 1 | 126 | 0 |
| n5 | 18 | 15 | 12 | 1 | 94 | 0 |

## Profile: mobile

_390x844 mobile emulation with touch, CPU 4x slowdown (CDP Emulation.setCPUThrottlingRate), 150 ms RTT, 1.6 Mbps down / 750 kbps up (Lighthouse 'slow 4G')_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 752 | 752 | 0.000 | 22 | 0 | 0 | 138 | 1 |
| media | 768 | 768 | 0.000 | 5 | 0 | 0 | 138 | 0 |
| large | 744 | 1096 | 0.000 | 22 | 0 | 0 | 143 | 1 |
| n5 | 732 | 732 | 0.000 | 23 | 0 | 0 | 139 | 1 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 0.33 | 1.49 | 0.002 | 8.4 | 0 | 17.6 | 18.1 | 18.5 | 0.0 | 0.000 | 0.8 |
| media | 0.48 | 2.06 | 0.011 | 11.6 | 0 | 17.6 | 18.1 | 18.4 | 0.9 | 0.000 | 0.9 |
| large | 0.43 | 2.65 | 0.010 | 15.0 | 0 | 17.6 | 18.1 | 18.5 | 0.0 | 0.000 | 1.0 |
| n5 | 0.45 | 1.92 | 0.026 | 10.8 | 0 | 17.6 | 18.1 | 18.5 | 0.0 | 0.000 | 1.0 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| hero | 0.0 | 0.2 | 0.19 | 0.0 | 0.0 | 0.10 |
| media | 0.0 | 0.2 | 0.16 | 0.0 | 0.0 | 0.14 |
| large | 0.0 | 0.1 | 0.16 | 0.0 | 0.0 | 0.07 |
| n5 | 0.0 | 0.2 | 0.22 | 0.0 | 0.0 | 0.08 |

### Listeners

| case | sections | instances at load | after scroll | window scroll | window resize | pointermove | scroll/instance | window+document total | CDP JSEventListeners | IO created |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 1 | 1 | 1 | 2 | 1 | 0 | 2.00 | 14 | 24 | 3 |
| media | 1 | 0 | 1 | 1 | 0 | 0 | 1.00 | 3 | 4 | 1 |
| large | 4 | 1 | 2 | 2 | 1 | 0 | 0.50 | 10 | 20 | 3 |
| n5 | 5 | 1 | 4 | 2 | 1 | 0 | 0.40 | 10 | 20 | 3 |

### Leak

| case | heap KB/cycle | heap KB total | listeners delta | window listeners delta | nodes delta | instances delta |
|---|---:|---:|---:|---:|---:|---:|
| n5 | 2.0 | 40 | 0 | 0 | 0 | 0 |

### Media

| case | video at load | poster at load | video after scroll | video requests | poster before video | first request, vh below fold | video KB |
|---|---:|---:|---:|---:|---:|---:|---:|
| hero | 0 | 1 | 1 | 1 | 1 | -1.00 | 95 |
| media | 0 | 1 | 1 | 1 | 1 | 1.96 | 95 |
| large | 0 | 0 | n/a | n/a | n/a | n/a | n/a |
| n5 | 0 | 0 | n/a | n/a | n/a | n/a | n/a |

### Run-to-run noise ((max - min) / median over the runs, %)

| case | load.lcpMs | scroll.scriptMsPerFrame | scroll.busyPct | scroll.frameP95Ms | idle.busyPct | idle.rafPerSec |
|---|---:|---:|---:|---:|---:|---:|
| hero | 7 | 27 | 20 | 1 | 71 | 0 |
| media | 4 | 14 | 9 | 1 | 238 | 0 |
| large | 4 | 15 | 8 | 1 | 63 | 0 |
| n5 | 5 | 11 | 14 | 1 | 75 | 0 |

