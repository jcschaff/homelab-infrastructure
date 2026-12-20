# 0001 Own used hardware instead of the cloud

**Date:** February 2026 · **Rationale status:** recalled

## Context
The owner had three goals (see [history.md](../history.md)):
- learn networking on real equipment;
- host large emulations of network devices;
- build a local, fully understood environment for AI workloads that might later handle sensitive data.

Large emulations looked expensive to run in the cloud for long periods [R]. For the third goal, "local" was the point [R].

## Decision
Buy a used enterprise server and used Juniper network equipment, and run them at home [V].

## Alternatives
- **Cloud instances:** rejected on cost for long-running emulation [R].
- **Smaller or newer hardware:** a planning conversation suggested one large node and several small ones [R]. Only the large one was bought.

## Consequences
- Far more capacity than the workloads used: the emulation VM never grew beyond 4 vCPUs, and two of the three storage volumes stayed empty [V, H].
- Used enterprise equipment brought two drives dead on arrival, a loud switch, and old switch firmware [V].
- Purchase cost: the server and the SAS SSDs were about 70 % of the hardware spend (see [history.md](../history.md#cost)).
- Running costs: about 280 W around the clock for the whole lab [H]. Once active use stopped in May, that power bought nothing, so the lab was paused in October [V, R].
- In hindsight, the cost case rested on a workload (large emulation) that was never run, while the workload that was run (AI infrastructure) needed far less [I].
