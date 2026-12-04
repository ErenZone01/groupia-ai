import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CentralOrderItem } from '../../api/generated/models';
import { Badge } from '../../shared/ui/badge';
import { Icon } from '../../shared/ui/icon';
import { money } from '../../shared/utils/display';
import { orderDate } from '../orders/order-labels';
import { centralPaymentLabel, centralPaymentTone } from '../orders/central-order-labels';

@Component({
  selector: 'g-recent-orders',
  imports: [RouterLink, Badge, Icon],
  template: `<ul aria-label="Dernières commandes">
    @for (row of rows(); track row.type + ':' + row.id) {
      <li>
        <span class="order-symbol" aria-hidden="true"><g-icon name="bag" /></span>
        <div class="reference">
          <strong>{{ row.orderNumber || 'Commande' }}</strong>
          <span>{{ row.type === 'DIRECT' ? 'Vente directe' : row.type === 'GROUPING' ? 'Groupage' : 'Commande' }}</span>
          <time [attr.datetime]="row.placedAt">{{ row.date }}</time>
        </div>
        <div class="summary">
          <strong>{{ row.displayAmount }}</strong>
          <small>{{ row.amountScope === 'TOTAL' ? 'Total accepté' : row.amountScope === 'INITIAL' ? 'Montant initial' : row.amountScope === 'BEFORE_SHIPPING' ? 'Hors livraison' : '' }}</small>
          <g-badge [tone]="row.tone">{{ row.label }}</g-badge>
        </div>
        @if (row.id) {
          <a
            [routerLink]="[row.type === 'DIRECT' ? '/app/vente-directe/commandes' : '/app/orders', row.id]"
            [attr.aria-label]="'Voir la commande ' + row.orderNumber"
          >
            <g-icon name="arrow" />
          </a>
        }
      </li>
    }
  </ul>`,
  styleUrl: './recent-orders.scss',
})
export class RecentOrders {
  readonly orders = input<CentralOrderItem[]>([]);
  readonly rows = computed(() =>
    this.orders().map((order) => ({
      ...order,
      label: centralPaymentLabel(order.initialPaymentStatus),
      tone: centralPaymentTone(order.initialPaymentStatus),
      displayAmount: money(Number.isSafeInteger(order.amount) ? order.amount : undefined, order.currency),
      date: orderDate(order.placedAt),
    })),
  );
}
