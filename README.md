# Performance Analysis of CPU and GPU-Based Parallel SHA-256 Hash Verification Using CUDA

This project compares synthetic SHA-256 candidate verification. It is an educational benchmark, not a credential attack tool. SHA-256 is a one-way cryptographic hash, not encryption. For real password storage, use a salted, work-factor-based password hashing scheme such as Argon2id, bcrypt, or scrypt.

## Current verification status

The sequential CPU implementation was compiled with MinGW GCC 4.8.1 and run for all four requested sizes. The SHA-256 `abc` known-answer test passed and all expected candidates were found. See `results/cpu_results.csv` and `results/cpu_execution_times.svg`.

This machine reports an NVIDIA GeForce **GTX 1650**, not the RTX 2050 listed in the assignment text. It is compute capability 7.5, so build for `sm_75`. The NVIDIA driver is installed, but `nvcc`, the CUDA Toolkit, and MSVC `cl` are not available. The CUDA and OpenMP portions are therefore source-complete but not compiled or measured here. The OpenMP link attempt with this MinGW GCC failed because `-lpthread` is unavailable. No GPU or OpenMP measurements are included as if they were real.

## Files

- `sha256.cuh`: host/device SHA-256 for messages up to 55 bytes (one SHA-256 block).
- `benchmark.h`: shared candidate generation and digest helpers.
- `benchmark_cpu.cpp`: sequential and OpenMP CPU benchmark, three trials per dataset.
- `benchmark_cuda.cu`: CUDA kernel; one thread per candidate and atomic result selection. Prints kernel event time and total allocation/transfer/kernel/cleanup time.
- `results/cpu_results.csv`: actual sequential CPU measurements; unavailable metrics are marked `NA`.
- `plot_results.py`: standard-library script to make an SVG from measured CPU data.
- `report.md`: assignment report, including measured results and hardware limitations.

## Interactive frontend

A Vue-based dashboard is in `frontend/`, with a local Node.js API in `server.js`. It includes native benchmark integration, backend availability, SHA-256 hashing playground, conceptual CPU/OpenMP/CUDA visualizations, and measured-only performance charts. OpenMP and CUDA remain unavailable in the current environment; the dashboard reports that state honestly.

To launch the complete dashboard and API from the project root:

```powershell
npm.cmd start
```

Then open `http://127.0.0.1:8000/`. The server requires Node.js and does not require `npm install`. The Vue runtime is loaded from unpkg by the browser, so internet access is needed for that framework script. See `frontend/README.md` for API behavior and details.

## Build and run

### CPU only (current GCC setup)

From the project directory in PowerShell:

```powershell
g++ -O2 -std=c++11 benchmark_cpu.cpp -o benchmark_cpu.exe
.\benchmark_cpu.exe
```

The CPU program writes `results/cpu_results.csv`. To regenerate the chart:

```powershell
python plot_results.py
```

### Windows with Visual Studio C++ and CUDA Toolkit

Open an **x64 Native Tools Command Prompt for Visual Studio** where `cl` and `nvcc` are available. The GPU reported by the current machine calls for `sm_75`; use `sm_86` only if the actual GPU is an RTX 2050 (compute capability 8.6).

```bat
cl /O2 /EHsc /std:c++14 /openmp benchmark_cpu.cpp /Fe:benchmark_cpu.exe
benchmark_cpu.exe
nvcc -O2 -std=c++14 -arch=sm_75 benchmark_cuda.cu -o benchmark_cuda.exe
benchmark_cuda.exe
```

Run both programs from the project directory. The CPU and CUDA programs independently use the same candidate numbering and create the target digest from the final candidate in each data size. CUDA kernel time is measured with events; total time includes allocation, host/device copies, kernel synchronization, and cleanup.

## Benchmark design

For each requested `N`, the target candidate is `candidate` followed by the zero-padded decimal representation of `N`. All `N` candidates are hashed so the match occurs at the end, ensuring comparable full-workload execution. CPU results are the arithmetic mean of three runs. CPU throughput is `N / seconds`. A GPU speedup should only be calculated after CUDA measurements exist and must state whether it uses kernel-only or total CUDA time.

## Limitations

The included SHA-256 helper intentionally accepts messages no longer than 55 bytes. Candidate strings are 17 bytes. CUDA and OpenMP results cannot be reported until run with the required compilers and device. Timing is machine-specific; compare results only with the same dataset and timing boundaries.
