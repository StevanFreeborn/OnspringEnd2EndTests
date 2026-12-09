import {
  App,
  AppPermission,
  FakeDataFactory,
  Permission,
  ReferenceField,
  Role,
  User,
} from '@stevanfreeborn/onspring-models';
import {
  AppContentSecurityTabTargets,
  AppTasks,
  ContentQuestions,
  ContentRecordTargets,
  ContentSecurityTasks,
  ContentTasks,
  FieldTasks,
} from '@stevanfreeborn/onspring-ui';
import { Retry, WebActor } from '@stevanfreeborn/screenplay-playwright';
import { ActorFixture, AppFixture, test as base, RoleFixture, UserFixture } from '../../fixtures';
import { AnnotationType } from '../annotations';

type InheritanceGrantTestFixtures = {
  app: App;
  referencedApp: App;
  role: Role;
  user: User;
  testUserActor: WebActor;
};

const test = base.extend<InheritanceGrantTestFixtures>({
  app: AppFixture.create().build(),
  referencedApp: AppFixture.create().build(),
  role: async ({ sysAdminActor, app, referencedApp }, use) => {
    const roleFixture = RoleFixture.create()
      .withAppPermissions([
        new AppPermission({
          appName: app.name,
          contentRecords: new Permission({ read: true }),
        }),
        new AppPermission({
          appName: referencedApp.name,
          contentRecords: new Permission({ read: true, update: true }),
        }),
      ])
      .build();

    await roleFixture({ sysAdminActor }, use);
  },
  user: UserFixture.create()
    .withRoles(({ role }) => [role.name])
    .build(),
  testUserActor: ActorFixture.forUser().build(),
});

test.describe('inheritance grant', () => {
  test.slow();

  test("Add an inheritance grant from an app's Content Security tab", async ({
    app,
    referencedApp,
    sysAdminActor,
    testUserActor,
    user,
  }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-263',
    });

    const referenceField = new ReferenceField({
      name: FakeDataFactory.createFakeFieldName(),
      reference: referencedApp.name,
    });

    let referencedRecordId: number;
    let unreferencedRecordId: number;

    await test.step('Create a reference field to the related app and add it to the layout', async () => {
      await addReferenceFieldToApp(sysAdminActor, app, referenceField);
    });

    await test.step('Create content records in the related app', async () => {
      referencedRecordId = await createRecord(sysAdminActor, referencedApp);
      unreferencedRecordId = await createRecord(sysAdminActor, referencedApp);
    });

    await test.step('Create a content record that references the related record', async () => {
      await createRecordReferencing(sysAdminActor, app, referenceField, referencedRecordId);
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

    await test.step('Give the end user read access to the app', async () => {
      await grantUserReadAccessToApp(sysAdminActor, app, user);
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

    await test.step('Verify the inheritance grant gives the end user access to the related record', async () => {
      await verifyCanViewRecord(testUserActor, referencedApp.id, referencedRecordId);
      await verifyCanEditRecord(testUserActor, referencedApp.id, referencedRecordId);
    });

    await test.step('Verify the inheritance grant does not give the end user access to unrelated records', async () => {
      await verifyCannotViewRecord(testUserActor, referencedApp.id, unreferencedRecordId);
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
    testUserActor,
    user,
  }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-264',
    });

    const referenceField = new ReferenceField({
      name: FakeDataFactory.createFakeFieldName(),
      reference: referencedApp.name,
    });

    let referencedRecordId: number;

    await test.step('Create a reference field to the related app and add it to the layout', async () => {
      await addReferenceFieldToApp(sysAdminActor, app, referenceField);
    });

    await test.step('Create a content record in the related app', async () => {
      referencedRecordId = await createRecord(sysAdminActor, referencedApp);
    });

    await test.step('Create a content record that references the related record', async () => {
      await createRecordReferencing(sysAdminActor, app, referenceField, referencedRecordId);
    });

    await test.step('Add an inheritance grant to update', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.attemptsTo(ContentSecurityTasks.setPermissionConfiguration('Private'));
      await grantUserReadAccessToApp(sysAdminActor, app, user);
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

    await test.step('Verify the inheritance grant grants update access to the end user', async () => {
      await verifyCanEditRecord(testUserActor, referencedApp.id, referencedRecordId);
    });

    await test.step('Update the inheritance grant to remove update access', async () => {
      await sysAdminActor.attemptsTo(
        ContentSecurityTasks.updateInheritanceGrant({
          permissions: [],
        })
      );
    });

    await test.step('Verify the inheritance grant was updated', async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).isVisible();
      await sysAdminActor
        .browse()
        .check(AppContentSecurityTabTargets.inheritanceGrantRow)
        .containsText(referenceField.name);
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).containsText('Read');
      await sysAdminActor
        .browse()
        .check(AppContentSecurityTabTargets.inheritanceGrantRow)
        .doesNotHaveText(/Update/);
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).containsText('All Records');
    });

    await test.step('Verify the updated inheritance grant takes effect for the end user', async () => {
      await verifyCanViewRecord(testUserActor, referencedApp.id, referencedRecordId);
      await verifyCannotEditRecord(testUserActor, referencedApp.id, referencedRecordId);
    });
  });

  test("Delete an inheritance grant from an app's Content Security tab", async ({
    app,
    referencedApp,
    sysAdminActor,
    testUserActor,
    user,
  }) => {
    test.info().annotations.push({
      type: AnnotationType.TestId,
      description: 'Test-265',
    });

    const referenceField = new ReferenceField({
      name: FakeDataFactory.createFakeFieldName(),
      reference: referencedApp.name,
    });

    let referencedRecordId: number;

    await test.step('Create a reference field to the related app and add it to the layout', async () => {
      await addReferenceFieldToApp(sysAdminActor, app, referenceField);
    });

    await test.step('Create a content record in the related app', async () => {
      referencedRecordId = await createRecord(sysAdminActor, referencedApp);
    });

    await test.step('Create a content record that references the related record', async () => {
      await createRecordReferencing(sysAdminActor, app, referenceField, referencedRecordId);
    });

    await test.step('Add an inheritance grant to delete', async () => {
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.attemptsTo(ContentSecurityTasks.setPermissionConfiguration('Private'));
      await grantUserReadAccessToApp(sysAdminActor, app, user);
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

    await test.step('Verify the inheritance grant grants access to the end user', async () => {
      await verifyCanViewRecord(testUserActor, referencedApp.id, referencedRecordId);
    });

    await test.step('Delete the inheritance grant', async () => {
      await sysAdminActor.attemptsTo(ContentSecurityTasks.deleteInheritanceGrant());
    });

    await test.step('Verify the inheritance grant was deleted', async () => {
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.inheritanceGrantRow).isHidden();
      await sysAdminActor.attemptsTo(AppTasks.gotoAppContentSecurityTab(app.id));
      await sysAdminActor.browse().check(AppContentSecurityTabTargets.noInheritanceGrantsConfigured).isVisible();
    });

    await test.step('Verify deleting the inheritance grant revokes access for the end user', async () => {
      await verifyCannotViewRecord(testUserActor, referencedApp.id, referencedRecordId);
    });
  });
});

