import { createGithubArchiveRepoAction } from './archiveGithubRepo';
import { PassThrough } from 'stream';
import { getVoidLogger } from '@backstage/backend-common';
import { ConfigReader } from '@backstage/config';

// Mock Octokit
jest.mock('@octokit/rest', () => ({
  Octokit: jest.fn().mockImplementation(() => ({
    repos: {
      get: jest.fn(),
      update: jest.fn(),
    },
  })),
}));

const { Octokit } = require('@octokit/rest');

describe('createGithubArchiveRepoAction', () => {
  const mockConfig = new ConfigReader({
    integrations: {
      github: [
        {
          host: 'github.com',
          token: 'test-token',
        },
        {
          host: 'github.mycompany.com',
          apiBaseUrl: 'https://github.mycompany.com/api/v3',
          token: 'ghe-token',
        },
      ],
    },
  });

  const action = createGithubArchiveRepoAction({ config: mockConfig });

  const mockContext = {
    logger: getVoidLogger(),
    logStream: new PassThrough(),
    workspacePath: '/tmp/test',
    output: jest.fn(),
    createTemporaryDirectory: jest.fn(),
    getInitiatorCredentials: jest.fn(),
    checkpoint: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should have the correct action ID', () => {
    expect(action.id).toBe('github:repo:archive');
  });

  it('should archive a repository using owner and repo', async () => {
    const mockOctokit = new Octokit();
    mockOctokit.repos.get.mockResolvedValue({
      data: {
        archived: false,
        html_url: 'https://github.com/test-owner/test-repo',
      },
    });
    mockOctokit.repos.update.mockResolvedValue({});

    await action.handler({
      ...mockContext,
      input: {
        owner: 'test-owner',
        repo: 'test-repo',
      },
    } as any);

    expect(mockOctokit.repos.get).toHaveBeenCalledWith({
      owner: 'test-owner',
      repo: 'test-repo',
    });
    expect(mockOctokit.repos.update).toHaveBeenCalledWith({
      owner: 'test-owner',
      repo: 'test-repo',
      archived: true,
    });
    expect(mockContext.output).toHaveBeenCalledWith('archived', true);
    expect(mockContext.output).toHaveBeenCalledWith(
      'repoUrl',
      'https://github.com/test-owner/test-repo',
    );
  });

  it('should archive a repository using repoUrl', async () => {
    const mockOctokit = new Octokit();
    mockOctokit.repos.get.mockResolvedValue({
      data: {
        archived: false,
        html_url: 'https://github.com/my-org/my-repo',
      },
    });
    mockOctokit.repos.update.mockResolvedValue({});

    await action.handler({
      ...mockContext,
      input: {
        repoUrl: 'github.com?owner=my-org&repo=my-repo',
      },
    } as any);

    expect(mockOctokit.repos.get).toHaveBeenCalledWith({
      owner: 'my-org',
      repo: 'my-repo',
    });
    expect(mockContext.output).toHaveBeenCalledWith('archived', true);
  });

  it('should skip archiving if repository is already archived', async () => {
    const mockOctokit = new Octokit();
    mockOctokit.repos.get.mockResolvedValue({
      data: {
        archived: true,
        html_url: 'https://github.com/test-owner/test-repo',
      },
    });

    await action.handler({
      ...mockContext,
      input: {
        owner: 'test-owner',
        repo: 'test-repo',
      },
    } as any);

    expect(mockOctokit.repos.update).not.toHaveBeenCalled();
    expect(mockContext.output).toHaveBeenCalledWith('archived', true);
  });

  it('should throw error if no credentials configured for host', async () => {
    const noGithubConfig = new ConfigReader({
      integrations: {},
    });
    const actionNoConfig = createGithubArchiveRepoAction({
      config: noGithubConfig,
    });

    await expect(
      actionNoConfig.handler({
        ...mockContext,
        input: {
          owner: 'test-owner',
          repo: 'test-repo',
        },
      } as any),
    ).rejects.toThrow('No GitHub credentials found');
  });

  it('should throw error if neither repoUrl nor owner/repo provided', async () => {
    await expect(
      action.handler({
        ...mockContext,
        input: {},
      } as any),
    ).rejects.toThrow('Either repoUrl or both owner and repo must be provided');
  });

  it('should handle repository not found error', async () => {
    const mockOctokit = new Octokit();
    mockOctokit.repos.get.mockRejectedValue(new Error('Not Found'));

    await expect(
      action.handler({
        ...mockContext,
        input: {
          owner: 'test-owner',
          repo: 'nonexistent-repo',
        },
      } as any),
    ).rejects.toThrow('not found');
  });

  it('should handle insufficient permissions error', async () => {
    const mockOctokit = new Octokit();
    mockOctokit.repos.get.mockResolvedValue({
      data: {
        archived: false,
        html_url: 'https://github.com/test-owner/test-repo',
      },
    });
    mockOctokit.repos.update.mockRejectedValue(
      new Error('Must have admin rights to Repository'),
    );

    await expect(
      action.handler({
        ...mockContext,
        input: {
          owner: 'test-owner',
          repo: 'test-repo',
        },
      } as any),
    ).rejects.toThrow('Insufficient permissions');
  });

  it('should support GitHub Enterprise with custom host', async () => {
    const gheConfig = new ConfigReader({
      integrations: {
        github: [
          {
            host: 'github.mycompany.com',
            token: 'ghe-token',
          },
        ],
      },
    });
    const gheAction = createGithubArchiveRepoAction({ config: gheConfig });

    const mockOctokit = new Octokit();
    mockOctokit.repos.get.mockResolvedValue({
      data: {
        archived: false,
        html_url: 'https://github.mycompany.com/my-org/my-repo',
      },
    });
    mockOctokit.repos.update.mockResolvedValue({});

    await gheAction.handler({
      ...mockContext,
      input: {
        repoUrl: 'github.mycompany.com?owner=my-org&repo=my-repo',
      },
    } as any);

    expect(Octokit).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'https://github.mycompany.com/api/v3',
      }),
    );
  });
});
