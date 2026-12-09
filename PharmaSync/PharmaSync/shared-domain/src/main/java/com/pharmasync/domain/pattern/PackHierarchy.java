package com.pharmasync.domain.pattern;

import com.pharmasync.domain.model.PackUnit;
import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Composite Pattern: Unifies Box -> Strip -> Tablet unit hierarchy and conversions.
 */
public record PackHierarchy(int stripsPerBox, int tabletsPerStrip) {

    public int tabletsPerBox() {
        return Math.max(1, stripsPerBox) * Math.max(1, tabletsPerStrip);
    }

    public int toTablets(PackUnit unit, int quantity) {
        int safeQty = Math.max(0, quantity);
        return switch (unit) {
            case TABLET -> safeQty;
            case STRIP -> safeQty * Math.max(1, tabletsPerStrip);
            case BOX -> safeQty * tabletsPerBox();
        };
    }

    public BigDecimal unitPrice(BigDecimal tabletPrice, PackUnit unit) {
        return tabletPrice
            .multiply(BigDecimal.valueOf(toTablets(unit, 1)))
            .setScale(2, RoundingMode.HALF_UP);
    }

    public String formatQuantity(int totalTablets) {
        int abs = Math.abs(totalTablets);
        int perBox = tabletsPerBox();
        int perStrip = Math.max(1, tabletsPerStrip);
        int boxes = abs / perBox;
        int rem = abs % perBox;
        int strips = rem / perStrip;
        int tablets = rem % perStrip;
        String sign = totalTablets < 0 ? "-" : "";
        return String.format("%s%d box · %d strip · %d tab", sign, boxes, strips, tablets);
    }
}
