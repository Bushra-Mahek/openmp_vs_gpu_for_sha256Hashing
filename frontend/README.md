# SHA-256 Parallel Computing Lab dashboard

The Vue 3 dashboard is served by the local Node.js API in the project root. It uses the browser Web Crypto API for the hashing playground and calls the local API for executable-backed status, benchmark runs, and saved results.

From the project root:

```powershell
npm.cmd start
```

Open <http://127.0.0.1:8000/>. Node.js is the only frontend/backend runtime dependency; the package uses Node's built-in HTTP and child-process modules. Vue is loaded from unpkg, so the browser needs internet access for the framework script. Stop the server with `Ctrl+C`.

The API runs only the project CPU/CUDA executables, with fixed executable paths, supported-size validation, and a process timeout. It does not accept arbitrary commands. Current-machine availability is returned by `/api/status`. OpenMP and CUDA remain unavailable unless their real native builds and CUDA device initialize successfully. The browser animation is labeled conceptual and does not represent hardware timing.
