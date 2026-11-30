import { Response } from '@playwright/test';
import { FormattedTextBlock, LayoutItemPermission, SectionLabel } from '@stevanfreeborn/onspring-models';
import { Task } from '@stevanfreeborn/screenplay';
import { Retry, Target, WebActor } from '@stevanfreeborn/screenplay-playwright';
import { AppLayoutTabTargets } from '../apps/apps.targets.js';
import { DualPaneSelector } from '../common/controls/dualPaneSelector.js';
import { FieldTargets } from '../fields/fields.targets.js';
import { FieldTasks } from '../fields/fields.tasks.js';
import { LayoutObjectTargets } from './layoutObjects.targets.js';

export type LayoutObjectModel = FormattedTextBlock | SectionLabel;
export type LayoutObjectType = 'Formatted Text Block' | 'Section Label';

async function fillLayoutObjectGeneralTab(actor: WebActor, item: LayoutObjectModel): Promise<void> {
  const modal = LayoutObjectTargets.modal;
  await actor.browse().waitForState(modal.nameInput, 'visible');
  await actor.browse().fill(modal.nameInput, item.name);

  const content = item instanceof FormattedTextBlock ? item.formattedText : item.text;
  await actor.browse().fill(modal.contentEditor, content);
}

async function setLayoutObjectSecurityPermissions(actor: WebActor, permissions: LayoutItemPermission[]): Promise<void> {
  const modal = LayoutObjectTargets.modal;
  await actor.browse().waitForState(modal.securityTabButton, 'visible');
  await actor.browse().click(modal.securityTabButton);

  if (permissions.length > 0) {
    await actor.browse().click(modal.securityViewSelect);
    await actor.browse().click(modal.securityOption('Private by Role'));

    const readRoles = permissions.filter(permission => permission.read).map(permission => permission.roleName);
    if (readRoles.length > 0) {
      await actor.attemptsTo(DualPaneSelector.selectOptions(modal.roleSelector, readRoles));
    }
    return;
  }

  await actor.browse().click(modal.securityViewSelect);
  await actor.browse().click(modal.securityOption('Public'));
}

async function saveLayoutObjectModal(actor: WebActor, waitForGridRefresh: boolean = false): Promise<void> {
  const saveResponse = actor
    .browse()
    .waitForResponse((r: Response) => LayoutObjectTargets.addOrEditPathRegex.test(r.url()) && r.status() === 200);
  const gridRefreshResponse = waitForGridRefresh
    ? actor
        .browse()
        .waitForResponse(
          (r: Response) =>
            AppLayoutTabTargets.getLayoutItemPathRegex.test(r.url()) &&
            r.request().method() === 'POST' &&
            r.status() === 200,
          { timeout: 240_000 }
        )
    : undefined;
  await Promise.all([
    actor.browse().click(LayoutObjectTargets.modal.saveButton),
    saveResponse,
    ...(gridRefreshResponse ? [gridRefreshResponse] : []),
  ]);
  if (waitForGridRefresh) {
    await actor.browse().waitForState(AppLayoutTabTargets.fieldsAndObjectsGridLoadingMask, 'hidden');
  }
}

async function openMenuIfNeeded(actor: WebActor, triggerButton: Target, menu?: Target): Promise<void> {
  if (!menu) {
    await actor.browse().click(triggerButton);
    return;
  }

  await Retry.until<WebActor>(
    async a => {
      if (!(await a.browse().isVisible(menu))) {
        await a.browse().click(triggerButton);
      }
      await a.browse().waitForState(menu, 'visible', { timeout: 2_000 });
    },
    { intervals: [500, 1_000], timeout: 30_000 }
  )(actor);
}

async function saveCopiedLayoutObjectModal(
  actor: WebActor,
  expectedCopyName: string,
  options?: { timeout?: number; waitForGridRefresh?: boolean }
): Promise<void> {
  const nameInput = LayoutObjectTargets.modal.nameInput;
  await actor
    .browse()
    .waitForState(nameInput, 'visible', options?.timeout !== undefined ? { timeout: options.timeout } : undefined);
  await actor.browse().check(nameInput).hasValue(expectedCopyName);
  await saveLayoutObjectModal(actor, options?.waitForGridRefresh ?? false);
}

async function ensureDesignerObjectsTabSelected(actor: WebActor): Promise<void> {
  const designer = AppLayoutTabTargets.designer;
  await Retry.until<WebActor>(
    async a => {
      if (!(await a.browse().isVisible(designer.addObjectButton))) {
        await a.browse().click(designer.objectsTabButton);
      }
      await a.browse().waitForState(designer.addObjectButton, 'visible', { timeout: 2_000 });
    },
    { intervals: [500, 1_000], timeout: 30_000 }
  )(actor);
}

