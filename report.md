# Performance Analysis of CPU and GPU-Based Parallel SHA-256 Hash Verification Using CUDA

## Abstract

This project implements a SHA-256 candidate-verification workload designed to compare sequential CPU, OpenMP CPU, and CUDA GPU execution. Synthetic candidates use the form `candidate00000001`; the target is derived from the final candidate in each dataset so each method processes the full workload. The SHA-256 known-answer test passed, and the sequential CPU path was executed for 10,000 through 5,000,000 candidates on the available machine. CUDA and OpenMP measurements are not available because the current environment lacks `nvcc`, MSVC, and a linkable OpenMP runtime. This report preserves that limitation rather than substituting estimates.

## Introduction and problem statement

The experiment asks how independent SHA-256 computations can be distributed across CPU execution and GPU threads. Given a generated set of candidates and a target digest, every candidate is hashed and compared, and the matching one-based index is reported. This is a controlled synthetic benchmark only.

SHA-256 is a cryptographic hash function: it maps data to a fixed-size digest and is not reversible encryption. It is fast by design, so it is not suitable by itself for storing user passwords. Defensive password storage should use a unique salt and a deliberately expensive password hashing function such as Argon2id, bcrypt, or scrypt.

## Existing and proposed approaches

The sequential baseline hashes indices from 1 through N in a normal loop. The OpenMP implementation applies a parallel-for with a `max` reduction on the match index, which avoids a shared-write race. The CUDA implementation launches a grid of blocks; thread `t` maps to `blockIdx.x * blockDim.x + threadIdx.x + 1`. Each valid thread builds one candidate, hashes it, compares the digest, and uses `atomicMin` to record the index. Device allocations, copies, launch errors, and synchronization are explicitly handled in the CUDA source.

## System architecture and algorithm

1. Select N from 10,000, 100,000, 1,000,000, or 5,000,000.
2. Define target index N and hash its candidate to form the target digest.
3. Process every index on the CPU sequential path, OpenMP path, or CUDA kernel.
4. Compare every computed digest with the target and record a match.
5. Check the result equals N; measure elapsed time and derive throughput.

The CUDA source uses 256 threads per block and enough blocks to cover N. The final block bounds-checks threads with index greater than N. CUDA events report kernel time. Host wall-clock time around allocation, transfers, synchronization, and cleanup is the total CUDA time. CPU time uses `std::chrono`.

## SHA-256 implementation and validation

`sha256.cuh` implements the 64-round compression function and SHA-256 padding in a host/device-compatible routine. It accepts messages of at most 55 bytes, which fit with the `0x80` padding byte and 64-bit length field in a single 512-bit block. Candidate strings are 17 bytes. The implementation was validated against `SHA256("abc") = ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`; the test passed on the available CPU compiler.

## Experimental setup

Observed environment: Windows, NVIDIA driver 552.27, NVIDIA GeForce GTX 1650 with 4 GB reported memory, MinGW GCC 4.8.1, Python 3.13.6. The driver reports CUDA 12.4 compatibility. `nvcc`, CUDA Toolkit installation, and MSVC `cl` were not found. The GPU is not the RTX 2050 described in the prompt; the detected GTX 1650 is compute capability 7.5 (`sm_75`). NVIDIA's compute-capability table identifies GTX 1650-class hardware at 7.5; `sm_86` is not the correct target for this detected device.

The CPU executable ran three trials per size and reports their average. An attempted OpenMP build using `g++ -fopenmp` failed at link time (`cannot find -lpthread`), so OpenMP was not run. CUDA source was not compiled or run. CPU rows below are real measurements from this machine; absent GPU/OpenMP figures are intentionally omitted.

## Results

| Candidates | Sequential CPU (ms, avg of 3) | Throughput (candidates/s) | Expected match | Correctness | OpenMP / CUDA |
|---:|---:|---:|---:|:---:|---|
| 10,000 | 3.429 | 2,916,019 | 10,000 | PASS | Not measured |
| 100,000 | 38.559 | 2,593,406 | 100,000 | PASS | Not measured |
| 1,000,000 | 449.374 | 2,225,320 | 1,000,000 | PASS | Not measured |
| 5,000,000 | 3,677.412 | 1,359,652 | 5,000,000 | PASS | Not measured |

The exact measurements are in `results/cpu_results.csv`; the chart is `results/cpu_execution_times.svg`. Throughput is N divided by mean elapsed seconds. No GPU speedup can be computed without a real GPU time. The observed lower throughput at larger sizes may reflect the compiler, CPU, and system load; it should not be generalized to other hardware.

## Comparative analysis

The available run establishes correctness of the SHA-256 implementation and sequential search for each workload. It does not establish a CPU-parallel or GPU advantage. GPU timing must be collected on a CUDA-enabled build, and results should report kernel-only and end-to-end speedups separately because allocation and transfers can dominate small workloads. The GPU program's CPU reference target and CUDA kernel use identical candidate indexing and digest routines.

## Limitations and security implications

The one-block SHA-256 routine is deliberately limited to 55-byte inputs. The current compiler setup could not build OpenMP, and the CUDA toolkit/compiler are missing, so two planned comparisons remain unmeasured. This benchmark has no real accounts, credential data, or network interaction. Fast SHA-256 should not be used as a standalone password storage method; use salted Argon2id, bcrypt, or scrypt through a maintained library.

## Conclusion

The sequential CPU implementation and SHA-256 known-answer validation ran successfully across the requested candidate counts. A truthful submission must identify the OpenMP and CUDA execution results as pending a machine with the required toolchains. For the currently observed GTX 1650, configure CUDA for `sm_75`; first confirm the GPU model if using a different computer.

## References

1. NIST, *FIPS PUB 180-4: Secure Hash Standard*, https://csrc.nist.gov/pubs/fips/180-4/upd1/final
2. NVIDIA, *CUDA GPU Compute Capability*, https://developer.nvidia.com/cuda/gpus
3. OWASP, *Password Storage Cheat Sheet*, https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
