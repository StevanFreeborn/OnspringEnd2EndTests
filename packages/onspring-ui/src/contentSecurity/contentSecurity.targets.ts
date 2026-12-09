import { Page } from '@playwright/test';

function createSettingSelector(settingName: string) {
  return `td:nth-match(td:has-text("${settingName}") + td, 1)`;
}

export const AppContentSecurityTabTargets = {
  permissionConfiguration: (page: Page) => page.locator(createSettingSelector('Permission Configuration')),
  editPermissionsLink: (page: Page) => page.locator('a[data-dialog-name="EditContentAccess"]'),
  permissionRulesGrid: (page: Page) => page.locator('#grid-content-access'),
  permissionRuleRow: (page: Page) =>
    page
      .locator('#grid-content-access tbody tr[role="row"]')
      .filter({ hasNot: page.locator('.k-no-data') })
      .first(),
  addInheritanceGrantLink: (page: Page) => page.locator('a[data-dialog-name="AddNewInheritanceGrant"]'),
  inheritanceGrantsGrid: (page: Page) => page.locator('#grid-inheritance-grants'),
  inheritanceGrantRow: (page: Page) =>
    page
      .locator('#grid-inheritance-grants tbody tr[role="row"]')
      .filter({ hasNot: page.locator('.k-no-data') })
      .first(),
  editInheritanceGrantButton: (page: Page) =>
    AppContentSecurityTabTargets.inheritanceGrantRow(page).getByTitle('Edit Inheritance Grant'),
  deleteInheritanceGrantButton: (page: Page) =>
    AppContentSecurityTabTargets.inheritanceGrantRow(page).getByTitle('Delete Inheritance Grant'),
  noInheritanceGrantsConfigured: (page: Page) => page.locator('#no-grants-configured'),
  deleteInheritanceGrantPathRegex: /\/Admin\/App\/\d+\/DeleteInheritanceGrant$/,
};

export const EditContentAccessModalTargets = {
  modal: (page: Page) => page.getByRole('dialog', { name: /content security/i }),
  permissionConfigurationSelect: (page: Page) =>
    page.getByRole('dialog', { name: /content security/i }).locator('[aria-labelledby="AccessType_label"]'),
  addPermissionRuleButton: (page: Page) =>
    page.getByRole('dialog', { name: /content security/i }).getByRole('button', { name: 'Add Permission Rule' }),
  permissionRulesGrid: (page: Page) =>
    page.getByRole('dialog', { name: /content security/i }).locator('#content-access-grid'),
  permissionRuleRow: (page: Page) =>
    page
      .getByRole('dialog', { name: /content security/i })
      .locator('#content-access-grid tbody tr[role="row"]')
      .filter({ hasNot: page.locator('.k-no-data') })
      .first(),
  editPermissionRuleButton: (page: Page) =>
    page
      .getByRole('dialog', { name: /content security/i })
      .locator('#content-access-grid tbody tr[role="row"]')
      .filter({ hasNot: page.locator('.k-no-data') })
      .first()
      .getByTitle('Edit Permission Rule'),
  deletePermissionRuleButton: (page: Page) =>
    page
      .getByRole('dialog', { name: /content security/i })
      .locator('#content-access-grid tbody tr[role="row"]')
      .filter({ hasNot: page.locator('.k-no-data') })
      .first()
      .getByTitle('Delete Permission Rule'),
  saveButton: (page: Page) =>
    page.getByRole('dialog', { name: /content security/i }).getByRole('button', { name: 'Save' }),
  editContentAccessPathRegex: /\/Admin\/App\/\d+\/EditContentAccess$/,
};

