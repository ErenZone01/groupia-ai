import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { PublicCheckoutPolicyControllerService } from '../../api/generated/services';
import { PublicCheckoutPolicyView } from '../../api/generated/models';

/** Component scoped: a delayed policy response cannot change another checkout. */
@Injectable()
export class CheckoutPaymentPolicy {
  private readonly api = inject(PublicCheckoutPolicyControllerService);
  readonly value = signal<PublicCheckoutPolicyView | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly hosted = computed(() => this.value()?.provider === 'SASPAY' && this.value()?.available === true);
  readonly emailRequired = computed(() => this.hosted() && this.value()?.customerEmailRequired !== false);
  private sequence = 0;
  constructor() { inject(DestroyRef).onDestroy(() => this.sequence++); }
  async load(type: 'ORDER' | 'DIRECT_ORDER') {
    const seq = ++this.sequence;
    this.value.set(null); this.failed.set(false); this.loading.set(true);
    try {
      const value = await firstValueFrom(this.api.publicCheckoutPaymentPolicy({ type }).pipe(timeout(15000)));
      if (seq === this.sequence) this.value.set(value);
    } catch { if (seq === this.sequence) this.failed.set(true); }
    finally { if (seq === this.sequence) this.loading.set(false); }
  }
  acceptsEmail(email?: string | null): boolean {
    return !this.emailRequired() || (!!email && email.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()));
  }
}
