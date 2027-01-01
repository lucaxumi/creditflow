import { NotificationWorker } from '../src/modules/notifications/notification.worker';

describe('Notification worker', () => {
  it('does not queue mail when no test server is configured', async () => {
    const db = { $executeRaw: jest.fn(), $queryRaw: jest.fn() };
    await new NotificationWorker(db as never, {} as never).deliver();
    expect(db.$executeRaw).not.toHaveBeenCalled();
  });

  it('survives a database failure and runs again', async () => {
    const db = { $queryRaw: jest.fn().mockRejectedValue(new Error('down')) };
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const worker = new NotificationWorker(db as never, {} as never);
    await worker.tick();
    await worker.tick();
    expect(db.$queryRaw).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
});
