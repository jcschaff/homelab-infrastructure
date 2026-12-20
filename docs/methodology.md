# Methodology

How I worked with AI assistants: building the lab in 2026, and reconstructing it for this repository in December.

## Building the lab with Claude
Claude Code (Opus 4.6, and Opus 4.7 from late April) wrote most of the code: Terraform and later Pulumi, shell scripts, the Compose stack, and documentation. It ran commands on the lab over SSH, and it supplied the Junos commands for the firewall and switch.

That makes it sound more autonomous than it was. Opus 4.6 and 4.7 needed close, continuous direction. I set the goals, chose the hardware and made the architectural decisions ([decisions](decisions/README.md)). I also broke the work into steps the model could manage, decided what to try next, and judged whether each result was good enough. I did the physical work as well: cabling, consoles, drives, power. Over three months I sent about a thousand prompts across this lab and two related projects, and many of them were corrections.

They show a few habits that mattered:
- **I checked its claims.** I asked whether prices were current or remembered from training data. I pointed out that its web searches were for the previous year, and asked for real research instead of keyword searches.
- **I raised the bar.** I asked whether strict linting and type checking would catch what it missed, then made them mandatory. I noticed it was using deprecated provider resources.
- **I chose rebuilding over patching.** I had it delete a hand-made VM and recreate it from code, and I asked for permanent fixes and clean redeploys rather than repairs in place.
- **I made settings explicit:** the language, the state backend, importing the running VM instead of recreating it, the merge strategy.
- **I used one AI to check another.** I gave Claude a plan from ChatGPT and asked it to research the plan and offer alternatives. During one stuck debugging session, I asked ChatGPT for a second opinion.

The network work was the most hands-on. Claude proposed Junos commands; I entered them on the serial console and pasted the output back; it interpreted the result and proposed the next step. The firewall, switch, VLANs, NAT and DNS were working within four days, and every device-specific surprise came out of that loop ([lessons.md](lessons.md)).

## What came out of it
**Speed.** I bought the server two days after the planning conversation. The network was running four days after the first console session, and the AI stack, provisioning code and agent VMs followed in about seven weeks.

**Code that ran once.** Most of the code worked on the machine it was written for and was never run from a clean start again. When I reran it in December, four defects surfaced in the original code ([validation.md](validation.md)). All four looked plausible, and none had been exercised on the path where it failed.

**Analysis limited to what it looked at.** In April we analysed why CPU inference was slow, looking at memory speed and NUMA placement. Neither of us checked how the memory was populated, which turned out to be the main limit.

**Notes worth checking.** Claude's notes from the time held up well against the hardware in December. Two could only partly be confirmed: one about the BIOS power-recovery setting, and one about the server surviving generator tests. I treat them as useful, not authoritative.

## AI assistance and learning
One of my goals was to learn networking, and Junos in particular. Claude knew Junos well enough to write a working configuration with me, so I never needed a course to get started, and I never went back to one. The goal was met operationally, but not in depth: I hardly explored routing beyond a single firewall.

My usual pattern, long before AI tools, is to learn by doing and then capture what I learned in tooling I write myself. For this lab, that meant automating the network build in a separate project of mine. That second step never happened.

Throughout my career, I have learned new technologies primarily by building things, working through implementation details, and eventually capturing what I learned in reusable software and automation. AI-assisted development has changed that process considerably. In building this lab, I was able to explore a much broader range of technologies and architectural alternatives than I would have attempted in the same amount of time. However, I also found that successfully deploying a technology was no longer necessarily accompanied by the same depth of understanding that I would have acquired through implementing it myself. Junos was a particularly good example of this. I accomplished my operational objectives without developing the level of proficiency I had originally envisioned. This experience suggests that when learning is itself an objective, rather than simply a means to an operational outcome, I need to be more deliberate about how I use AI assistance. The opportunity is not just to build things faster, but to use the time saved to investigate, experiment, challenge assumptions, and develop a deeper understanding of the systems being built.

## Reconstructing it in December
Several months later, I asked Claude Code, now running Opus 5.5, to turn the original private repository into this public one. It was to have a clear narrative and no site-specific identifying data, and it was to keep the design and implementation as validated against the hardware. Opus 5.5 worked much more independently than Opus 4.6 and 4.7 had, but the comparison isn't fair to them: this was a narrower job. The architecture, the decisions and working code already existed, and so did my notes, my prompt history and the hardware to test against. Rebuilding and validating a known system is far easier than designing one.

I set the rules at the start:
- **The originals are read-only evidence.** Their history isn't copied, and nothing is backdated. This repository's git history is the reconstruction's own.
- **Claims carry their evidence.** Where only my memory could answer, Claude asked me. The reference documents label each fact by its source; the narrative ones say so in words where it matters.
- **Real values stay private.** Addresses, names and credentials live in a private repository, and a leak guard checks every commit and push. It caught several near-misses. One slip, an abbreviated real address in an early draft, was removed from the history before anything was published.
- **Every change to the original code is listed** with its reason ([reconstruction-changes.md](reconstruction-changes.md)).
- **Hardware sessions follow written run sheets.** Every step that created something had a matching removal step, and the original VMs were protected in configuration. I did the physical steps and entered the passwords; Claude ran the rest over SSH and logged it.

Claude made mistakes along the way, and they are in the session logs:
- two script defects that only showed up on the hardware;
- one measurement disturbed by its own diagnostics, and repeated;
- one command that killed its own SSH session.

I decide what is published.

## Sources
This account draws on my prompts from 2026, Claude's notes from the time, the original repositories and their history, and my own recollection. The full conversation transcripts weren't kept: the tool deleted them after 30 days, by default. Only my side of each conversation survives, and none of it is published verbatim.
