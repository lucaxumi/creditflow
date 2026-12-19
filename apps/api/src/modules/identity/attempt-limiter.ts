import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { digest } from './credentials';

const WINDOW = 15 * 60 * 1000;
@Injectable()
export class AttemptLimiter {
  private entries = new Map<string, { until: number; attempts: number }>();
  private active = 0;

  // One-process demo. Reserve before hashing so concurrent requests count.
  begin(key: string): (success?: boolean) => void {
    const now = Date.now();
    const id = digest(key);
    if (this.entries.size >= 10000) {
      for (const [k, entry] of this.entries) if (entry.until <= now) this.entries.delete(k);
      if (this.entries.size >= 10000 && !this.entries.has(id)) this.reject();
    }
    let entry = this.entries.get(id);
    if (!entry || entry.until <= now) {
      entry = { until: now + WINDOW, attempts: 0 };
      this.entries.set(id, entry);
    }
    if (entry.attempts >= 5 || this.active >= 8) this.reject();
    entry.attempts++;
    this.active++;
    const reservation = entry;
    let completed = false;
    return (success = false) => {
      if (completed) return;
      completed = true;
      this.active--;
      if (success) reservation.attempts--;
    };
  }

  private reject(): never {
    throw new HttpException('Too many attempts; retry later', HttpStatus.TOO_MANY_REQUESTS);
  }
}
