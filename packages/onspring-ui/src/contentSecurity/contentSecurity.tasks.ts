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
      await actor.browse().click(EditContentAccessModalTargets.saveButton);
      await actor.browse().waitForState(EditContentAccessModalTargets.modal, 'hidden');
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
        await actor.browse().click(PermissionRuleDialogTargets.updateCheckbox);
      }

      if (options.permissions.includes('Delete')) {
        await actor.browse().click(PermissionRuleDialogTargets.deleteCheckbox);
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
      await actor.browse().click(EditContentAccessModalTargets.saveButton);
      await actor.browse().waitForState(EditContentAccessModalTargets.modal, 'hidden');
    },

  updatePermissionRule:
    (options: AddPermissionRuleOptions): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await actor.browse().click(AppContentSecurityTabTargets.editPermissionsLink);
      await actor.browse().waitForState(EditContentAccessModalTargets.modal, 'visible');

      await actor.browse().hover(EditContentAccessModalTargets.permissionRuleRow);
      await actor.browse().click(EditContentAccessModalTargets.editPermissionRuleButton);
      await actor.browse().waitForState(PermissionRuleDialogTargets.modal, 'visible');

      const readChecked = await actor.browse().isChecked(PermissionRuleDialogTargets.readCheckbox);
      if (readChecked !== options.permissions.includes('Read')) {
        await actor.browse().click(PermissionRuleDialogTargets.readCheckbox);
      }

      const updateChecked = await actor.browse().isChecked(PermissionRuleDialogTargets.updateCheckboxInput);
      if (updateChecked !== options.permissions.includes('Update')) {
        await actor.browse().click(PermissionRuleDialogTargets.updateCheckbox);
      }

      const deleteChecked = await actor.browse().isChecked(PermissionRuleDialogTargets.deleteCheckboxInput);
      if (deleteChecked !== options.permissions.includes('Delete')) {
        await actor.browse().click(PermissionRuleDialogTargets.deleteCheckbox);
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
      await actor.browse().click(EditContentAccessModalTargets.saveButton);
      await actor.browse().waitForState(EditContentAccessModalTargets.modal, 'hidden');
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

      await actor.browse().click(EditContentAccessModalTargets.saveButton);
      await actor.browse().waitForState(EditContentAccessModalTargets.modal, 'hidden');
    },
};
