import { createTemplateAction } from '@backstage/plugin-scaffolder-node';
import { Config } from '@backstage/config';
import {
  DefaultGithubCredentialsProvider,
  ScmIntegrations,
} from '@backstage/integration';
import { Octokit } from '@octokit/rest';
import { z } from 'zod';

/**
 * Options for creating the GitHub archive repo action.
 *
 * @public
 */
export interface CreateGithubArchiveRepoActionOptions {
  /**
   * Backstage config containing GitHub integration settings.
   */
  config: Config;
}

/**
 * Creates a scaffolder action that archives a GitHub repository.
 *
 * @remarks
 * This action will set the `archived` flag to `true` on the specified GitHub repository.
 * Once archived, the repository becomes read-only. The GitHub token is discovered
 * automatically from the integrations config.
 *
 * @public
 */
export function createGithubArchiveRepoAction(
  options: CreateGithubArchiveRepoActionOptions,
) {
  const { config } = options;

  const integrations = ScmIntegrations.fromConfig(config);
  const credentialsProvider =
    DefaultGithubCredentialsProvider.fromIntegrations(integrations);

  return createTemplateAction({
    id: 'github:repo:archive',
    description: 'Archives a GitHub repository, making it read-only',
    schema: {
      input: z
        .object({
          repoUrl: z
            .string()
            .describe(
              'The repository URL in the format: github.com?owner=<owner>&repo=<repo>',
            )
            .optional(),
          owner: z
            .string()
            .describe('The owner (organization or user) of the repository')
            .optional(),
          repo: z.string().describe('The name of the repository').optional(),
        })
        .refine((data) => data.repoUrl || (data.owner && data.repo), {
          message: 'Either repoUrl or both owner and repo must be provided',
        }),
      output: z.object({
        archived: z
          .boolean()
          .describe('Whether the repository was successfully archived'),
        repoUrl: z
          .string()
          .describe('The full URL of the archived repository'),
      }),
    },
    async handler(ctx) {
      const { input, logger } = ctx;

      let owner: string;
      let repo: string;
      let host: string;

      // Parse repository information from repoUrl or direct inputs
      if (input.repoUrl) {
        const parsed = parseRepoUrl(input.repoUrl);
        owner = parsed.owner;
        repo = parsed.repo;
        host = parsed.host;
      } else if (input.owner && input.repo) {
        owner = input.owner;
        repo = input.repo;
        host = 'github.com';
      } else {
        throw new Error(
          'Either repoUrl or both owner and repo must be provided',
        );
      }

      // Get credentials from integrations config
      const { token } = await credentialsProvider.getCredentials({
        url: `https://${host}`,
      });

      if (!token) {
        throw new Error(
          `No GitHub credentials found for host ${host}. ` +
            'Please configure GitHub integration in your app-config.yaml',
        );
      }

      logger.info(`Archiving GitHub repository: ${owner}/${repo}`);

      const octokit = new Octokit({
        auth: token,
        baseUrl: host === 'github.com' ? undefined : `https://${host}/api/v3`,
      });

      try {
        // First, verify the repository exists and get its current state
        const { data: repoData } = await octokit.repos.get({
          owner,
          repo,
        });

        if (repoData.archived) {
          logger.info(`Repository ${owner}/${repo} is already archived`);
          ctx.output('archived', true);
          ctx.output('repoUrl', repoData.html_url);
          return;
        }

        // Archive the repository
        await octokit.repos.update({
          owner,
          repo,
          archived: true,
        });

        logger.info(`Successfully archived repository: ${owner}/${repo}`);

        ctx.output('archived', true);
        ctx.output('repoUrl', repoData.html_url);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);

        if (message.includes('Not Found')) {
          throw new Error(
            `Repository ${owner}/${repo} not found. Verify the owner and repo name are correct and you have access.`,
          );
        }

        if (message.includes('Must have admin rights')) {
          throw new Error(
            `Insufficient permissions to archive ${owner}/${repo}. Admin access is required.`,
          );
        }

        throw new Error(
          `Failed to archive repository ${owner}/${repo}: ${message}`,
        );
      }
    },
  });
}

/**
 * Parses a Backstage repo URL into host, owner, and repo components.
 * Expected format: github.com?owner=<owner>&repo=<repo>
 */
function parseRepoUrl(repoUrl: string): {
  host: string;
  owner: string;
  repo: string;
} {
  // Handle the Backstage repo URL format
  const url = new URL(`https://${repoUrl}`);

  const host = url.hostname;
  const owner = url.searchParams.get('owner');
  const repo = url.searchParams.get('repo');

  if (!owner || !repo) {
    throw new Error(
      `Invalid repoUrl format: ${repoUrl}. Expected format: github.com?owner=<owner>&repo=<repo>`,
    );
  }

  return { host, owner, repo };
}
