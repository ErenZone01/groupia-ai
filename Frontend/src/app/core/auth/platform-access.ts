import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { PlatformAdminControllerService } from '../../api/generated/services/platform-admin-controller.service';

/** Navigation hint only; every server request independently verifies the revocable grant. */
@Injectable({ providedIn: 'root' })
export class PlatformAccess {
  private readonly api = inject(PlatformAdminControllerService);
  readonly allowed = signal(false);
  private revision = 0;
  async refresh(): Promise<boolean> {
    const revision = ++this.revision;
    this.allowed.set(false);
    try {
      const result = await firstValueFrom(this.api.platformAdminAccess().pipe(timeout(10000)));
      if (revision === this.revision) this.allowed.set(result.allowed === true);
    } catch { if (revision === this.revision) this.allowed.set(false); }
    return revision === this.revision && this.allowed();
  }
  reset() { ++this.revision; this.allowed.set(false); }
}
