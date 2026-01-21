# Backstage Scaffolder GitHub Archive Repo Action

A custom Backstage scaffolder action that archives GitHub repositories.

## Installation

```bash
# From your Backstage root directory
yarn add --cwd packages/backend @internal/backstage-plugin-scaffolder-backend-module-github-archive
```

## Configuration

### GitHub Integration

This action uses Backstage's SCM integrations to discover GitHub credentials automatically. Configure your GitHub integration in `app-config.yaml`:

```yaml
integrations:
  github:
    - host: github.com
      token: ${GITHUB_TOKEN}
    # For GitHub Enterprise:
    - host: github.mycompany.com
      token: ${GHE_TOKEN}
```

The token must have `repo` scope with admin access to archive repositories.

### New Backend System (Recommended)

Add the module to your `packages/backend/src/index.ts`:

```typescript
import { createBackend } from '@backstage/backend-defaults';

const backend = createBackend();

// ... other plugins and modules

backend.add(import('@internal/backstage-plugin-scaffolder-backend-module-github-archive'));

backend.start();
```

### Legacy Backend System

If you're using the legacy backend system, register the action manually in your `packages/backend/src/plugins/scaffolder.ts`:

```typescript
import { createGithubArchiveRepoAction } from '@internal/backstage-plugin-scaffolder-backend-module-github-archive';

export default async function createPlugin(env: PluginEnvironment) {
  const actions = [
    ...builtInActions,
    createGithubArchiveRepoAction({ config: env.config }),
  ];

  // ... rest of scaffolder setup
}
```

## Usage in Templates

### Using repoUrl format (Backstage standard)

```yaml
apiVersion: scaffolder.backstage.io/v1beta3
kind: Template
metadata:
  name: archive-repository
  title: Archive Repository
  description: Archives a GitHub repository, making it read-only
spec:
  owner: platform-team
  type: service
  parameters:
    - title: Repository Information
      required:
        - repoUrl
      properties:
        repoUrl:
          title: Repository URL
          type: string
          ui:field: RepoUrlPicker
          ui:options:
            allowedHosts:
              - github.com
  steps:
    - id: archive
      name: Archive Repository
      action: github:repo:archive
      input:
        repoUrl: ${{ parameters.repoUrl }}
  output:
    links:
      - title: Archived Repository
        url: ${{ steps.archive.output.repoUrl }}
```

### Using owner/repo format

```yaml
apiVersion: scaffolder.backstage.io/v1beta3
kind: Template
metadata:
  name: archive-repository-direct
  title: Archive Repository (Direct)
  description: Archives a GitHub repository using owner and repo name
spec:
  owner: platform-team
  type: service
  parameters:
    - title: Repository Information
      required:
        - owner
        - repo
      properties:
        owner:
          title: Repository Owner
          type: string
          description: GitHub organization or username
        repo:
          title: Repository Name
          type: string
          description: Name of the repository to archive
  steps:
    - id: archive
      name: Archive Repository
      action: github:repo:archive
      input:
        owner: ${{ parameters.owner }}
        repo: ${{ parameters.repo }}
  output:
    links:
      - title: Archived Repository
        url: ${{ steps.archive.output.repoUrl }}
```

### GitHub Enterprise Support

When using `repoUrl`, the action automatically detects the host and uses the appropriate integration:

```yaml
steps:
  - id: archive
    name: Archive Repository
    action: github:repo:archive
    input:
      # Will use the github.mycompany.com integration automatically
      repoUrl: 'github.mycompany.com?owner=my-org&repo=my-repo'
```

## Action Reference

### `github:repo:archive`

Archives a GitHub repository, making it read-only.

#### Inputs

| Name    | Type   | Required | Description |
|---------|--------|----------|-------------|
| repoUrl | string | No*      | Repository URL in Backstage format: `github.com?owner=<owner>&repo=<repo>` |
| owner   | string | No*      | The owner (organization or user) of the repository |
| repo    | string | No*      | The name of the repository |

*Either `repoUrl` OR both `owner` and `repo` must be provided.

> **Note:** GitHub credentials are automatically discovered from the Backstage integrations configuration. No token input is needed.

#### Outputs

| Name     | Type    | Description |
|----------|---------|-------------|
| archived | boolean | Whether the repository was successfully archived |
| repoUrl  | string  | The full URL of the archived repository |

## Development

```bash
# Install dependencies
yarn install

# Build the plugin
yarn build

# Run tests
yarn test

# Lint the code
yarn lint
```

## License

Apache-2.0
