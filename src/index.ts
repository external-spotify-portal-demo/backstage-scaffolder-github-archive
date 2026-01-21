/**
 * Backstage scaffolder module for archiving GitHub repositories.
 *
 * @packageDocumentation
 */

export { scaffolderModuleGithubArchiveRepo as default } from './module';
export {
  createGithubArchiveRepoAction,
  type CreateGithubArchiveRepoActionOptions,
} from './actions/archiveGithubRepo';

