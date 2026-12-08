import { App } from '@stevanfreeborn/onspring-models';
import { AppContentSecurityTabTargets, AppTasks, ContentSecurityTasks } from '@stevanfreeborn/onspring-ui';
import { AppFixture, test as base } from '../../fixtures';
import { AnnotationType } from '../annotations';

const test = base.extend<{ app: App }>({
  app: AppFixture.create().build(),
});

test.describe('permission rule', () => {
  test("Set an app's Permission Configuration to Private", async ({ app, sysAdminActor }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-258',
    });

    await test.step('Navigate to the content security tab', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Public');
    });

    await test.step("Set the app's permission configuration to private", async () => {
      await sysAdminActor.attemptsTo(ContentSecurityTasks.setPermissionConfiguration('Private'));
    });

    await test.step("Verify the app's permission configuration was set to private", async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Private');
    });
  });

  test("Set an app's Permission Configuration to Public", async ({ app, sysAdminActor }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-259',
    });

    await test.step('Navigate to the content security tab', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Public');
    });

    await test.step("Set the app's permission configuration to private", async () => {
      await sysAdminActor.attemptsTo(ContentSecurityTasks.setPermissionConfiguration('Private'));
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Private');
    });

    await test.step("Set the app's permission configuration to public", async () => {
      await sysAdminActor.attemptsTo(ContentSecurityTasks.setPermissionConfiguration('Public'));
    });

    await test.step("Verify the app's permission configuration was set to public", async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Public');
    });
  });

  test('Create a permission rule from the Content Security tab of an app', async ({ app, sysAdminActor }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-260',
    });

    await test.step('Navigate to the content security tab', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Public');
    });

    await test.step('Create the permission rule', async () => {
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.addPermissionRule({
          permissions: ['Read', 'Update'],
          fields: ['Created By'],
        })
      );
    });

    await test.step('Verify the permission rule was created', async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Private');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).isVisible();
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('Read');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('Update');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('Created By');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('All Records');
    });
  });

  test('Update a permission rule from the Content Security tab of an app', async ({ app, sysAdminActor }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-261',
    });

    await test.step('Navigate to the content security tab and add a permission rule to update', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.addPermissionRule({
          permissions: ['Read', 'Update'],
          fields: ['Created By'],
        })
      );
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('Update');
    });

    await test.step('Update the permission rule', async () => {
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.updatePermissionRule({
          permissions: ['Read', 'Delete'],
          fields: ['Created By'],
        })
      );
    });

    await test.step('Verify the permission rule was updated', async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).isVisible();
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('Read');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('Delete');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('Created By');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('All Records');
    });
  });

  test("Delete a permission rule from an app's Content Security tab", async ({ app, sysAdminActor }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-262',
    });

    await test.step('Navigate to the content security tab and add a permission rule to delete', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.addPermissionRule({
          permissions: ['Read', 'Update'],
          fields: ['Created By'],
        })
      );
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).isVisible();
    });

    await test.step('Delete the permission rule', async () => {
      await sysAdminActor.attemptsTo(ContentSecurityTasks.deletePermissionRule());
    });

    await test.step('Verify the permission rule was deleted', async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).isHidden();
    });
  });
});
