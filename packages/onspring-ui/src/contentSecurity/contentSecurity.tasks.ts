import { Response } from '@playwright/test';
import { Task } from '@stevanfreeborn/screenplay';
import { WebActor } from '@stevanfreeborn/screenplay-playwright';
import { DualPaneSelector } from '../common/controls/dualPaneSelector.js';
import { DeleteDialogTargets } from '../common/dialogs/dialogs.targets.js';
import { OptionTargets } from '../apps/apps.targets.js';
import {
  AppContentSecurityTabTargets,
  EditContentAccessModalTargets,
  InheritanceGrantDialogTargets,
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

export type InheritanceGrantPermissionSettings = 'Use Parent Settings' | 'Select Specific Settings';
export type InheritanceGrantPermission = 'Update' | 'Delete';
export type InheritanceGrantApplyTo = 'All Records' | 'Records that match Logic';

export type AddInheritanceGrantOptions = {
  permissionSettings?: InheritanceGrantPermissionSettings;
  referenceField: string;
  permissions?: InheritanceGrantPermission[];
  applyTo?: InheritanceGrantApplyTo;
};

export type UpdateInheritanceGrantOptions = Omit<AddInheritanceGrantOptions, 'referenceField'>;

async function saveInheritanceGrant(actor: WebActor, pathRegex: RegExp): Promise<void> {
  const saveResponse = actor
    .browse()
    .waitForResponse((r: Response) => pathRegex.test(new URL(r.url()).pathname) && r.request().method() === 'POST');

  await actor.browse().click(InheritanceGrantDialogTargets.saveButton);

  const response = await saveResponse;
  if (response.status() !== 200) {
    throw new Error(`Saving the inheritance grant failed with status ${response.status()}.`);
  }

  await actor.browse().waitForState(InheritanceGrantDialogTargets.modal, 'hidden');
}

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

  addInheritanceGrant:
    (options: AddInheritanceGrantOptions): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await actor.browse().click(AppContentSecurityTabTargets.addInheritanceGrantLink);
      await actor.browse().waitForState(InheritanceGrantDialogTargets.modal, 'visible');

      if (options.permissionSettings) {
        await actor.browse().click(InheritanceGrantDialogTargets.permissionSettingsSelect);
        await actor.browse().click(OptionTargets.byName(options.permissionSettings));
      }

      await actor.browse().click(InheritanceGrantDialogTargets.addReferenceButton);
      await actor.browse().waitForState(InheritanceGrantDialogTargets.referenceDropdown, 'visible');
      await actor.browse().click(InheritanceGrantDialogTargets.referenceDropdown);
      await actor.browse().click(OptionTargets.byName(options.referenceField));

      if (options.permissions?.includes('Update')) {
        await actor.browse().setChecked(InheritanceGrantDialogTargets.updateCheckbox, true);
      }

      if (options.permissions?.includes('Delete')) {
        await actor.browse().setChecked(InheritanceGrantDialogTargets.deleteCheckbox, true);
      }

      if (options.applyTo) {
        await actor.browse().click(InheritanceGrantDialogTargets.applyToSelect);
        await actor.browse().click(OptionTargets.byName(options.applyTo));
      }

      await saveInheritanceGrant(actor, InheritanceGrantDialogTargets.addInheritanceGrantPathRegex);
    },

  updateInheritanceGrant:
    (options: UpdateInheritanceGrantOptions): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await actor.browse().hover(AppContentSecurityTabTargets.inheritanceGrantRow);
      await actor.browse().click(AppContentSecurityTabTargets.editInheritanceGrantButton);
      await actor.browse().waitForState(InheritanceGrantDialogTargets.modal, 'visible');

      if (options.permissionSettings) {
        await actor.browse().click(InheritanceGrantDialogTargets.permissionSettingsSelect);
        await actor.browse().click(OptionTargets.byName(options.permissionSettings));
      }

      if (options.permissions) {
        await actor
          .browse()
          .setChecked(InheritanceGrantDialogTargets.updateCheckbox, options.permissions.includes('Update'));
        await actor
          .browse()
          .setChecked(InheritanceGrantDialogTargets.deleteCheckbox, options.permissions.includes('Delete'));
      }

      if (options.applyTo) {
        await actor.browse().click(InheritanceGrantDialogTargets.applyToSelect);
        await actor.browse().click(OptionTargets.byName(options.applyTo));
      }

      await saveInheritanceGrant(actor, InheritanceGrantDialogTargets.editInheritanceGrantPathRegex);
    },

  deleteInheritanceGrant:
    (): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await actor.browse().hover(AppContentSecurityTabTargets.inheritanceGrantRow);
      await actor.browse().click(AppContentSecurityTabTargets.deleteInheritanceGrantButton);

      await actor.browse().waitForState(DeleteDialogTargets.deleteButton, 'visible');

      const deleteResponse = actor
        .browse()
        .waitForResponse(
          (r: Response) =>
            AppContentSecurityTabTargets.deleteInheritanceGrantPathRegex.test(new URL(r.url()).pathname) &&
            r.request().method() === 'POST'
        );

      await actor.browse().click(DeleteDialogTargets.deleteButton);

      const response = await deleteResponse;
      if (response.status() !== 200) {
        throw new Error(`Deleting the inheritance grant failed with status ${response.status()}.`);
      }

      await actor.browse().waitForDetached(DeleteDialogTargets.dialog);
    },
};