export const PermissionRuleDialogTargets = {
  modal: (page: Page) => page.getByRole('dialog', { name: /add permission rule|edit permission rule/i }),
  readCheckbox: (page: Page) =>
    page.getByRole('dialog', { name: /add permission rule|edit permission rule/i }).locator('#chkRead'),
  updateCheckbox: (page: Page) =>
    page.getByRole('dialog', { name: /add permission rule|edit permission rule/i }).locator('label.checkbox', {
      hasText: 'Update',
    }),
  updateCheckboxInput: (page: Page) =>
    page
      .getByRole('dialog', { name: /add permission rule|edit permission rule/i })
      .locator('label.checkbox', { hasText: 'Update' })
      .locator('input[type="checkbox"]'),
  deleteCheckbox: (page: Page) =>
    page.getByRole('dialog', { name: /add permission rule|edit permission rule/i }).locator('label.checkbox', {
      hasText: 'Delete',
    }),
  deleteCheckboxInput: (page: Page) =>
    page
      .getByRole('dialog', { name: /add permission rule|edit permission rule/i })
      .locator('label.checkbox', { hasText: 'Delete' })
      .locator('input[type="checkbox"]'),
  fieldsSelector: (page: Page) =>
    page
      .getByRole('dialog', { name: /add permission rule|edit permission rule/i })
      .locator('.label:has-text("Fields") + .data .onx-selector'),
  usersSelector: (page: Page) =>
    page
      .getByRole('dialog', { name: /add permission rule|edit permission rule/i })
      .locator('.label:has-text("Users") + .data .onx-selector'),
  groupsSelector: (page: Page) =>
    page
      .getByRole('dialog', { name: /add permission rule|edit permission rule/i })
      .locator('.label:has-text("Groups") + .data .onx-selector'),
  rolesSelector: (page: Page) =>
    page
      .getByRole('dialog', { name: /add permission rule|edit permission rule/i })
      .locator('.label:has-text("Roles") + .data .onx-selector'),
  applyToSelect: (page: Page) =>
    page
      .getByRole('dialog', { name: /add permission rule|edit permission rule/i })
      .locator('[aria-labelledby="AppliesTo_label"]'),
  okButton: (page: Page) =>
    page.getByRole('dialog', { name: /add permission rule|edit permission rule/i }).getByRole('button', {
      name: 'OK',
      exact: true,
    }),
  cancelButton: (page: Page) =>
    page
      .getByRole('dialog', { name: /add permission rule|edit permission rule/i })
      .getByRole('button', { name: 'Cancel' }),
};

const inheritanceGrantDialogName = /add inheritance grant|edit inheritance grant/i;

export const InheritanceGrantDialogTargets = {
  modal: (page: Page) => page.getByRole('dialog', { name: inheritanceGrantDialogName }),
  permissionSettingsSelect: (page: Page) =>
    page.getByRole('dialog', { name: inheritanceGrantDialogName }).getByRole('listbox', { name: 'Permissions' }),
  addReferenceButton: (page: Page) =>
    page.getByRole('dialog', { name: inheritanceGrantDialogName }).getByRole('button', { name: 'Add Reference' }),
  grantedToContainer: (page: Page) =>
    page.getByRole('dialog', { name: inheritanceGrantDialogName }).locator('#granted-to-container'),
  referenceDropdown: (page: Page) =>
    page
      .getByRole('dialog', { name: inheritanceGrantDialogName })
      .locator('#granted-to-container td[data-field="fieldConfigId"] .k-dropdown-wrap')
      .first(),
  updateCheckbox: (page: Page) =>
    page
      .getByRole('dialog', { name: inheritanceGrantDialogName })
      .locator('#granted-to-container input[data-update]')
      .first(),
  deleteCheckbox: (page: Page) =>
    page
      .getByRole('dialog', { name: inheritanceGrantDialogName })
      .locator('#granted-to-container input[data-delete]')
      .first(),
  applyToSelect: (page: Page) =>
    page.getByRole('dialog', { name: inheritanceGrantDialogName }).getByRole('listbox', { name: 'Apply To' }),
  saveButton: (page: Page) =>
    page.getByRole('dialog', { name: inheritanceGrantDialogName }).getByRole('button', { name: 'Save', exact: true }),
  cancelButton: (page: Page) =>
    page.getByRole('dialog', { name: inheritanceGrantDialogName }).getByRole('button', { name: 'Cancel' }),
  addInheritanceGrantPathRegex: /\/Admin\/App\/\d+\/AddInheritanceGrant$/,
  editInheritanceGrantPathRegex: /\/Admin\/App\/\d+\/EditInheritanceGrant$/,
};