async function openAndSaveNewLayoutObject(
  actor: WebActor,
  triggerButton: Target,
  menuOption: Target,
  item: LayoutObjectModel,
  waitForGridRefresh: boolean,
  menu?: Target
): Promise<void> {
  await openMenuIfNeeded(actor, triggerButton, menu);
  await actor.browse().click(menuOption);

  const addItemResponse = actor
    .browse()
    .waitForResponse((r: Response) => FieldTargets.addItemPathRegex.test(r.url()) && r.status() === 200);
  await actor.browse().click(FieldTargets.addLayoutItemDialog.continueButton);
  await addItemResponse;

  await fillLayoutObjectGeneralTab(actor, item);
  await setLayoutObjectSecurityPermissions(actor, item.permissions);
  await saveLayoutObjectModal(actor, waitForGridRefresh);
}

async function copyViaAddDialogAndSave(
  actor: WebActor,
  triggerButton: Target,
  menuOption: Target,
  sourceObjectName: string,
  expectedCopyName: string,
  waitForGridRefresh: boolean,
  menu?: Target
): Promise<void> {
  await openMenuIfNeeded(actor, triggerButton, menu);
  await actor.browse().click(menuOption);
  await actor.browse().click(FieldTargets.addLayoutItemDialog.copyFromRadioButton);
  await actor.browse().click(FieldTargets.addLayoutItemDialog.copyFromDropdown);
  await actor.browse().click(FieldTargets.addLayoutItemDialog.copyFromOption(sourceObjectName));
  await actor.browse().click(FieldTargets.addLayoutItemDialog.continueButton);

  await saveCopiedLayoutObjectModal(actor, expectedCopyName, { waitForGridRefresh });
}

export const LayoutObjectTasks = {
  addFromGrid:
    (item: LayoutObjectModel): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await openAndSaveNewLayoutObject(
        actor,
        FieldTargets.addFieldButton,
        FieldTargets.addLayoutItemMenuOption(item.type),
        item,
        true
      );
    },

  addFromLayoutDesigner:
    (item: LayoutObjectModel): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      const designer = AppLayoutTabTargets.designer;
      await ensureDesignerObjectsTabSelected(actor);
      await openAndSaveNewLayoutObject(
        actor,
        designer.addObjectButton,
        designer.addObjectMenuOption(item.type),
        item,
        false,
        designer.addObjectMenu
      );
      await actor.browse().waitForState(designer.objectFromBank(item.name), 'visible');
    },

  copyFromGridRow:
    (sourceObjectName: string, expectedCopyName: string, options?: { timeout?: number }): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await actor.browse().hover(FieldTargets.rowByName(sourceObjectName));
      await actor.browse().click(FieldTargets.copyButtonInRow(sourceObjectName));

      await saveCopiedLayoutObjectModal(actor, expectedCopyName, { ...options, waitForGridRefresh: true });
    },

  copyFromAddFieldButton:
    (itemType: LayoutObjectType, sourceObjectName: string, expectedCopyName: string): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await copyViaAddDialogAndSave(
        actor,
        FieldTargets.addFieldButton,
        FieldTargets.addLayoutItemMenuOption(itemType),
        sourceObjectName,
        expectedCopyName,
        true
      );
    },

  copyFromLayoutDesigner:
    (itemType: LayoutObjectType, sourceObjectName: string, expectedCopyName: string): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      const designer = AppLayoutTabTargets.designer;
      await ensureDesignerObjectsTabSelected(actor);
      await copyViaAddDialogAndSave(
        actor,
        designer.addObjectButton,
        designer.addObjectMenuOption(itemType),
        sourceObjectName,
        expectedCopyName,
        false,
        designer.addObjectMenu
      );
    },

  updateNameFromGrid:
    (currentObjectName: string, updatedObjectName: string): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await actor.browse().hover(FieldTargets.rowByName(currentObjectName));
      await actor.browse().click(FieldTargets.editButtonInRow(currentObjectName));

      const nameInput = LayoutObjectTargets.modal.nameInput;
      await actor.browse().waitForState(nameInput, 'visible');
      await actor.browse().fill(nameInput, updatedObjectName);
      await saveLayoutObjectModal(actor, true);
    },

  updatePermissionsFromGrid:
    (objectName: string, permissions: LayoutItemPermission[]): Task<WebActor> =>
    async (actor: WebActor): Promise<void> => {
      await actor.browse().hover(FieldTargets.rowByName(objectName));
      await actor.browse().click(FieldTargets.editButtonInRow(objectName));

      await setLayoutObjectSecurityPermissions(actor, permissions);
      await saveLayoutObjectModal(actor, true);
    },

  deleteFromGrid: (objectName: string): Task<WebActor> => FieldTasks.deleteFromGrid(objectName),
};
