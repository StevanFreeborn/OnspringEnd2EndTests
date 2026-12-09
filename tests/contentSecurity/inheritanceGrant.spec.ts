import { App, FakeDataFactory, ReferenceField } from '@stevanfreeborn/onspring-models';
import { AppContentSecurityTabTargets, AppTasks, ContentSecurityTasks, FieldTasks } from '@stevanfreeborn/onspring-ui';
import { AppFixture, test as base } from '../../fixtures';
import { AnnotationType } from '../annotations';

type InheritanceGrantTestFixtures = {
  app: App;
  referencedApp: App;
};

const test = base.extend<InheritanceGrantTestFixtures>({
  app: AppFixture.create().build(),
  referencedApp: AppFixture.create().build(),
});

test.describe('inheritance grant', () => {
  test("Add an inheritance grant from an app's Content Security tab", async ({ app, referencedApp, sysAdminActor }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-263',
    });

    const referenceField = new ReferenceField({
      name: FakeDataFactory.createFakeFieldName(),
      reference: referencedApp.name,
    });

    await test.step('Create a reference field to the related app', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppLayoutTab(app.id));
      await sysAdminActor.attemptsTo(FieldTasks.addFromGrid(referenceField));
    });

    await test.step('Navigate to the content security tab', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Public');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.noInheritanceGrantsConfigured).isVisible();
    });

    await test.step('Set the permission configuration to private', async () => {
      await sysAdminActor.attemptsTo(ContentSecurityTasks.setPermissionConfiguration('Private'));
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Private');
    });

    await test.step('Add the inheritance grant', async () => {
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.addInheritanceGrant({
          permissionSettings: 'Select Specific Settings',
          referenceField: referenceField.name,
          permissions: ['Update'],
          applyTo: 'All Records',
        })
      );
    });

    await test.step('Verify the inheritance grant was created', async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).isVisible();
      await sysAdminActor
        .browse()
        .check(AppContentSecurityTabTargets.inheritanceGrantRow)
        .containsText(referenceField.name);
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).containsText('Read');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).containsText('Update');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).containsText('All Records');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.noInheritanceGrantsConfigured).isHidden();
    });

    await test.step('Verify the related app permission configuration is private', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(referencedApp.id));
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Private');
    });
  });

  test("Update an inheritance grant from an app's Content Security tab", async ({
    app,
    referencedApp,
    sysAdminActor,
  }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-264',
    });

    const referenceField = new ReferenceField({
      name: FakeDataFactory.createFakeFieldName(),
      reference: referencedApp.name,
    });

    await test.step('Create a reference field to the related app', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppLayoutTab(app.id));
      await sysAdminActor.attemptsTo(FieldTasks.addFromGrid(referenceField));
    });

    await test.step('Add an inheritance grant to update', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.attemptsTo(ContentSecurityTasks.setPermissionConfiguration('Private'));
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.addInheritanceGrant({
          permissionSettings: 'Select Specific Settings',
          referenceField: referenceField.name,
          permissions: ['Update'],
          applyTo: 'All Records',
        })
      );
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).containsText('Update');
    });

    await test.step('Update the inheritance grant to also grant delete access', async () => {
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.updateInheritanceGrant({
          permissions: ['Update', 'Delete'],
        })
      );
    });

    await test.step('Verify the inheritance grant was updated', async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).isVisible();
      await sysAdminActor
        .browse()
        .check(AppContentSecurityTabTargets.inheritanceGrantRow)
        .containsText(referenceField.name);
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).containsText('Update');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).containsText('Delete');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).containsText('All Records');
    });
  });

  test("Delete an inheritance grant from an app's Content Security tab", async ({
    app,
    referencedApp,
    sysAdminActor,
  }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-265',
    });

    const referenceField = new ReferenceField({
      name: FakeDataFactory.createFakeFieldName(),
      reference: referencedApp.name,
    });

    await test.step('Create a reference field to the related app', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppLayoutTab(app.id));
      await sysAdminActor.attemptsTo(FieldTasks.addFromGrid(referenceField));
    });

    await test.step('Add an inheritance grant to delete', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.attemptsTo(ContentSecurityTasks.setPermissionConfiguration('Private'));
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.addInheritanceGrant({
          permissionSettings: 'Select Specific Settings',
          referenceField: referenceField.name,
          permissions: ['Update'],
          applyTo: 'All Records',
        })
      );
      await sysAdminActor
        .browse()
        .check(AppContentSecurityTabTargets.inheritanceGrantRow)
        .containsText(referenceField.name);
    });

    await test.step('Delete the inheritance grant', async () => {
      await sysAdminActor.attemptsTo(ContentSecurityTasks.deleteInheritanceGrant());
    });

    await test.step('Verify the inheritance grant was deleted', async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).isHidden();
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.noInheritanceGrantsConfigured).isVisible();
    });
  });
});
