# 0008 Hybrid inference; no GPU; CPU ceiling accepted

**Date:** April 2026 · **Rationale status:** recorded

## Context
The server has no GPU. Large models need more memory, or more memory bandwidth, than CPU inference on this server provides. A Mac with 96 GB of unified memory was available on the home network [V].

## Decisions
1. **Route by model size** through the gateway [V]:
   - small models (3B–7B) on the server's CPU;
   - large models (32B–72B) on the Mac;
   - cloud models with API keys.
2. **Fall back to a cloud model** for four local model names when the Mac was unreachable [V].
3. **No GPU.** The options and the power-supply prerequisites were researched [V]. One card would have fitted, but it was judged not worth it at the time [R]:
   - the cost was already climbing;
   - it would have needed careful cooling;
   - the server could take only a fairly old GPU generation, with little VRAM.
4. **Accept the CPU ceiling** measured on 04-29 (5.07 tokens/s with a 30B mixture-of-experts model). Tuning for NUMA locality in Proxmox and the BIOS was analyzed and declined [M].

## Consequences
- Large models worked only while the Mac was on the home network [V].
- **The cloud fallback silently sent requests for "local" models to a cloud provider.** That was harmless for experiments, but incompatible with the lab's purpose for sensitive data. The reconstruction removes the fallback, and a request for an unreachable local model now fails (see [validation.md](../validation.md)).
- **The analysis of the 5 tokens/s result missed the main cause.** In December the server turned out to have one DIMM per socket: one of six memory channels populated [H]. CPU token generation is bound by memory bandwidth. That makes memory population, not NUMA placement, the first thing to fix [I]. The December measurements reproduce the April figure (see [validation.md](../validation.md)).
