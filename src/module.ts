import {
  coreServices,
  createBackendModule,
} from '@backstage/backend-plugin-api';
import { scaffolderActionsExtensionPoint } from '@backstage/plugin-scaffolder-node/alpha';
import { createGithubArchiveRepoAction } from './actions/archiveGithubRepo';

/**
 * Backend module that registers the github:repo:archive scaffolder action.
 *
 * @public
 */
export const scaffolderModuleGithubArchiveRepo = createBackendModule({
  pluginId: 'scaffolder',
  moduleId: 'github-archive-repo',
  register(reg) {
    reg.registerInit({
      deps: {
        scaffolder: scaffolderActionsExtensionPoint,
        config: coreServices.rootConfig,
        logger: coreServices.logger,
      },
      async init({ scaffolder, config, logger }) {
        logger.info('Registering github:repo:archive scaffolder action');
        scaffolder.addActions(createGithubArchiveRepoAction({ config }));
      },
    });
  },
});
