---
"less-loader": patch
---

Track the files Less tried before the one it imported as missing dependencies, so adding a file to an earlier `lessOptions.paths` directory invalidates the persistent cache and triggers a watch rebuild.
