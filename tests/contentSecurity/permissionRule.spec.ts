import { expect } from '@playwright/test';
import { App, AppPermission, Permission, Role, User } from '@stevanfreeborn/onspring-models';
import {
  AppContentSecurityTabTargets,
  AppTasks,
  AuthTasks,
  ContentQuestions,
  ContentRecordTargets,
  ContentSecurityTasks,
  ContentTasks,
  SidebarNavTargets,
  SidebarNavTasks,
} from '@stevanfreeborn/onspring-ui';
import { WebActor } from '@stevanfreeborn/screenplay-playwright';
import { ActorFixture, AppFixture, test as base, RoleFixture, UserFixture } from '../../fixtures';
import { AnnotationType } from '../annotations';

type PermissionRuleTestFixtures = {
  app: App;
  role: Role;
  user: User;
  testUserActor: WebActor;
};

const test = base.extend<PermissionRuleTestFixtures>({
  app: AppFixture.create().build(),
  role: RoleFixture.create()
    .withAppPermissions(({ app }) => [
      new AppPermission({
        appName: app!.name,
        contentRecords: new Permission({ create: true, read: true, update: true, del: true }),
      }),
    ])
    .build(),
  user: UserFixture.create()
    .withRoles(({ role }) => [role.name])
    .build(),
  testUserActor: ActorFixture.forUser().build(),
});

const accessEffectTimeout = 4 * 60_000;
const accessEffectAssertionTimeout = 10_000;

// Content security changes are applied asynchronously on the server and are
// only reflected in a user's session when that session is established.
// Retry with a fresh login until the expected access state is observed.
async function verifyAccessAsUser(actor: WebActor, user: User, verify: () => Promise<void>): Promise<void> {
  await expect(async () => {
    if (await actor.browse().isVisible(SidebarNavTargets.userImage)) {
      await actor.attemptsTo(SidebarNavTasks.logout());
    }
    await actor.attemptsTo(AuthTasks.login(user.username, user.password));
    await verify();
  }).toPass({ intervals: [2_000], timeout: accessEffectTimeout });
}

