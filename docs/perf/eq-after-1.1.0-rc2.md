# Performance results: eq-after-1.1.0-rc2

- Engine: `wordpress/scroll-craft-wp/assets/engine` (js sha256 `3815471ac2a6`, css `10b23651c081`), plugin 1.0.0-rc.2, git 4f0862a on development
- Engine bytes: JS 94209 raw / 29174 gzip, CSS 15157 raw / 4163 gzip; plugin css+frontend.js 9510 gzip
- Machine: Intel(R) Core(TM) i9-14900KF (32 threads, 48 GB), Windows_NT 10.0.26300 (win32 x64), Microsoft Edge 159.0.4402.55, Node v24.22.1
- Run: 2026-12-15T04:16:07.085Z; 7 runs per case (median reported), idle window 3000 ms, scroll 8 viewport heights at 32 px/frame

## Profile: desktop

_1440x900, DPR 1, no CPU or network throttling_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 40 | 72 | 0.000 | 4 | 0 | 0 | 150 | 1 |
| media | 40 | 40 | 0.000 | 1 | 0 | 0 | 151 | 0 |
| large | 48 | 76 | 0.000 | 4 | 0 | 0 | 155 | 1 |
| n5 | 48 | 56 | 0.000 | 4 | 0 | 0 | 151 | 1 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 0.08 | 0.38 | 0.000 | 2.1 | 0 | 17.6 | 18.1 | 18.5 | 0.9 | 0.000 | 0.8 |
| media | 0.12 | 0.50 | 0.002 | 2.8 | 0 | 17.6 | 18.1 | 18.9 | 0.4 | 0.000 | 0.9 |
| large | 0.14 | 0.89 | 0.002 | 5.0 | 0 | 17.6 | 18.2 | 18.6 | 0.4 | 0.000 | 1.0 |
| n5 | 0.13 | 0.62 | 0.006 | 3.5 | 0 | 17.6 | 18.2 | 18.6 | 0.0 | 0.000 | 1.0 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| hero | 0.7 | 0.5 | 0.43 | 0.0 | 0.0 | 0.06 |
| media | 0.0 | 0.1 | 0.21 | 0.0 | 0.0 | 0.05 |
| large | 0.0 | 0.1 | 0.16 | 0.0 | 0.0 | 0.05 |
| n5 | 0.0 | 0.1 | 0.17 | 0.0 | 0.0 | 0.04 |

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
| hero | 56 | 6 | 8 | 1 | 50 | 0 |
| media | 50 | 24 | 10 | 2 | 68 | 0 |
| large | 42 | 35 | 42 | 1 | 113 | 0 |
| n5 | 50 | 20 | 17 | 1 | 322 | 0 |

## Profile: mobile

_390x844 mobile emulation with touch, CPU 4x slowdown (CDP Emulation.setCPUThrottlingRate), 150 ms RTT, 1.6 Mbps down / 750 kbps up (Lighthouse 'slow 4G')_

### Load

| case | FCP ms | LCP ms | CLS | script ms | long tasks | TBT ms | KB | instances |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 860 | 860 | 0.000 | 19 | 0 | 0 | 150 | 1 |
| media | 864 | 864 | 0.000 | 5 | 0 | 0 | 151 | 0 |
| large | 856 | 1160 | 0.000 | 18 | 0 | 0 | 155 | 1 |
| n5 | 852 | 852 | 0.000 | 17 | 0 | 0 | 151 | 1 |

### Scroll

| case | script ms/frame | task ms/frame | layout ms/frame | busy % | long tasks | p50 ms | p95 ms | p99 ms | dropped % | CLS | rAF cb/frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hero | 0.29 | 1.33 | 0.002 | 7.6 | 0 | 17.6 | 18.1 | 18.6 | 0.5 | 0.000 | 0.8 |
| media | 0.43 | 1.85 | 0.011 | 10.5 | 0 | 17.6 | 18.1 | 18.5 | 0.0 | 0.000 | 0.9 |
| large | 0.36 | 2.16 | 0.008 | 12.3 | 0 | 17.6 | 18.1 | 18.5 | 0.5 | 0.000 | 1.0 |
| n5 | 0.37 | 1.60 | 0.019 | 9.1 | 0 | 17.6 | 18.1 | 18.6 | 0.5 | 0.000 | 1.0 |

### Idle

| case | rAF/s (top) | script ms/s | busy % | rAF/s (after scroll) | script ms/s | busy % |
|---|---:|---:|---:|---:|---:|---:|
| hero | 0.0 | 0.3 | 0.16 | 0.0 | 0.0 | 0.10 |
| media | 0.0 | 0.1 | 0.18 | 0.0 | 0.0 | 0.11 |
| large | 0.0 | 0.1 | 0.13 | 0.0 | 0.0 | 0.08 |
| n5 | 0.0 | 0.1 | 0.12 | 0.0 | 0.0 | 0.08 |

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
| hero | 5 | 7 | 11 | 0 | 121 | 0 |
| media | 3 | 14 | 8 | 1 | 64 | 0 |
| large | 3 | 12 | 9 | 1 | 28 | 0 |
| n5 | 2 | 21 | 15 | 1 | 50 | 0 |