const accessEffectOptions = { intervals: [2_000], timeout: 4 * 60_000 };
const accessEffectAssertionTimeout = 10_000;

const tabName = 'Tab 2';
const sectionName = 'Section 1';

async function addReferenceFieldToApp(actor: WebActor, app: App, referenceField: ReferenceField): Promise<void> {
  await actor.attemptsTo(
    AppTasks.gotoAppLayoutTab(app.id),
    FieldTasks.addFromGrid(referenceField),
    AppTasks.openLayoutDesigner(),
    AppTasks.dragFieldOntoLayout({
      fieldName: referenceField.name,
      tabName,
      sectionName,
      column: 0,
      row: 0,
    }),
    AppTasks.saveAndCloseLayout()
  );
}

async function createRecord(actor: WebActor, app: App): Promise<number> {
  await actor.attemptsTo(ContentTasks.gotoAdd(app.id), ContentTasks.saveRecord());
  return actor.asks(ContentQuestions.currentRecordId());
}

async function createRecordReferencing(
  actor: WebActor,
  app: App,
  referenceField: ReferenceField,
  referencedRecordId: number
): Promise<void> {
  await actor.attemptsTo(
    ContentTasks.gotoAdd(app.id),
    ContentTasks.selectReferenceField({
      tabName,
      sectionName,
      fieldName: referenceField.name,
      searchTerm: referencedRecordId.toString(),
    }),
    ContentTasks.saveRecord()
  );
}

async function grantUserReadAccessToApp(actor: WebActor, app: App, user: User): Promise<void> {
  await actor.attemptsTo(
    AppTasks.gotoAppContentSecurityTab(app.id),
    ContentSecurityTasks.addPermissionRule({ permissions: ['Read'], users: [user.fullName] })
  );
}

async function verifyCanViewRecord(actor: WebActor, appId: number, recordId: number): Promise<void> {
  await actor.attemptsTo(
    Retry.until(async retryActor => {
      await retryActor.attemptsTo(ContentTasks.gotoView(appId, recordId));
      await retryActor
        .browse()
        .check(ContentRecordTargets.notFoundMessage)
        .isHidden({ timeout: accessEffectAssertionTimeout });
    }, accessEffectOptions)
  );
}

async function verifyCanEditRecord(actor: WebActor, appId: number, recordId: number): Promise<void> {
  await actor.attemptsTo(
    Retry.until(async retryActor => {
      await retryActor.attemptsTo(ContentTasks.gotoEdit(appId, recordId));
      await retryActor
        .browse()
        .check(ContentRecordTargets.notFoundMessage)
        .isHidden({ timeout: accessEffectAssertionTimeout });
      await retryActor.browse().checkPage().hasUrl(ContentRecordTargets.editPathRegex);
    }, accessEffectOptions)
  );
}

async function verifyCannotViewRecord(actor: WebActor, appId: number, recordId: number): Promise<void> {
  await actor.attemptsTo(
    Retry.until(async retryActor => {
      await retryActor.attemptsTo(ContentTasks.gotoView(appId, recordId));
      await retryActor
        .browse()
        .check(ContentRecordTargets.notFoundMessage)
        .isVisible({ timeout: accessEffectAssertionTimeout });
    }, accessEffectOptions)
  );
}

async function verifyCannotEditRecord(actor: WebActor, appId: number, recordId: number): Promise<void> {
  await actor.attemptsTo(
    Retry.until(async retryActor => {
      await retryActor.attemptsTo(ContentTasks.gotoEdit(appId, recordId));
      await retryActor
        .browse()
        .check(ContentRecordTargets.notFoundMessage)
        .isVisible({ timeout: accessEffectAssertionTimeout });
    }, accessEffectOptions)
  );
}