test.describe('permission rule', () => {
  test.beforeEach(async ({ app, sysAdminActor }) => {
    await sysAdminActor.attemptsTo(AppTasks.gotoApp(app.id), AppTasks.updateConcurrentEditAlert(false));
  });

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

  test('Create a permission rule from the Content Security tab of an app', async ({
    app,
    sysAdminActor,
    testUserActor,
    user,
  }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-260',
    });

    let recordId: number;

    await test.step('Create a content record as system administrator', async () => {
      await sysAdminActor.attemptsTo(ContentTasks.gotoAdd(app.id), ContentTasks.saveRecord());
      recordId = await sysAdminActor.asks(ContentQuestions.currentRecordId());
    });

    await test.step('Navigate to the content security tab', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Public');
    });

    await test.step('Create the permission rule', async () => {
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.addPermissionRule({
          permissions: ['Read'],
          users: [user.fullName],
        })
      );
    });

    await test.step('Verify the permission rule was created', async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Private');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).isVisible();
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('Read');
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText(user.fullName);
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('All Records');
    });

    await test.step('Verify the permission rule takes effect for the end user', async () => {
      await verifyAccessAsUser(testUserActor, user, async () => {
        await testUserActor.attemptsTo(ContentTasks.gotoView(app.id, recordId));
        await testUserActor
          .browse()
          .check(ContentRecordTargets.notFoundMessage)
          .isHidden({ timeout: accessEffectAssertionTimeout });

        await testUserActor.attemptsTo(ContentTasks.gotoEdit(app.id, recordId));
        await testUserActor
          .browse()
          .check(ContentRecordTargets.notFoundMessage)
          .isVisible({ timeout: accessEffectAssertionTimeout });
      });
    });
  });

  test('Update a permission rule from the Content Security tab of an app', async ({
    app,
    sysAdminActor,
    testUserActor,
    user,
  }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-261',
    });

    let recordId: number;

    await test.step('Create a content record as system administrator', async () => {
      await sysAdminActor.attemptsTo(ContentTasks.gotoAdd(app.id), ContentTasks.saveRecord());
      recordId = await sysAdminActor.asks(ContentQuestions.currentRecordId());
    });

    await test.step('Navigate to the content security tab and add a permission rule to update', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.addPermissionRule({
          permissions: ['Read', 'Update'],
          users: [user.fullName],
        })
      );
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('Update');
    });

    await test.step('Verify the permission rule grants update access to the end user', async () => {
      await verifyAccessAsUser(testUserActor, user, async () => {
        await testUserActor.attemptsTo(ContentTasks.gotoEdit(app.id, recordId));
        await testUserActor
          .browse()
          .check(ContentRecordTargets.notFoundMessage)
          .isHidden({ timeout: accessEffectAssertionTimeout });
        await testUserActor.browse().checkPage().hasUrl(ContentRecordTargets.editPathRegex);
      });
    });

    await test.step('Update the permission rule', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.updatePermissionRule({
          permissions: ['Read'],
        })
      );
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).isVisible();
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).containsText('Read');
    });

    await test.step('Verify the updated permission rule takes effect for the end user', async () => {
      await verifyAccessAsUser(testUserActor, user, async () => {
        await testUserActor.attemptsTo(ContentTasks.gotoView(app.id, recordId));
        await testUserActor
          .browse()
          .check(ContentRecordTargets.notFoundMessage)
          .isHidden({ timeout: accessEffectAssertionTimeout });

        await testUserActor.attemptsTo(ContentTasks.gotoEdit(app.id, recordId));
        await testUserActor
          .browse()
          .check(ContentRecordTargets.notFoundMessage)
          .isVisible({ timeout: accessEffectAssertionTimeout });
      });
    });
  });

  test("Delete a permission rule from an app's Content Security tab", async ({
    app,
    sysAdminActor,
    testUserActor,
    user,
  }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-262',
    });

    let recordId: number;

    await test.step('Create a content record as system administrator', async () => {
      await sysAdminActor.attemptsTo(ContentTasks.gotoAdd(app.id), ContentTasks.saveRecord());
      recordId = await sysAdminActor.asks(ContentQuestions.currentRecordId());
    });

    await test.step('Navigate to the content security tab and add a permission rule to delete', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.addPermissionRule({
          permissions: ['Read'],
          users: [user.fullName],
        })
      );
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).isVisible();
    });

    await test.step('Verify the permission rule grants access to the end user', async () => {
      await verifyAccessAsUser(testUserActor, user, async () => {
        await testUserActor.attemptsTo(ContentTasks.gotoView(app.id, recordId));
        await testUserActor
          .browse()
          .check(ContentRecordTargets.notFoundMessage)
          .isHidden({ timeout: accessEffectAssertionTimeout });

        await testUserActor.attemptsTo(ContentTasks.gotoEdit(app.id, recordId));
        await testUserActor
          .browse()
          .check(ContentRecordTargets.notFoundMessage)
          .isVisible({ timeout: accessEffectAssertionTimeout });
      });
    });

    await test.step('Delete the permission rule', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.attemptsTo(ContentSecurityTasks.deletePermissionRule());
    });

    await test.step('Verify the permission rule was deleted', async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionRuleRow).isHidden();
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.permissionConfiguration).hasText('Private');
    });

    await test.step('Verify deleting the permission rule revokes access for the end user', async () => {
      await verifyAccessAsUser(testUserActor, user, async () => {
        await testUserActor.attemptsTo(ContentTasks.gotoView(app.id, recordId));
        await testUserActor
          .browse()
          .check(ContentRecordTargets.notFoundMessage)
          .isVisible({ timeout: accessEffectAssertionTimeout });
      });
    });
  });
});
