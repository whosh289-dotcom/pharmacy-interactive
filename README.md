# Pharmacy Interactive & DockFlow

Free, browser-based clinical pharmacology, pharmacokinetics, compounding mathematics, and AutoDock Vina molecular docking workbench — 40 interactive simulations and calculators running 100% on-device with zero uploads and zero telemetry.

- **Live App**: https://pharmacy-interactive.pages.dev
- **DockFlow 3D Workbench**: https://pharmacy-interactive.pages.dev/dockflow
- **Author & Portfolio**: [Bhavik Sakarkar](https://bhavik-sakarkar-portfolio.pages.dev)

## Tool Domains (40 Calculators)
- **Pharmacokinetics & ADME**: [ADME Profiler](/tools/pk-swissadme), [Half-Life Visualiser](/tools/pk-half-life), [First-Pass Effect](/tools/pk-first-pass), [CYP Inhibition/Induction](/tools/pk-cyp), [Two-Compartment Model](/tools/pk-compartments)
- **Clinical Pharmacy & Diagnostics**: [Renal Dosing & CrCl](/tools/clin-renal), [Drug-Drug Interaction Network](/tools/clin-ddi), [IV Y-Site Compatibility](/tools/clin-iv), [TDM Peak/Trough](/tools/clin-tdm), [ABG & Anion Gap](/tools/clin-abg), [Opioid MME Tapering](/tools/clin-opioid)
- **Toxicology**: [Rumack-Matthew Nomogram](/tools/tox-nomogram), [Prescott 3-Bag NAC](/tools/tox-prescott), [Antidote Mapping](/tools/tox-antidote)
- **Pharmaceutics, Biologics, Community & Docking**: [Alligation](/tools/pharm-alligation), [Bioequivalence TOST](/tools/pharm-bioequiv), [openFDA NDC Registry](/tools/comm-rxdir), [DockFlow Workbench](/tools/dock-workbench)

## Development & Deploy
All secrets or environment overrides (if added) stay in gitignored `.env` / `.dev.vars` or Cloudflare Pages secrets.

```bash
bun install
bun test
bun run build
bunx wrangler pages deploy dist --project-name pharmacy-interactive --branch main
```
