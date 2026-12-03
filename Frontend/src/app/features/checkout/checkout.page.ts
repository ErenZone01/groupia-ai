import { Component, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CheckoutStore, CheckoutContact, CustomerLocation, normalizeContact } from './checkout.store';
import { firstValueFrom } from 'rxjs';
import { CheckoutPreview } from '../../api/generated/models';
import { PublicOrderApi } from './public-order-api';
import { CheckoutPaymentPolicy } from './checkout-payment-policy';
import { HostedOrderCheckout } from './hosted-order-checkout';
import { publicMessage } from './public-messages';
import { PublicShell } from './public-shell';
import { Button } from '../../shared/ui/button';
import { Input } from '../../shared/forms/input';
import { Icon } from '../../shared/ui/icon';
import { Select } from '../../shared/forms/select';
import { SENEGAL_REGIONS } from './senegal-localities';
import { publicShippingMessage } from '../public-groupage/public-order-info';
import { money, variantLabel } from '../../shared/utils/display';

@Component({
  selector: 'g-checkout-page',
  providers: [CheckoutPaymentPolicy, HostedOrderCheckout],
  imports: [PublicShell, Button, Input, Icon, Select, FormsModule, RouterLink],
  templateUrl: './checkout.page.html',
  styleUrl: './checkout.page.scss',
})
export class CheckoutPage {
  readonly store = inject(CheckoutStore);
  readonly policy = inject(CheckoutPaymentPolicy);
  readonly hosted = inject(HostedOrderCheckout);
  private readonly api = inject(PublicOrderApi);
  readonly preview = signal<CheckoutPreview | null>(null);
  readonly preparing = signal(false);
  readonly confirming = signal(false);
  readonly accepted = signal(false);
  private fingerprint = '';
  private sequence = 0;
  private readonly router = inject(Router);
  readonly id =
    inject(ActivatedRoute).snapshot.paramMap.get('publicIdentifier') ??
    inject(ActivatedRoute).snapshot.paramMap.get('publicId')!;
  readonly money = money;
  readonly variantLabel = variantLabel;
  readonly publicShippingMessage = publicShippingMessage;
  readonly regions = SENEGAL_REGIONS;
  readonly other = '__OTHER__';

  readonly location: CustomerLocation = {
    country: 'SN',
    region: '',
    city: '',
    commune: '',
    neighborhood: '',
    details: '',
  };
  contact: CheckoutContact = {
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    deliveryAddress: this.location,
  };
  cityChoice = '';
  communeChoice = '';

  get cities(): string[] {
    return this.regions.find((item) => item.name === this.location.region)?.departments ?? [];
  }

  get communes(): string[] {
    return this.regions.find((item) => item.name === this.location.region)?.communes ?? [];
  }

  constructor() {
    this.store.cart.select(this.id);
    this.store.error.set('');
    void this.policy.load('ORDER');
    inject(DestroyRef).onDestroy(() => this.sequence++);
  }

  changeRegion(region: string) {
    this.location.region = region;
    this.cityChoice = '';
    this.location.city = '';
    this.communeChoice = '';
    this.location.commune = '';
  }

  changeCity(value: string) {
    this.cityChoice = value;
    this.location.city = value === this.other ? '' : value;
    this.communeChoice = '';
    this.location.commune = '';
  }

  changeCommune(value: string) {
    this.communeChoice = value;
    this.location.commune = value === this.other ? '' : value;
  }

  private body() { return { contact: normalizeContact(this.contact), lines: this.store.cart.lines() }; }

  async prepare() {
    if (this.preparing() || this.policy.loading() || this.policy.failed() || !this.policy.acceptsEmail(this.contact.email)) return;
    const seq = ++this.sequence;
    this.preparing.set(true); this.store.error.set(''); this.accepted.set(false);
    const body = this.body();
    try {
      const preview = await firstValueFrom(this.api.preview(this.id, body));
      if (seq !== this.sequence) return;
      const amounts = [preview.goodsSubtotal, preview.platformFeeAmount, preview.initialShippingChargeAmount, preview.initialAmountDue];
      if (preview.currency !== 'XOF' || amounts.some(n => !Number.isSafeInteger(n) || n! < 0) ||
        preview.initialAmountDue !== preview.goodsSubtotal! + preview.platformFeeAmount! + preview.initialShippingChargeAmount!) {
        this.store.error.set('Les montants ne peuvent pas être vérifiés. Réessayez avant de confirmer.'); return;
      }
      this.fingerprint = JSON.stringify(body); this.preview.set(preview);
    } catch (error) { if (seq === this.sequence) this.store.error.set(publicMessage(error)); }
    finally { if (seq === this.sequence) this.preparing.set(false); }
  }

  edit() { if (!this.confirming()) { this.preview.set(null); this.accepted.set(false); } }

  async submit() {
    const preview = this.preview();
    if (this.confirming() || !preview || !this.accepted() || !this.policy.acceptsEmail(this.contact.email)) return;
    if (this.fingerprint !== JSON.stringify(this.body())) {
      this.edit(); this.store.error.set('Le panier a changé. Vérifiez de nouveau le récapitulatif.'); return;
    }
    this.confirming.set(true);
    const seq = this.sequence;
    try {
      if (!(await this.store.submit(this.contact)) || seq !== this.sequence) return;
      if (this.policy.hosted()) {
        const url = await this.hosted.initiate(preview.initialAmountDue!, this.contact.email);
        if (seq !== this.sequence) return;
        if (url) {
          try { sessionStorage.setItem('groupia.saspay.return', '/public/order'); window.location.assign(url); return; }
          catch { /* The saved session exposes the same safe link on the tracking page. */ }
        }
      }
      await this.router.navigateByUrl('/public/order');
    } finally { if (seq === this.sequence) this.confirming.set(false); }
  }
}
