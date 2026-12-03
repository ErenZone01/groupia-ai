package sn.groupia.ordering.domain.model;

import java.math.BigDecimal;
import java.util.List;
import sn.groupia.grouping.api.dto.CheckoutQuote;
import sn.groupia.shared.api.ApiException;
import sn.groupia.shipping.api.ShippingCollectionMode;

/** The same arithmetic is used for the public preview and the immutable order snapshot. */
public record CheckoutAmounts(
        BigDecimal goods, BigDecimal fee, BigDecimal initialShipping, BigDecimal total) {
    public static CheckoutAmounts calculate(
            CheckoutQuote quote, BigDecimal fee, BigDecimal estimate) {
        BigDecimal goods =
                quote.offers().stream()
                        .map(
                                o ->
                                        o.unitPrice()
                                                .multiply(BigDecimal.valueOf(o.quantity()))
                                                .setScale(0))
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal shipping =
                quote.shippingTerms().shippingCollectionMode()
                                == ShippingCollectionMode.ESTIMATED_AT_CHECKOUT
                        ? java.util.Objects.requireNonNull(estimate)
                        : BigDecimal.ZERO;
        BigDecimal total = goods.add(fee).add(shipping);
        for (BigDecimal amount : List.of(goods, fee, shipping, total)) {
            if (amount.signum() < 0
                    || amount.stripTrailingZeros().scale() > 0
                    || amount.compareTo(new BigDecimal("1000000000000000000")) >= 0)
                throw new ApiException(
                        400,
                        "ORDER_AMOUNT_OUT_OF_RANGE",
                        "Le montant dépasse les limites de commande.");
        }
        if (estimate != null
                && (estimate.signum() < 0
                        || estimate.compareTo(new BigDecimal("1000000000000000000")) >= 0))
            throw new ApiException(400, "ORDER_AMOUNT_OUT_OF_RANGE", "Estimation hors limite.");
        return new CheckoutAmounts(goods, fee, shipping, total);
    }
}
