# Current-model pilot

These two configs are the deliberately small gate for the current-model
overhaul. They are exploratory pilot runs, not confirmatory evidence.

- `03-sensitivity-quorum.yaml`: five quorum conditions, ten paired seeds.
- `04-governance-capture-mitigations.yaml`: a 2x2 cap/quadratic grid, ten
  paired seeds.

Regenerate them with:

```powershell
npm.cmd run catalog:current-pilot
```

Validate the configs without running simulations:

```powershell
npx.cmd tsx -e "import fs from 'node:fs'; import yaml from 'yaml'; import { validateExperimentConfig } from './lib/research/experiment-config-validator.ts'; for (const f of fs.readdirSync('experiments/current-model-pilot').filter(x => x.endsWith('.yaml'))) validateExperimentConfig(yaml.parse(fs.readFileSync('experiments/current-model-pilot/' + f, 'utf8'))); console.log('current-model pilot configs valid')"
```

Run a campaign only after deterministic validation has passed. Use a new
campaign ID and the explicit model track:

```powershell
npm.cmd run campaign:run -- --campaign-id current-model-pilot-YYYYMMDD --model-track current-model-v2 --config-dir experiments/current-model-pilot --workers 2
```

The campaign must include a passing validation report. Inspect endpoint
variation, paired differences, failures, and power before designing any larger
campaign.
