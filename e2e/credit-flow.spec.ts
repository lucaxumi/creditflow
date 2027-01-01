import { expect, test, type Page } from '@playwright/test';

// Synthetic data only. Needs the seed catalog and a bootstrapped administrator.
const adminEmail = process.env.E2E_ADMIN_EMAIL ?? 'admin@example.test';
const password = process.env.E2E_ADMIN_PASSWORD ?? '';
const mailUrl = process.env.E2E_MAIL_URL ?? 'http://127.0.0.1:8025';
const run = Date.now().toString(36);
const email = (name: string) => `${name}-${run}@example.test`;
const file = {
  name: 'soporte.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
};

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });

async function signIn(page: Page, user: string, secret = password) {
  await page.getByLabel('Correo ficticio').fill(user);
  await page.getByLabel('Contraseña').fill(secret);
  await button(page, 'Entrar').click();
  await expect(button(page, 'Cerrar sesión')).toBeVisible();
}

async function signOut(page: Page) {
  await button(page, 'Cerrar sesión').click();
  await expect(button(page, 'Entrar')).toBeVisible();
}

async function switchTo(page: Page, user: string) {
  await signOut(page);
  await signIn(page, user);
}

const open = (page: Page, id: string) => button(page, new RegExp(`^Solicitud ${id}`)).click();

const status = (page: Page, value: string) =>
  expect(page.getByRole('heading', { name: new RegExp(`· ${value}`) })).toBeVisible();

test('a credit application goes from registration to audited decision', async ({ page }) => {
  expect(password, 'set E2E_ADMIN_PASSWORD').not.toBe('');
  page.on('dialog', (dialog) => void dialog.accept());
  let id = '';

  await test.step('client registers, prepares and submits', async () => {
    await page.goto('/');
    await button(page, 'Crear una cuenta').click();
    await page.getByLabel('Correo ficticio').fill(email('cliente'));
    await page.getByLabel('Contraseña').fill(password);
    await button(page, 'Registrarme').click();
    await expect(button(page, 'Cerrar sesión')).toBeVisible();
    await page.reload();
    await expect(button(page, 'Cerrar sesión')).toBeVisible();

    await page.getByLabel('Identificador').fill(`DEMO-${run.toUpperCase()}`);
    await page.getByLabel('Nombre ficticio').fill('Cliente de prueba');
    await button(page, 'Guardar perfil').click();

    await page.getByLabel('Monto (COP)').fill('1000000');
    await page.getByLabel('Plazo (meses)').fill('12');
    await button(page, 'Simular').click();
    await expect(page.getByText('Cuota mensual')).toBeVisible();

    await page.getByLabel('Monto solicitado').fill('1000000');
    await page.getByLabel('Plazo solicitado').fill('12');
    await button(page, 'Crear borrador').click();
    await status(page, 'BORRADOR');
    const heading = await page.getByRole('heading', { name: /· BORRADOR/ }).textContent();
    id = /Solicitud (\w{8})/.exec(heading ?? '')![1]!;

    await page.getByLabel('Ingresos', { exact: true }).fill('2000000');
    await page.getByLabel('Gastos esenciales').fill('800000');
    await page.getByLabel('Cuotas de otras deudas').fill('0');
    await button(page, 'Guardar información').click();
    await expect(page.getByText('Información financiera mensual: guardada')).toBeVisible();
    await page.locator('input[type=file]').first().setInputFiles(file);
    await expect(page.getByText(': soporte.pdf')).toBeVisible();
    await button(page, 'Enviar solicitud').click();
    await status(page, 'ENVIADA');
  });

  await test.step('administrator creates and manages internal accounts', async () => {
    await switchTo(page, adminEmail);
    for (const [name, role] of [
      ['analista', 'ANALYST'],
      ['supervisor', 'SUPERVISOR'],
      ['auditor', 'AUDITOR'],
    ] as const) {
      await page.getByLabel('Correo (.test').fill(email(name));
      await page.getByLabel('Contraseña temporal').fill(password);
      await page.locator('select[name=role]').selectOption(role);
      const created = page.waitForResponse(
        (r) => r.url().endsWith('/admin/accounts') && r.request().method() === 'POST',
      );
      await button(page, 'Crear cuenta').click();
      expect((await created).status()).toBe(201);
    }
    await button(page, 'Ver usuarios').click();
    await button(page, `Desactivar ${email('auditor')}`).click();
    await button(page, `Activar ${email('auditor')}`).click();
    await expect(button(page, `Desactivar ${email('auditor')}`)).toBeVisible();
  });

  await test.step('supervisor assigns', async () => {
    await switchTo(page, email('supervisor'));
    await open(page, id);
    await page.locator('select[name=analyst]').selectOption({ label: email('analista') });
    await button(page, 'Asignar').click();
    await status(page, 'EN_REVISION');
  });

  await test.step('analyst reviews and recommends', async () => {
    await switchTo(page, email('analista'));
    await open(page, id);
    const download = page.waitForEvent('download');
    await button(page, 'Descargar').click();
    await download;
    await button(page, 'Válido').click();
    await expect(page.getByText(': VALID')).toBeVisible();
    await page.getByLabel('Observación').fill('Soporte correcto');
    await button(page, 'Recomendar aprobar').click();
    await status(page, 'LISTA_DECISION');
  });

  await test.step('supervisor decides', async () => {
    await switchTo(page, email('supervisor'));
    await open(page, id);
    await page.getByLabel('Justificación').fill('Cumple las condiciones');
    await page.getByRole('checkbox').check();
    await button(page, 'Aprobar').click();
    await expect(button(page, new RegExp(`^Solicitud ${id}`))).toBeHidden();
  });

  await test.step('client sees the result', async () => {
    await switchTo(page, email('cliente'));
    await open(page, id);
    await expect(page.getByText('Aprobada', { exact: true })).toBeVisible();
  });

  await test.step('auditor exports and reads the trail', async () => {
    await switchTo(page, email('auditor'));
    for (const name of ['Descargar Excel', 'Descargar PDF']) {
      const download = page.waitForEvent('download');
      await button(page, name).click();
      await download;
    }
    await button(page, 'Consultar auditoría').click();
    await expect(page.getByRole('cell').first()).toBeVisible();
  });

  await test.step('client recovers the password by test mail', async () => {
    await signOut(page);
    await button(page, 'Olvidé mi contraseña').click();
    await page.getByLabel('Correo ficticio').fill(email('cliente'));
    await button(page, 'Enviar enlace').click();

    let link = '';
    await expect
      .poll(async () => {
        const list = (await (await page.request.get(mailUrl + '/api/v1/messages')).json()) as {
          messages: { ID: string; Subject: string; To: { Address: string }[] }[];
        };
        const found = list.messages.find(
          (m) => m.Subject.includes('restablecer') && m.To[0]?.Address === email('cliente'),
        );
        if (!found) return '';
        const body = (await (
          await page.request.get(`${mailUrl}/api/v1/message/${found.ID}`)
        ).json()) as { Text: string };
        link = /#reset=[0-9a-f]{64}/.exec(body.Text)?.[0] ?? '';
        return link;
      })
      .not.toBe('');

    await page.goto('about:blank');
    await page.goto('/' + link);
    await page.getByLabel('Contraseña nueva').fill(password + '-new');
    await button(page, 'Guardar contraseña').click();
    await expect(page.getByText('Contraseña actualizada')).toBeVisible();
    await signIn(page, email('cliente'), password + '-new');
  });
});
