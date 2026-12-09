import { Response } from '@playwright/test';
import { Task } from '@stevanfreeborn/screenplay';
import { WebActor } from '@stevanfreeborn/screenplay-playwright';
import { DualPaneSelector } from '../common/controls/dualPaneSelector.js';
import { DeleteDialogTargets } from '../common/dialogs/dialogs.targets.js';
import { OptionTargets } from '../apps/apps.targets.js';
import {
  AppContentSecurityTabTargets,
  EditContentAccessModalTargets,
  PermissionRuleDialogTargets,
} from './contentSecurity.targets.js';

async function saveContentAccessChanges(actor: WebActor): Promise<void> {
  const saveResponse = actor
    .browse()
    .waitForResponse(
      (r: Response) =>
        EditContentAccessModalTargets.editContentAccessPathRegex.test(new URL(r.url()).pathname) &&
        r.request().method() === 'POST'
    );

  await actor.browse().click(EditContentAccessModalTargets.saveButton);

  const response = await saveResponse;
  if (response.status() !== 200) {
    throw new Error(`Saving content access changes failed with status ${response.status()}.`);
  }

  await actor.browse().waitForState(EditContentAccessModalTargets.modal, 'hidden');
}

export type AddPermissionRuleOptions = {
  permissions: ('Read' | 'Update' | 'Delete')[];
  fields?: string[];
  users?: string[];
  groups?: string[];
  roles?: string[];
};

export const ContentSecurityTasks = {
  setPermissionConfiguration:
    (permissionType: 'Public' | 'Private'): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await actor.browse().click(AppContentSecurityTabTargets.editPermissionsLink);
      await actor.browse().click(EditContentAccessModalTargets.permissionConfigurationSelect);
      await actor.browse().click(OptionTargets.byName(permissionType));
      await saveContentAccessChanges(actor);
    },

  addPermissionRule:
    (options: AddPermissionRuleOptions): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await actor.browse().click(AppContentSecurityTabTargets.editPermissionsLink);
      await actor.browse().click(EditContentAccessModalTargets.permissionConfigurationSelect);
      await actor.browse().click(OptionTargets.byName('Private'));
      await actor.browse().click(EditContentAccessModalTargets.addPermissionRuleButton);

      await actor.browse().waitForState(PermissionRuleDialogTargets.modal, 'visible');

      if (options.permissions.includes('Update')) {
        await actor.browse().setChecked(PermissionRuleDialogTargets.updateCheckboxInput, true);
      }

      if (options.permissions.includes('Delete')) {
        await actor.browse().setChecked(PermissionRuleDialogTargets.deleteCheckboxInput, true);
      }

      if (options.fields?.length) {
        await actor.attemptsTo(
          DualPaneSelector.selectOptions(PermissionRuleDialogTargets.fieldsSelector, options.fields)
        );
      }

      if (options.users?.length) {
        await actor.attemptsTo(
          DualPaneSelector.selectOptions(PermissionRuleDialogTargets.usersSelector, options.users)
        );
      }

      if (options.groups?.length) {
        await actor.attemptsTo(
          DualPaneSelector.selectOptions(PermissionRuleDialogTargets.groupsSelector, options.groups)
        );
      }

      if (options.roles?.length) {
        await actor.attemptsTo(
          DualPaneSelector.selectOptions(PermissionRuleDialogTargets.rolesSelector, options.roles)
        );
      }

      await actor.browse().click(PermissionRuleDialogTargets.okButton);
      await actor.browse().waitForState(PermissionRuleDialogTargets.modal, 'hidden');
      await saveContentAccessChanges(actor);
    },

  updatePermissionRule:
    (options: AddPermissionRuleOptions): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await actor.browse().click(AppContentSecurityTabTargets.editPermissionsLink);
      await actor.browse().waitForState(EditContentAccessModalTargets.modal, 'visible');

      await actor.browse().hover(EditContentAccessModalTargets.permissionRuleRow);
      await actor.browse().click(EditContentAccessModalTargets.editPermissionRuleButton);
      await actor.browse().waitForState(PermissionRuleDialogTargets.modal, 'visible');

      await actor.browse().setChecked(PermissionRuleDialogTargets.readCheckbox, options.permissions.includes('Read'));
      await actor
        .browse()
        .setChecked(PermissionRuleDialogTargets.updateCheckboxInput, options.permissions.includes('Update'));
      await actor
        .browse()
        .setChecked(PermissionRuleDialogTargets.deleteCheckboxInput, options.permissions.includes('Delete'));

      if (options.fields?.length) {
        await actor.attemptsTo(
          DualPaneSelector.selectOptions(PermissionRuleDialogTargets.fieldsSelector, options.fields)
        );
      }

      if (options.users?.length) {
        await actor.attemptsTo(
          DualPaneSelector.selectOptions(PermissionRuleDialogTargets.usersSelector, options.users)
        );
      }

      if (options.groups?.length) {
        await actor.attemptsTo(
          DualPaneSelector.selectOptions(PermissionRuleDialogTargets.groupsSelector, options.groups)
        );
      }

      if (options.roles?.length) {
        await actor.attemptsTo(
          DualPaneSelector.selectOptions(PermissionRuleDialogTargets.rolesSelector, options.roles)
        );
      }

      await actor.browse().click(PermissionRuleDialogTargets.okButton);
      await actor.browse().waitForState(PermissionRuleDialogTargets.modal, 'hidden');
      await saveContentAccessChanges(actor);
    },

  deletePermissionRule:
    (): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await actor.browse().click(AppContentSecurityTabTargets.editPermissionsLink);
      await actor.browse().waitForState(EditContentAccessModalTargets.modal, 'visible');

      await actor.browse().hover(EditContentAccessModalTargets.permissionRuleRow);
      await actor.browse().click(EditContentAccessModalTargets.deletePermissionRuleButton);
      await actor.browse().click(DeleteDialogTargets.deleteButton);
      await actor.browse().waitForDetached(DeleteDialogTargets.dialog);

      await saveContentAccessChanges(actor);
    },
};
