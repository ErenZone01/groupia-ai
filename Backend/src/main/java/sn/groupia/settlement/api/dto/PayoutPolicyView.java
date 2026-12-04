package sn.groupia.settlement.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** Informative limits only. Quote and reservation revalidate all financial conditions. */
public record PayoutPolicyView(
        String mode,
        String currency,
        BigDecimal maximumPerRequest,
        BigDecimal remainingDailyAllowance,
        boolean directPayoutsEnabled,
        boolean verificationAvailable,
        List<String> methods,
        Instant asOf) {}
